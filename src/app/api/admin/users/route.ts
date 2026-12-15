import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/require-admin";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

export async function GET(request: NextRequest) {
  const access = await requireAdmin();

  if (!access.authorized) {
    return access.response;
  }

  const search = request.nextUrl.searchParams.get("q")?.trim();

  const members = await prisma.user.findMany({
    where: {
      organizationMemberships: {
        some: { organizationId: access.admin.organizationId },
      },
      ...(search
        ? {
            OR: [
              {
                fullName: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
              {
                email: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
              {
                username: {
                  contains: search,
                  mode: "insensitive" as const,
                },
              },
            ],
          }
        : {}),
    },
    select: { id: true },
    orderBy: { fullName: "asc" },
    take: 200,
  });

  for (let index = 0; index < members.length; index += 20) {
    await Promise.all(
      members.slice(index, index + 20).map((member) =>
        synchronizeAccountRestrictions(member.id),
      ),
    );
  }

  const users = await prisma.user.findMany({
    where: {
      id: { in: members.map((member) => member.id) },
    },
    select: {
      id: true,
      fullName: true,
      username: true,
      email: true,
      accountStatus: true,
      organizationMemberships: {
        where: { organizationId: access.admin.organizationId },
        select: { role: true },
        take: 1,
      },
      accountRestrictions: {
        where: {
          status: {
            in: [
              "SCHEDULED",
              "ACTIVE",
              "EXPIRED_PENDING_CONFIRMATION",
            ],
          },
        },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          status: true,
          reason: true,
          startAt: true,
          endAt: true,
          restorationRequestedAt: true,
          createdAt: true,
        },
      },
    },
    orderBy: { fullName: "asc" },
  });

  return NextResponse.json({
    users,
    currentAdminId: access.admin.id,
  });
}