
import { NextResponse } from "next/server";
import { z } from "zod";

import { resolveLoginEmail } from "@/lib/auth/resolve-login-identifier";
import { forwardToBetterAuth } from "@/lib/auth/forward-to-better-auth";

const requestSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
});

const genericMessage =
  "If an account matches that identifier, a sign-in code has been sent.";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { message: "Enter a valid username or email address." },
        { status: 400 },
      );
    }

    const email = await resolveLoginEmail(parsed.data.identifier);

    // Keep unknown identifiers indistinguishable from known ones.
    if (!email) {
      return NextResponse.json({ message: genericMessage });
    }

    const authResponse = await forwardToBetterAuth(
      request,
      "email-otp/send-verification-otp",
      {
        email,
        type: "sign-in",
      },
    );

    if (authResponse.status === 429) {
      // Avoid revealing whether the identifier belongs to an account.
      return NextResponse.json({ message: genericMessage });
    }

    if (!authResponse.ok) {
      console.error(
        "[MEAL Auth] OTP request failed:",
        authResponse.status,
      );

      return NextResponse.json(
        { message: "Unable to process your request right now." },
        { status: 500 },
      );
    }

    return NextResponse.json({ message: genericMessage });
  } catch (error) {
    console.error("[MEAL Auth] OTP request error:", error);

    return NextResponse.json(
      { message: "Unable to process your request right now." },
      { status: 500 },
    );
  }
}
