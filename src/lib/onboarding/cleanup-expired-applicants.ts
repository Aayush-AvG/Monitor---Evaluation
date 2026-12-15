
import "server-only";

import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/prisma";
import { getRegistrationEmailRateLimitKeys } from "@/lib/registeration/security";

const CLEANUP_BATCH_SIZE = 50;

type CleanupResult = {
  scanned: number;
  deleted: number;
  skipped: number;
  failed: number;
  expiredRateLimitsRemoved: number;
};

export async function cleanupExpiredApplicants(): Promise<CleanupResult> {
  const now = new Date();

  const candidates = await prisma.onboardingApplication.findMany({
    where: {
      OR: [
        {
          status: "DECLINED",
          appealDeadlineAt: { lte: now },
          appeal: { is: null },
        },
        {
          status: "CLOSED",
          appeal: {
            is: { status: "DECLINED" },
          },
        },
      ],
    },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: CLEANUP_BATCH_SIZE,
  });

  const result: CleanupResult = {
    scanned: candidates.length,
    deleted: 0,
    skipped: 0,
    failed: 0,
    expiredRateLimitsRemoved: 0,
  };

  for (const candidate of candidates) {
    try {
      const outcome = await prisma.$transaction(
        async (tx) => {
          const application =
            await tx.onboardingApplication.findUnique({
              where: { id: candidate.id },
              select: {
                id: true,
                status: true,
                appealDeadlineAt: true,
                applicant: {
                  select: {
                    id: true,
                    email: true,
                    accountStatus: true,
                    _count: {
                      select: {
                        approvedUsers: true,
                        organizationMemberships: true,
                        projectMemberships: true,
                        teamMemberships: true,
                        assignedActivities: true,
                        createdPriorities: true,
                        createdOutputs: true,
                        createdProjects: true,
                        createdActivities: true,
                        attendanceRecords: true,
                        recordedAttendance: true,
                        timeEntries: true,
                        reports: true,
                        requestedApprovals: true,
                        reviewedApprovals: true,
                        uploadedEvidence: true,
                        comments: true,
                        notifications: true,
                        syncMutations: true,
                        reviewedApplications: true,
                        reviewedAppeals: true,
                        restrictionsCreated: true,
                        restrictionsRestored: true,
                        accountRestrictions: true,
                        employmentRecords: true,
                        employmentActions: true,
                      },
                    },
                  },
                },
                appeal: {
                  select: {
                    id: true,
                    status: true,
                  },
                },
              },
            });

          if (!application) {
            return "SKIPPED" as const;
          }

          const isExpiredInitialDecline =
            application.status === "DECLINED" &&
            application.applicant.accountStatus === "DECLINED" &&
            application.appealDeadlineAt !== null &&
            application.appealDeadlineAt <= now &&
            application.appeal === null;

          const isDeclinedAppeal =
            application.status === "CLOSED" &&
            application.applicant.accountStatus === "DECLINED" &&
            application.appeal?.status === "DECLINED";

          if (!isExpiredInitialDecline && !isDeclinedAppeal) {
            return "SKIPPED" as const;
          }

          const counts = application.applicant._count;

          // Audit logs are intentionally excluded. They are anonymized
          // below and must not prevent otherwise safe cleanup.
          const hasOperationalRecords = Object.values(counts).some(
            (count) => count > 0,
          );

          if (hasOperationalRecords) {
            return "SKIPPED" as const;
          }

          const email = application.applicant.email
            .trim()
            .toLowerCase();

          const reason = isDeclinedAppeal
            ? "APPEAL_DECLINED"
            : "INITIAL_DECLINE_EXPIRED";

          // Retain a permanent, independent email block.
          await tx.blockedRegistrationEmail.upsert({
            where: { email },
            create: {
              email,
              reason,
            },
            update: {
              reason,
            },
          });

          // Anonymize events performed by the applicant.
          await tx.auditLog.updateMany({
            where: {
              actorId: application.applicant.id,
            },
            data: {
              actorId: null,
              beforeData: Prisma.DbNull,
              afterData: Prisma.DbNull,
              metadata: Prisma.DbNull,
              ipAddress: null,
              userAgent: null,
            },
          });

          // Anonymize events referring to the applicant or application.
          // This also handles the registration-submitted audit event.
          await tx.auditLog.updateMany({
            where: {
              entityId: {
                in: [application.id, application.applicant.id],
              },
            },
            data: {
              entityId: "REDACTED",
              beforeData: Prisma.DbNull,
              afterData: Prisma.DbNull,
              metadata: Prisma.DbNull,
              ipAddress: null,
              userAgent: null,
            },
          });

          // Remove the applicant's pending OTP challenge.
          await tx.registrationChallenge.deleteMany({
            where: { email },
          });

          // Remove Better Auth verification records associated with
          // this email, without touching unrelated users' records.
          // Better Auth email-OTP identifiers use the exact
          // `<type>-otp-<email>` format. Delete only known exact identifiers;
          // substring matching could remove another user's verification.
          await tx.verification.deleteMany({
            where: {
              identifier: {
                in: [
                  `sign-in-otp-${email}`,
                  `email-verification-otp-${email}`,
                  `change-email-otp-${email}`,
                ],
              },
            },
          });

          // Remove the exact email-specific HMAC rate-limit keys.
          const rateLimitKeys =
            getRegistrationEmailRateLimitKeys(email);

          await tx.registrationRateLimit.deleteMany({
            where: {
              key: { in: rateLimitKeys },
            },
          });

          // Remove appeal before application because its relation
          // uses onDelete: Restrict.
          await tx.onboardingAppeal.deleteMany({
            where: {
              applicationId: application.id,
            },
          });

          // Delete only if the application is still in the exact state we
          // inspected. If another administrator changed it meanwhile, the
          // transaction is rolled back rather than deleting the new state.
          const applicationDelete = await tx.onboardingApplication.deleteMany({
            where: {
              id: application.id,
              userId: application.applicant.id,
              status: application.status,
            },
          });

          if (applicationDelete.count !== 1) {
            throw new Error("ONBOARDING_APPLICATION_STATE_CHANGED");
          }

          // The conditional status check protects against an approval or
          // account-state change racing with this cleanup transaction.
          // Better Auth sessions/accounts cascade only after this succeeds.
          const userDelete = await tx.user.deleteMany({
            where: {
              id: application.applicant.id,
              accountStatus: "DECLINED",
            },
          });

          if (userDelete.count !== 1) {
            throw new Error("APPLICANT_ACCOUNT_STATE_CHANGED");
          }

          return "DELETED" as const;
        },
        {
          maxWait: 10_000,
          timeout: 20_000,
        },
      );

      if (outcome === "DELETED") {
        result.deleted += 1;
      } else {
        result.skipped += 1;
      }
    } catch (error) {
      result.failed += 1;

      console.error("[MEN Onboarding Cleanup] Applicant cleanup failed:", {
        applicationId: candidate.id,
        error,
      });
    }
  }

  // IP-based rate-limit keys cannot be associated with an applicant
  // after the fact. Expired entries are safely removed globally.
  try {
    const expired = await prisma.registrationRateLimit.deleteMany({
      where: {
        expiresAt: { lte: now },
      },
    });

    result.expiredRateLimitsRemoved = expired.count;
  } catch (error) {
    console.error(
      "[MEN Onboarding Cleanup] Expired rate-limit cleanup failed:",
      error,
    );
  }

  return result;
}