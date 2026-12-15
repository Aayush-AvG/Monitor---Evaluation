import type { ReactNode } from "react";

import { requireActiveUser } from "@/lib/auth/require-active-user";

/**
 * Every route placed in this group is protected by the same active-account
 * check. Route-group names do not change the public URL.
 */
export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireActiveUser();

  return children;
}