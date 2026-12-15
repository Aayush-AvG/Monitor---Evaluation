import { NextResponse } from "next/server";
import { z } from "zod";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

const requestSchema = z.object({
  note: z.string().trim().max(2000).optional(),
});

export async function POST(request: Request) {
  const initialSession = await auth.api.getSession({
    headers: await headers(),
  });

  if (!initialSession?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to request restoration." },
      { status: 401 },
    );
  }

  await synchronizeAccountRestrictions(initialSession.user.id);

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Your session expired. Sign in again and retry." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body ?? {});

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid restoration request." },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { accountStatus: true },
  });

  if (!user || user.accountStatus !== "SUSPENDED") {
    return NextResponse.json(
      { error: "Your account does not currently require restoration." },
      { status: 409 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const restriction = await tx.accountRestriction.findFirst({
        where: {
          userId: session.user.id,
          status: {
            in: ["ACTIVE", "EXPIRED_PENDING_CONFIRMATION"],
          },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          restorationRequestedAt: true,
        },
      });

      if (!restriction) {
        return {
          error: "No restorable account restriction was found.",
        } as const;
      }

      if (restriction.restorationRequestedAt) {
        return {
          error: "A restoration request has already been submitted.",
        } as const;
      }

      const requestedAt = new Date();

      const updated = await tx.accountRestriction.updateMany({
        where: {
          id: restriction.id,
          status: {
            in: ["ACTIVE", "EXPIRED_PENDING_CONFIRMATION"],
          },
          restorationRequestedAt: null,
        },
        data: { restorationRequestedAt: requestedAt },
      });

      if (updated.count !== 1) {
        return {
          error: "The restriction changed. Refresh and try again.",
        } as const;
      }

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "ACCOUNT_RESTORATION_REQUESTED",
          entityType: "USER",
          entityId: session.user.id,
          beforeData: { restorationRequestedAt: null },
          afterData: {
            restorationRequestedAt: requestedAt.toISOString(),
          },
          metadata: {
            restrictionId: restriction.id,
            restrictionStatus: restriction.status,
            note: parsed.data.note ?? null,
          },
          ipAddress:
            request.headers
              .get("x-forwarded-for")
              ?.split(",")[0]
              ?.trim() ?? null,
          userAgent: request.headers.get("user-agent"),
        },
      });

      return { success: true } as const;
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Your restoration request has been sent to an administrator.",
    });
  } catch (error) {
    console.error("[MEN Auth] Restoration request failed:", error);

    return NextResponse.json(
      { error: "Unable to submit your restoration request." },
      { status: 500 },
    );
  }
}