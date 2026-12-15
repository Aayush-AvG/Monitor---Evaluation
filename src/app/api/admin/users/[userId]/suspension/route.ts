import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";

type RouteContext = {
  params: Promise<{ userId: string }>;
};

const reasonSchema = z.string().trim().min(10).max(2000);
const dateSchema = z.string().datetime();

const restrictionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("schedule"),
    reason: reasonSchema,
    startAt: dateSchema,
    endAt: dateSchema.nullable().optional(),
  }),
  z.object({
    action: z.literal("suspend"),
    reason: reasonSchema,
    endAt: dateSchema.nullable().optional(),
  }),
  z.object({
    action: z.literal("cancel"),
    note: z.string().trim().max(2000).optional(),
  }),
  z.object({
    action: z.literal("restore"),
    note: z.string().trim().max(2000).optional(),
  }),
]);

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext,
) {
  const access = await requireAdmin();

  if (!access.authorized) {
    return access.response;
  }

  const { userId } = await params;

  if (userId === access.admin.id) {
    return NextResponse.json(
      { error: "Administrators cannot change restrictions on their own account." },
      { status: 409 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = restrictionSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid account restriction request.",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const now = new Date();

  const startAt =
    parsed.data.action === "schedule"
      ? new Date(parsed.data.startAt)
      : now;

  const endAt =
    "endAt" in parsed.data && parsed.data.endAt
      ? new Date(parsed.data.endAt)
      : null;

  if (
    (parsed.data.action === "schedule" ||
      parsed.data.action === "suspend") &&
    endAt &&
    endAt <= startAt
  ) {
    return NextResponse.json(
      { error: "The restriction end date must be later than its start date." },
      { status: 400 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: {
          id: userId,
          organizationMemberships: {
            some: { organizationId: access.admin.organizationId },
          },
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          accountStatus: true,
          organizationMemberships: {
            where: { role: "ADMIN" },
            select: {
              organizationId: true,
              role: true,
            },
            orderBy: { organizationId: "asc" },
          },
        },
      });

      if (!target) {
        return {
          error: "User not found in your organization.",
          status: 404,
        } as const;
      }

      const organizationIds = Array.from(
        new Set([
          access.admin.organizationId,
          ...target.organizationMemberships.map(
            (membership) => membership.organizationId,
          ),
        ]),
      ).sort();

      for (const organizationId of organizationIds) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "organizations"
          WHERE "id" = ${organizationId}
          FOR UPDATE
        `;
      }

      const actorMembership = await tx.organizationMember.findFirst({
        where: {
          organizationId: access.admin.organizationId,
          userId: access.admin.id,
          role: "ADMIN",
          user: { is: { accountStatus: "ACTIVE" } },
        },
        select: { id: true },
      });

      if (!actorMembership) {
        return {
          error: "Administrator access is no longer available.",
          status: 403,
        } as const;
      }

      if (
        parsed.data.action === "schedule" ||
        parsed.data.action === "suspend"
      ) {
        if (target.accountStatus !== "ACTIVE") {
          return {
            error: "Only active accounts can receive a new restriction.",
            status: 409,
          } as const;
        }

        const openRestriction = await tx.accountRestriction.findFirst({
          where: {
            userId,
            status: {
              in: [
                "SCHEDULED",
                "ACTIVE",
                "EXPIRED_PENDING_CONFIRMATION",
              ],
            },
          },
          select: { id: true },
        });

        if (openRestriction) {
          return {
            error: "This user already has an open account restriction.",
            status: 409,
          } as const;
        }

        for (const membership of target.organizationMemberships) {
          const activeAdminCount = await tx.organizationMember.count({
            where: {
              organizationId: membership.organizationId,
              role: "ADMIN",
              user: { is: { accountStatus: "ACTIVE" } },
            },
          });

          if (activeAdminCount <= 1) {
            return {
              error: "The organization's last active administrator cannot be restricted.",
              status: 409,
            } as const;
          }
        }

        const reason = parsed.data.reason;
        const restrictionStatus =
          startAt <= now ? "ACTIVE" : "SCHEDULED";

        if (restrictionStatus === "ACTIVE") {
          const suspended = await tx.user.updateMany({
            where: {
              id: userId,
              accountStatus: "ACTIVE",
            },
            data: { accountStatus: "SUSPENDED" },
          });

          if (suspended.count !== 1) {
            throw new Error("ACCOUNT_RESTRICTION_STATE_CONFLICT");
          }
        }

        const restriction = await tx.accountRestriction.create({
          data: {
            userId,
            status: restrictionStatus,
            reason,
            startAt,
            endAt,
            createdById: access.admin.id,
          },
          select: {
            id: true,
            status: true,
            startAt: true,
            endAt: true,
          },
        });

        if (restrictionStatus === "ACTIVE") {
          await tx.session.deleteMany({ where: { userId } });
        }

        await tx.auditLog.create({
          data: {
            actorId: access.admin.id,
            action:
              restrictionStatus === "ACTIVE"
                ? "ACCOUNT_SUSPENDED"
                : "ACCOUNT_RESTRICTION_SCHEDULED",
            entityType: "USER",
            entityId: userId,
            beforeData: { accountStatus: "ACTIVE" },
            afterData: {
              accountStatus:
                restrictionStatus === "ACTIVE"
                  ? "SUSPENDED"
                  : "ACTIVE",
              restrictionStatus,
            },
            metadata: {
              restrictionId: restriction.id,
              reason,
              startAt: startAt.toISOString(),
              endAt: endAt?.toISOString() ?? null,
            },
            ipAddress:
              request.headers
                .get("x-forwarded-for")
                ?.split(",")[0]
                ?.trim() ?? null,
            userAgent: request.headers.get("user-agent"),
          },
        });

        return {
          success: true,
          action:
            restrictionStatus === "ACTIVE"
              ? ("suspend" as const)
              : ("schedule" as const),
          accountStatus:
            restrictionStatus === "ACTIVE"
              ? ("SUSPENDED" as const)
              : ("ACTIVE" as const),
          restriction,
        };
      }

      if (parsed.data.action === "cancel") {
        const scheduled = await tx.accountRestriction.findFirst({
          where: { userId, status: "SCHEDULED" },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });

        if (!scheduled) {
          return {
            error: "No scheduled restriction was found to cancel.",
            status: 409,
          } as const;
        }

        const cancelled = await tx.accountRestriction.updateMany({
          where: {
            id: scheduled.id,
            status: "SCHEDULED",
          },
          data: {
            status: "CANCELLED",
            cancelledAt: now,
            cancellationReason:
              parsed.data.note || "Cancelled by administrator.",
          },
        });

        if (cancelled.count !== 1) {
          throw new Error("ACCOUNT_RESTRICTION_STATE_CONFLICT");
        }

        await tx.auditLog.create({
          data: {
            actorId: access.admin.id,
            action: "ACCOUNT_RESTRICTION_CANCELLED",
            entityType: "USER",
            entityId: userId,
            beforeData: { restrictionStatus: "SCHEDULED" },
            afterData: { restrictionStatus: "CANCELLED" },
            metadata: {
              restrictionId: scheduled.id,
              note: parsed.data.note ?? null,
            },
          },
        });

        return {
          success: true,
          action: "cancel" as const,
          restrictionId: scheduled.id,
        };
      }

      if (target.accountStatus !== "SUSPENDED") {
        return {
          error: "Only suspended accounts can be restored.",
          status: 409,
        } as const;
      }

      const activeRestriction = await tx.accountRestriction.findFirst({
        where: {
          userId,
          status: {
            in: ["ACTIVE", "EXPIRED_PENDING_CONFIRMATION"],
          },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          reason: true,
          status: true,
        },
      });

      if (!activeRestriction) {
        return {
          error: "No active restriction was found to restore.",
          status: 409,
        } as const;
      }

      const restored = await tx.user.updateMany({
        where: {
          id: userId,
          accountStatus: "SUSPENDED",
        },
        data: { accountStatus: "ACTIVE" },
      });

      if (restored.count !== 1) {
        throw new Error("ACCOUNT_RESTRICTION_STATE_CONFLICT");
      }

      const released = await tx.accountRestriction.updateMany({
        where: {
          id: activeRestriction.id,
          status: {
            in: ["ACTIVE", "EXPIRED_PENDING_CONFIRMATION"],
          },
        },
        data: {
          status: "RELEASED",
          restoredById: access.admin.id,
          restoredAt: now,
        },
      });

      if (released.count !== 1) {
        throw new Error("ACCOUNT_RESTRICTION_STATE_CONFLICT");
      }

      // Require a fresh sign-in after restoration.
      await tx.session.deleteMany({ where: { userId } });

      await tx.auditLog.create({
        data: {
          actorId: access.admin.id,
          action: "ACCOUNT_RESTORED",
          entityType: "USER",
          entityId: userId,
          beforeData: {
            accountStatus: "SUSPENDED",
            restrictionStatus: activeRestriction.status,
          },
          afterData: {
            accountStatus: "ACTIVE",
            restrictionStatus: "RELEASED",
          },
          metadata: {
            restrictionId: activeRestriction.id,
            previousReason: activeRestriction.reason,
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

      return {
        success: true,
        action: "restore" as const,
        accountStatus: "ACTIVE" as const,
        restrictionId: activeRestriction.id,
      };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status },
      );
    }

    return NextResponse.json({
      ...result,
      message:
        result.action === "schedule"
          ? "The account restriction has been scheduled."
          : result.action === "suspend"
            ? "The account has been suspended and existing sessions revoked."
            : result.action === "cancel"
              ? "The scheduled restriction has been cancelled."
              : "The account has been restored. The user must sign in again.",
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ACCOUNT_RESTRICTION_STATE_CONFLICT"
    ) {
      return NextResponse.json(
        {
          error: "The account or restriction changed during this request. Refresh and try again.",
        },
        { status: 409 },
      );
    }

    console.error("[MEN Admin] Account restriction update failed:", error);

    return NextResponse.json(
      { error: "Unable to update the account restriction." },
      { status: 500 },
    );
  }
}