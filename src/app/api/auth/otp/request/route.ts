import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveLoginEmail } from "@/lib/auth/resolve-login-identifier";
import { forwardToBetterAuth } from "@/lib/auth/forward-to-better-auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

const requestSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
});

const genericResponse = {
  message: "If an eligible account exists, a verification code will be sent.",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid email address or username." },
        { status: 400 },
      );
    }

    const email = await resolveLoginEmail(parsed.data.identifier);

    if (!email) {
      return NextResponse.json(genericResponse, { status: 202 });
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
      "email-otp/send-verification-otp",
      {
        email,
        type: "sign-in",
      },
    );

    if (response.status === 429) {
      return NextResponse.json(genericResponse, { status: 202 });
    }

    return response;
  } catch (error) {
    console.error("[MEALL Login OTP] Request failed:", error);

    return NextResponse.json(
      { error: "Unable to process your request. Please try again." },
      { status: 500 },
    );
  }
}