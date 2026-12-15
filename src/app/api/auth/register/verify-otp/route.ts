
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import {
  consumeRegistrationRateLimit,
  getRequestIp,
  verifyRegistrationOTP,
} from "@/lib/registeration/security";

const verifySchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, "Enter the six-digit verification code."),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { message: "Enter a valid email address and six-digit code." },
        { status: 400 },
      );
    }

    const { email, otp } = parsed.data;
    const ip = getRequestIp(request);

    const ipLimit = await consumeRegistrationRateLimit({
      scope: "verify-ip",
      identifier: ip,
      limit: 20,
      windowSeconds: 15 * 60,
    });

    const emailLimit = await consumeRegistrationRateLimit({
      scope: "verify-email",
      identifier: email,
      limit: 10,
      windowSeconds: 15 * 60,
    });

    if (!ipLimit.allowed || !emailLimit.allowed) {
      return NextResponse.json(
        { message: "Too many verification attempts. Please try again later." },
        { status: 429 },
      );
    }

    // Do not allow a permanently blocked email to complete registration.
    const blockedEmail = await prisma.blockedRegistrationEmail.findUnique({
      where: { email },
      select: { email: true },
    });

    if (blockedEmail) {
      return NextResponse.json(
        {
          message:
            "The verification code is invalid or expired. Request a new code.",
        },
        { status: 400 },
      );
    }

    const challenge =
      await prisma.registrationChallenge.findUnique({
        where: { email },
      });

    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.verifiedAt ||
      challenge.expiresAt <= new Date() ||
      challenge.attempts >= challenge.maxAttempts
    ) {
      return NextResponse.json(
        {
          message:
            "The verification code is invalid or expired. Request a new code.",
        },
        { status: 400 },
      );
    }

    const validOTP = verifyRegistrationOTP(otp, challenge.otpHash);

    if (!validOTP) {
      await prisma.registrationChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          verifiedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: challenge.maxAttempts },
        },
        data: {
          attempts: { increment: 1 },
        },
      });

      return NextResponse.json(
        { message: "The verification code is incorrect or expired." },
        { status: 400 },
      );
    }

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      // Recheck inside the transaction to protect against a concurrent block.
      const blockedEmailInsideTransaction =
        await tx.blockedRegistrationEmail.findUnique({
          where: { email },
          select: { email: true },
        });

      if (blockedEmailInsideTransaction) {
        throw new Error("REGISTRATION_EMAIL_BLOCKED");
      }

      // Conditional update prevents concurrent verification and OTP replay.
      const consumed = await tx.registrationChallenge.updateMany({
        where: {
          id: challenge.id,
          otpHash: challenge.otpHash,
          consumedAt: null,
          verifiedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: challenge.maxAttempts },
        },
        data: {
          verifiedAt: now,
          consumedAt: now,
        },
      });

      if (consumed.count !== 1) {
        throw new Error("REGISTRATION_CHALLENGE_ALREADY_USED");
      }

      const organization = await tx.organization.findFirst({
        select: { id: true },
      });

      if (!organization) {
        throw new Error("REGISTRATION_ORGANIZATION_NOT_FOUND");
      }

      const user = await tx.user.create({
        data: {
          fullName: challenge.fullName,
          username: challenge.username,
          email: challenge.email,
          emailVerified: true,
          accountStatus: "PENDING",
        },
        select: {
          id: true,
          fullName: true,
          username: true,
          email: true,
          accountStatus: true,
        },
      });

      const application = await tx.onboardingApplication.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          applicantNote: challenge.applicantNote,
          status: "PENDING",
        },
        select: {
          id: true,
          status: true,
          submittedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "REGISTRATION_APPLICATION_SUBMITTED",
          entityType: "ONBOARDING_APPLICATION",
          entityId: application.id,
          afterData: {
            userId: user.id,
            email: user.email,
            username: user.username,
            status: application.status,
          },
          metadata: {
            source: "email_otp_registration",
            ipAddress: ip,
            userAgent: request.headers.get("user-agent") ?? "unknown",
          },
        },
      });

      return { user, application };
    });

    return NextResponse.json(
      {
        message:
          "Your email has been verified and your application has been submitted. Your account is awaiting administrator review.",
        application: {
          id: result.application.id,
          status: result.application.status,
          submittedAt: result.application.submittedAt,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "REGISTRATION_EMAIL_BLOCKED"
    ) {
      return NextResponse.json(
        {
          message:
            "The verification code is invalid or expired. Request a new code.",
        },
        { status: 400 },
      );
    }

    if (
      error instanceof Error &&
      error.message === "REGISTRATION_CHALLENGE_ALREADY_USED"
    ) {
      return NextResponse.json(
        {
          message:
            "This verification code has already been used or expired.",
        },
        { status: 409 },
      );
    }

    if (
      error instanceof Error &&
      error.message === "REGISTRATION_ORGANIZATION_NOT_FOUND"
    ) {
      return NextResponse.json(
        { message: "Registration is temporarily unavailable." },
        { status: 503 },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        {
          message:
            "These registration details are already in use. Please sign in or use different details.",
        },
        { status: 409 },
      );
    }

    console.error("[MEN Registration] OTP verification failed:", error);

    return NextResponse.json(
      { message: "Unable to complete registration right now." },
      { status: 500 },
    );
  }
}
