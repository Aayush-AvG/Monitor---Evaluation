
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// --------------------------------------------------
// 1. Environment configuration
// --------------------------------------------------

const connectionString = process.env.DIRECT_URL;

const adminEmail = process.env.INITIAL_ADMIN_EMAIL
  ?.trim()
  .toLowerCase();

const adminName = process.env.INITIAL_ADMIN_NAME?.trim();

const organizationName =
  process.env.INITIAL_ORGANIZATION_NAME?.trim();

const organizationSlug =
  process.env.INITIAL_ORGANIZATION_SLUG?.trim().toLowerCase() ||
  "men";

// --------------------------------------------------
// 2. Validate environment variables
// --------------------------------------------------

if (!connectionString) {
  throw new Error("DIRECT_URL is missing from the environment.");
}

if (!adminEmail) {
  throw new Error("INITIAL_ADMIN_EMAIL is missing from the environment.");
}

if (!adminName) {
  throw new Error("INITIAL_ADMIN_NAME is missing from the environment.");
}

if (!organizationName) {
  throw new Error(
    "INITIAL_ORGANIZATION_NAME is missing from the environment.",
  );
}

if (!organizationSlug) {
  throw new Error("INITIAL_ORGANIZATION_SLUG cannot be empty.");
}

// Capture validated values as definite strings.
const validatedConnectionString: string = connectionString;
const validatedAdminEmail: string = adminEmail;
const validatedAdminName: string = adminName;
const validatedOrganizationName: string = organizationName;
const validatedOrganizationSlug: string = organizationSlug;

// --------------------------------------------------
// 3. Prisma initialization
// --------------------------------------------------

const adapter = new PrismaPg({
  connectionString: validatedConnectionString,
});

const prisma = new PrismaClient({
  adapter,
});

// --------------------------------------------------
// 4. Initial MEN bootstrap
// --------------------------------------------------

async function bootstrapAdmin() {
  console.log("-----------------------------------");
  console.log("MEN INITIAL ADMIN BOOTSTRAP");
  console.log("-----------------------------------");

  const result = await prisma.$transaction(async (tx) => {
    // ----------------------------------------------
    // A. Create or retrieve the organization
    // ----------------------------------------------

    const existingOrganization = await tx.organization.findUnique({
      where: {
        slug: validatedOrganizationSlug,
      },
    });

    let organization = existingOrganization;

    if (!organization) {
      organization = await tx.organization.create({
        data: {
          name: validatedOrganizationName,
          slug: validatedOrganizationSlug,
        },
      });

      console.log("Organization created.");
    } else if (organization.name !== validatedOrganizationName) {
      throw new Error(
        "An organization with this slug already exists " +
          "but has a different name. Refusing to overwrite it.",
      );
    } else {
      console.log("Existing organization found.");
    }

    // ----------------------------------------------
    // B. Create or retrieve the initial Admin user
    // ----------------------------------------------

    let admin = await tx.user.findUnique({
      where: {
        email: validatedAdminEmail,
      },
    });

    let adminCreated = false;

    if (!admin) {
      admin = await tx.user.create({
        data: {
          email: validatedAdminEmail,
          fullName: validatedAdminName,
          emailVerified: true,
          accountStatus: "ACTIVE",
          approvedAt: new Date(),
        },
      });

      adminCreated = true;

      console.log("Initial administrator created.");
    } else {
      // Do not automatically promote an unexpected account.
      if (!admin.emailVerified) {
        throw new Error(
          "The configured administrator account exists but its " +
            "email is not verified. Refusing automatic promotion.",
        );
      }

      if (admin.accountStatus !== "ACTIVE") {
        throw new Error(
          `The configured administrator account has status ` +
            `"${admin.accountStatus}". Refusing automatic promotion.`,
        );
      }

      console.log("Existing active administrator found.");
    }

    // ----------------------------------------------
    // C. Establish organization membership
    // ----------------------------------------------

    const previousMembership =
      await tx.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: organization.id,
            userId: admin.id,
          },
        },
        select: {
          id: true,
          role: true,
        },
      });

    await tx.organizationMember.upsert({
      where: {
        organizationId_userId: {
          organizationId: organization.id,
          userId: admin.id,
        },
      },

      create: {
        organizationId: organization.id,
        userId: admin.id,
        role: "ADMIN",
      },

      update: {
        role: "ADMIN",
      },
    });

    // ----------------------------------------------
    // D. Create default organization settings
    // ----------------------------------------------

    await tx.organizationSettings.upsert({
      where: {
        organizationId: organization.id,
      },

      create: {
        organizationId: organization.id,
        timezone: "Asia/Kathmandu",
      },

      update: {},
    });

    // ----------------------------------------------
    // E. Record bootstrap activity
    // ----------------------------------------------

    const membershipChanged =
      previousMembership?.role !== "ADMIN";

    if (adminCreated || membershipChanged) {
      await tx.auditLog.create({
        data: {
          actorId: admin.id,

          action: "INITIAL_ADMIN_BOOTSTRAPPED",

          entityType: "USER",
          entityId: admin.id,

          beforeData: {
            accountStatus: adminCreated
              ? null
              : admin.accountStatus,

            organizationRole:
              previousMembership?.role ?? null,
          },

          afterData: {
            accountStatus: "ACTIVE",
            emailVerified: true,
            organizationRole: "ADMIN",
            organizationId: organization.id,
          },

          metadata: {
            source: "initial_admin_bootstrap",
          },
        },
      });
    }

    return {
      organization,
      admin,
      adminCreated,
    };
  });

  // ------------------------------------------------
  // 5. Report successful bootstrap
  // ------------------------------------------------

  console.log("");
  console.log("-----------------------------------");
  console.log("BOOTSTRAP COMPLETED SUCCESSFULLY");
  console.log("-----------------------------------");

  console.log(`Organization: ${result.organization.name}`);
  console.log(`Organization ID: ${result.organization.id}`);

  console.log(`Admin name: ${result.admin.fullName}`);
  console.log(`Admin email: ${result.admin.email}`);
  console.log(`Admin ID: ${result.admin.id}`);

  console.log("Account status: ACTIVE");
  console.log("Email verified: YES");
  console.log("Organization role: ADMIN");

  console.log(
    `Admin account created now: ${result.adminCreated ? "YES" : "NO"}`,
  );

  console.log("-----------------------------------");
}

// --------------------------------------------------
// 6. Execute and disconnect
// --------------------------------------------------

bootstrapAdmin()
  .catch((error: unknown) => {
    console.error("MEN bootstrap failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
