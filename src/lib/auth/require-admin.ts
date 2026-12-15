import "server-only";

import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

export async function requireAdmin() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  await synchronizeAccountRestrictions(session.user.id);

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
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
        orderBy: { joinedAt: "asc" },
        take: 1,
      },
    },
  });

  if (!user || user.accountStatus !== "ACTIVE") {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Your account is not authorized to access this resource." },
        { status: 403 },
      ),
    };
  }

  const membership = user.organizationMemberships[0];

  if (!membership) {
    return {
      authorized: false as const,
      response: NextResponse.json(
        { error: "Administrator access required." },
        { status: 403 },
      ),
    };
  }

  return {
    authorized: true as const,
    admin: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      organizationId: membership.organizationId,
    },
  };
}