
import "server-only";

import { prisma } from "@/lib/prisma";

export async function resolveLoginEmail(identifier: string) {
  const normalized = identifier.trim().toLowerCase();

  if (!normalized) {
    return null;
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        {
          email: {
            equals: normalized,
            mode: "insensitive",
          },
        },
        {
          username: {
            equals: normalized,
            mode: "insensitive",
          },
        },
      ],
    },
    select: {
      email: true,
    },
  });

  return user?.email ?? null;
}
