
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { cleanupExpiredApplicants } from "@/lib/onboarding/cleanup-expired-applicants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    return false;
  }

  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return false;
  }

  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);

  if (supplied.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(supplied, expected);
}

export async function POST(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "Cleanup service is not configured." },
      { status: 503 },
    );
  }

  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 401 },
    );
  }

  try {
    const result = await cleanupExpiredApplicants();

    return NextResponse.json({
      success: true,
      message: "Applicant cleanup completed.",
      result,
    });
  } catch (error) {
    console.error("[MEN Maintenance] Applicant cleanup failed:", error);

    return NextResponse.json(
      { error: "Applicant cleanup could not be completed." },
      { status: 500 },
    );
  }
}
