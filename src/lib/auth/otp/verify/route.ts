
import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveLoginEmail } from "@/lib/auth/resolve-login-identifier";
import { forwardToBetterAuth } from "@/lib/auth/forward-to-better-auth";

const verifySchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  otp: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = verifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { message: "Enter a valid identifier and six-digit code." },
        { status: 400 },
      );
    }

    const email = await resolveLoginEmail(parsed.data.identifier);

    if (!email) {
      return NextResponse.json(
        { message: "Invalid sign-in details or verification code." },
        { status: 401 },
      );
    }

    const authResponse = await forwardToBetterAuth(
      request,
      "sign-in/email-otp",
      {
        email,
        otp: parsed.data.otp,
      },
    );

    // Preserve Better Auth's response, including Set-Cookie session headers.
    return authResponse;
  } catch (error) {
    console.error("[MEAL Auth] OTP verification error:", error);

    return NextResponse.json(
      { message: "Unable to verify your code right now." },
      { status: 500 },
    );
  }
}
