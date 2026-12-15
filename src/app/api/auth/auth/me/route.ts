import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { synchronizeAccountRestrictions } from "@/lib/auth/synchronize-account-restrictions";

export async function GET(request: Request) {
  const initialSession = await auth.api.getSession({
    headers: request.headers,
  });

  if (!initialSession?.user?.id) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  await synchronizeAccountRestrictions(initialSession.user.id);

  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Your session is no longer active." },
      { status: 401 },
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      fullName: true,
      email: true,
      accountStatus: true,
      organizationMemberships: {
        orderBy: { joinedAt: "asc" },
        take: 1,
        select: { role: true },
      },
    },
  });

  if (!user || user.accountStatus !== "ACTIVE") {
    return NextResponse.json(
      { error: "Your account is not active." },
      { status: 403 },
    );
  }

  return NextResponse.json({
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.organizationMemberships[0]?.role ?? "MEMBER",
    },
  });
}