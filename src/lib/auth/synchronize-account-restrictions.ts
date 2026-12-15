import "server-only";

import { prisma } from "@/lib/prisma";

export async function synchronizeAccountRestrictions(userId: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        accountStatus: true,
        organizationMemberships: {
          where: { role: "ADMIN" },
          orderBy: { organizationId: "asc" },
          select: { organizationId: true },
        },
      },
    });

    if (!user) return null;

    const dueRestriction = await tx.accountRestriction.findFirst({
      where: {
        userId,
        status: "SCHEDULED",
        startAt: { lte: now },
      },
      orderBy: { startAt: "asc" },
      select: {
        id: true,
        reason: true,
        startAt: true,
        endAt: true,
      },
    });

    if (dueRestriction && user.accountStatus === "ACTIVE") {
      let canActivate = true;

      // Protect the last active administrator in every organization.
      for (const membership of user.organizationMemberships) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "organizations"
          WHERE "id" = ${membership.organizationId}
          FOR UPDATE
        `;

        const activeAdmins = await tx.organizationMember.count({
          where: {
            organizationId: membership.organizationId,
            role: "ADMIN",
            user: { is: { accountStatus: "ACTIVE" } },
          },
        });

        if (activeAdmins <= 1) {
          canActivate = false;
          break;
        }
      }

      if (canActivate) {
        const userUpdate = await tx.user.updateMany({
          where: { id: userId, accountStatus: "ACTIVE" },
          data: { accountStatus: "SUSPENDED" },
        });

        if (userUpdate.count === 1) {
          const restrictionUpdate = await tx.accountRestriction.updateMany({
            where: { id: dueRestriction.id, status: "SCHEDULED" },
            data: { status: "ACTIVE" },
          });

          if (restrictionUpdate.count !== 1) {
            throw new Error("ACCOUNT_RESTRICTION_ACTIVATION_CONFLICT");
          }

          await tx.session.deleteMany({ where: { userId } });

          await tx.auditLog.create({
            data: {
              actorId: null,
              action: "ACCOUNT_RESTRICTION_ACTIVATED",
              entityType: "USER",
              entityId: userId,
              beforeData: {
                accountStatus: "ACTIVE",
                restrictionStatus: "SCHEDULED",
              },
              afterData: {
                accountStatus: "SUSPENDED",
                restrictionStatus: "ACTIVE",
              },
              metadata: {
                restrictionId: dueRestriction.id,
                reason: dueRestriction.reason,
                scheduledStartAt: dueRestriction.startAt.toISOString(),
              },
            },
          });
        }
      }
    }

    // Expiry does not restore access. It requires administrator confirmation.
    const expiredRestrictions = await tx.accountRestriction.findMany({
      where: {
        userId,
        status: "ACTIVE",
        endAt: { lte: now },
      },
      select: { id: true, reason: true, endAt: true },
    });

    for (const restriction of expiredRestrictions) {
      const updated = await tx.accountRestriction.updateMany({
        where: {
          id: restriction.id,
          status: "ACTIVE",
          endAt: { lte: now },
        },
        data: { status: "EXPIRED_PENDING_CONFIRMATION" },
      });

      if (updated.count === 1) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "ACCOUNT_RESTRICTION_EXPIRED_PENDING_CONFIRMATION",
            entityType: "USER",
            entityId: userId,
            beforeData: { restrictionStatus: "ACTIVE" },
            afterData: {
              restrictionStatus: "EXPIRED_PENDING_CONFIRMATION",
            },
            metadata: {
              restrictionId: restriction.id,
              reason: restriction.reason,
              endedAt: restriction.endAt?.toISOString() ?? null,
              accountRemainsSuspended: true,
            },
          },
        });
      }
    }

    // Repair an inconsistent account if an open restriction exists.
    const openRestriction = await tx.accountRestriction.findFirst({
      where: {
        userId,
        status: { in: ["ACTIVE", "EXPIRED_PENDING_CONFIRMATION"] },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        reason: true,
        status: true,
      },
    });

    if (openRestriction) {
      const suspended = await tx.user.updateMany({
        where: { id: userId, accountStatus: "ACTIVE" },
        data: { accountStatus: "SUSPENDED" },
      });

      if (suspended.count === 1) {
        await tx.session.deleteMany({ where: { userId } });

        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "ACCOUNT_RESTRICTION_STATE_REPAIRED",
            entityType: "USER",
            entityId: userId,
            beforeData: { accountStatus: "ACTIVE" },
            afterData: { accountStatus: "SUSPENDED" },
            metadata: {
              restrictionId: openRestriction.id,
              restrictionStatus: openRestriction.status,
            },
          },
        });
      }
    }

    return {
      accountStatus: openRestriction ? "SUSPENDED" : user.accountStatus,
    };
  });
}