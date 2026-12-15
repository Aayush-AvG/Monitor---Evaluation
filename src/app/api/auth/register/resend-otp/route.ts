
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

const resendSchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
});

const genericResponse = {
  message:
    "If an eligible registration is awaiting verification, a new code will be sent.",
};

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = resendSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { message: "Enter a valid email address." },
        { status: 400 },
      );
    }

    const { email } = parsed.data;
    const ip = getRequestIp(request);

    const ipLimit = await consumeRegistrationRateLimit({
      scope: "resend-ip",
      identifier: ip,
      limit: 10,
      windowSeconds: 60 * 60,
    });

    const emailLimit = await consumeRegistrationRateLimit({
      scope: "resend-email",
      identifier: email,
      limit: 5,
      windowSeconds: 15 * 60,
    });

    if (!ipLimit.allowed || !emailLimit.allowed) {
      return NextResponse.json(
        { message: "Too many requests. Please try again later." },
        { status: 429 },
      );
    }

    // Blocked emails cannot receive another registration OTP.
    const blockedEmail = await prisma.blockedRegistrationEmail.findUnique({
      where: { email },
      select: { email: true },
    });

    if (blockedEmail) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const challenge =
      await prisma.registrationChallenge.findUnique({
        where: { email },
        select: {
          id: true,
          lastSentAt: true,
          consumedAt: true,
          verifiedAt: true,
        },
      });

    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.verifiedAt
    ) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const now = new Date();

    if (now.getTime() - challenge.lastSentAt.getTime() < 60_000) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    const otp = createRegistrationOTP();
    const otpHash = hashRegistrationOTP(otp);
    const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);

    const updated = await prisma.registrationChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        verifiedAt: null,
      },
      data: {
        otpHash,
        expiresAt,
        attempts: 0,
        maxAttempts: 5,
        lastSentAt: now,
      },
    });

    if (updated.count !== 1) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    try {
      await sendOTPEmail({
        email,
        otp,
        type: "registration",
      });
    } catch (error) {
      await prisma.registrationChallenge.updateMany({
        where: {
          id: challenge.id,
          otpHash,
          consumedAt: null,
        },
        data: {
          expiresAt: now,
        },
      });

      throw error;
    }

    return NextResponse.json(genericResponse, { status: 202 });
  } catch (error) {
    console.error("[MEN Registration] OTP resend failed:", error);

    return NextResponse.json(
      { message: "Unable to resend the verification code right now." },
      { status: 500 },
    );
  }
}
