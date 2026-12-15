import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveLoginEmail } from "@/lib/auth/resolve-login-identifier";
import { forwardToBetterAuth } from "@/lib/auth/forward-to-better-auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

const verifySchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  otp: z.string().regex(/^\d{6}$/, "OTP must contain exactly 6 digits."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid identifier and six-digit OTP." },
        { status: 400 },
      );
    }

    const { identifier, otp } = parsed.data;
    const email = await resolveLoginEmail(identifier);

    if (!email) {
      return NextResponse.json(
        { error: "Invalid verification code or account." },
        { status: 401 },
      );
    }

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: email, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (user) {
      await synchronizeAccountRestrictions(user.id);
    }

    const response = await forwardToBetterAuth(
      request,
      "sign-in/email-otp",
      {
        email,
        otp,
      },
    );

    // Preserve Better Auth's Set-Cookie response.
    return response;
  } catch (error) {
    console.error("[MEAL Login OTP] Verification failed:", error);

    return NextResponse.json(
      { error: "Unable to verify your code. Please try again." },
      { status: 500 },
    );
  }
}