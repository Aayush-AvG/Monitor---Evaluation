
import "server-only";

import { auth } from "@/lib/auth";

type AuthEndpoint =
  | "email-otp/send-verification-otp"
  | "sign-in/email-otp";

export async function forwardToBetterAuth(
  request: Request,
  endpoint: AuthEndpoint,
  payload: Record<string, string>,
) {
  const headers = new Headers();

  const forwardedHeaders = [
    "cookie",
    "origin",
    "user-agent",
    "x-forwarded-for",
    "x-forwarded-proto",
    "x-forwarded-host",
    "x-real-ip",
  ];

  for (const name of forwardedHeaders) {
    const value = request.headers.get(name);

    if (value) {
      headers.set(name, value);
    }
  }

  headers.set("content-type", "application/json");

  const authRequest = new Request(
    new URL(`/api/auth/${endpoint}`, request.url),
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
  );

  return auth.handler(authRequest);
}
