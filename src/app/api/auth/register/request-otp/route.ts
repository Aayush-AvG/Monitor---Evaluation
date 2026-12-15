
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { sendOTPEmail } from "@/lib/email/send-otp";
import {
  consumeRegistrationRateLimit,
  createRegistrationOTP,
  getRequestIp,
  hashRegistrationOTP,
} from "@/lib/registeration/security";

const requestSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_]+$/),
  email: z.string().trim().toLowerCase().email().max(254),
  applicantNote: z.string().trim().max(1000).optional(),
});

const genericResponse = {
  message:
    "If the details are eligible, a verification code will be sent to your email.",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please check your registration details." },
        { status: 400 },
      );
    }

    const { fullName, username, email, applicantNote } = parsed.data;
    const ip = getRequestIp(request);

    const ipLimit = await consumeRegistrationRateLimit({
      scope: "registration:request:ip",
      identifier: ip,
      limit: 10,
      windowSeconds: 60 * 60,
    });

    if (!ipLimit.allowed) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const emailLimit = await consumeRegistrationRateLimit({
      scope: "registration:request:email",
      identifier: email,
      limit: 3,
      windowSeconds: 15 * 60,
    });

    if (!emailLimit.allowed) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    // Permanently blocked registration emails cannot request another OTP.
    // Keep the response generic to avoid exposing blocklist membership.
    const blockedEmail = await prisma.blockedRegistrationEmail.findUnique({
      where: { email },
      select: { email: true },
    });

    if (blockedEmail) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          { username: { equals: username, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const organization = await prisma.organization.findFirst({
      select: { id: true },
    });

    if (!organization) {
      return NextResponse.json(
        { error: "Registration is temporarily unavailable." },
        { status: 503 },
      );
    }

    const existingChallenge =
      await prisma.registrationChallenge.findUnique({
        where: { email },
        select: { lastSentAt: true },
      });

    if (existingChallenge) {
      const elapsed =
        Date.now() - existingChallenge.lastSentAt.getTime();

      if (elapsed < 60_000) {
        return NextResponse.json(genericResponse, { status: 202 });
      }
    }

    const otp = createRegistrationOTP();
    const otpHash = hashRegistrationOTP(otp);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    await prisma.registrationChallenge.upsert({
      where: { email },
      create: {
        email,
        username,
        fullName,
        applicantNote,
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 5,
        lastSentAt: now,
      },
      update: {
        username,
        fullName,
        applicantNote,
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 5,
        verifiedAt: null,
        consumedAt: null,
        lastSentAt: now,
      },
    });

    try {
      await sendOTPEmail({
        email,
        otp,
        type: "registration",
      });
    } catch (error) {
      await prisma.registrationChallenge.updateMany({
        where: {
          email,
          otpHash,
          consumedAt: null,
          verifiedAt: null,
        },
        data: {
          expiresAt: new Date(),
        },
      });

      throw error;
    }

    return NextResponse.json(genericResponse, { status: 202 });
  } catch (error) {
    console.error("[MEN Registration] OTP request failed:", error);

    return NextResponse.json(
      { error: "Unable to process your request. Please try again." },
      { status: 500 },
    );
  }
}
