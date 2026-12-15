
import "server-only";

import {
  createHmac,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import { prisma } from "@/lib/prisma";

function getSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("AUTH_SECRET is missing.");
  }

  return secret;
}

export function createRegistrationOTP() {
  return randomInt(100000, 1000000).toString();
}

export function hashRegistrationOTP(otp: string) {
  return createHmac("sha256", getSecret())
    .update(`MEAL:registration:otp:${otp}`)
    .digest("hex");
}

export function verifyRegistrationOTP(
  suppliedOTP: string,
  storedHash: string,
) {
  const suppliedHash = Buffer.from(
    hashRegistrationOTP(suppliedOTP),
    "hex",
  );

  const expectedHash = Buffer.from(storedHash, "hex");

  if (suppliedHash.length !== expectedHash.length) {
    return false;
  }

  return timingSafeEqual(suppliedHash, expectedHash);
}

function hashRateLimitKey(value: string) {
  return createHmac("sha256", getSecret())
    .update(`MEAL:registration:rate-limit:${value}`)
    .digest("hex");
}

/**
 * Returns the exact HMAC keys used by email-specific registration
 * rate limits. These must stay synchronized with the registration routes.
 */
export function getRegistrationEmailRateLimitKeys(email: string) {
  const normalizedEmail = email.trim().toLowerCase();

  const scopes = [
    "registration:request:email",
    "resend-email",
    "verify-email",
  ];

  return scopes.map((scope) =>
    hashRateLimitKey(`${scope}:${normalizedEmail}`),
  );
}

export function getRequestIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

interface RateLimitInput {
  scope: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

export async function consumeRegistrationRateLimit({
  scope,
  identifier,
  limit,
  windowSeconds,
}: RateLimitInput) {
  const now = new Date();
  const resetBefore = new Date(
    now.getTime() - windowSeconds * 1000,
  );
  const expiresAt = new Date(
    now.getTime() + windowSeconds * 1000,
  );

  const key = hashRateLimitKey(
    `${scope}:${identifier.trim().toLowerCase()}`,
  );

  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "registration_rate_limits" (
      "key",
      "count",
      "windowStartedAt",
      "expiresAt",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${key},
      1,
      ${now},
      ${expiresAt},
      ${now},
      ${now}
    )
    ON CONFLICT ("key")
    DO UPDATE SET
      "count" = CASE
        WHEN "registration_rate_limits"."windowStartedAt" <= ${resetBefore}
        THEN 1
        ELSE "registration_rate_limits"."count" + 1
      END,
      "windowStartedAt" = CASE
        WHEN "registration_rate_limits"."windowStartedAt" <= ${resetBefore}
        THEN ${now}
        ELSE "registration_rate_limits"."windowStartedAt"
      END,
      "expiresAt" = CASE
        WHEN "registration_rate_limits"."windowStartedAt" <= ${resetBefore}
        THEN ${expiresAt}
        ELSE "registration_rate_limits"."expiresAt"
      END,
      "updatedAt" = ${now}
    RETURNING "count"
  `;

  const count = Number(rows[0]?.count ?? 0);

  return {
    allowed: count <= limit,
    count,
    remaining: Math.max(0, limit - count),
  };
}
