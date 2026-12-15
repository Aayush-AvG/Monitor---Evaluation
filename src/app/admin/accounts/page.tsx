import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/lib/auth/require-admin";
import { AccountAccessWorkspace } from "@/modules/admin-accounts/components/account-access-workspace";

import "@/modules/admin-accounts/components/account-access-workspace.css";

export default async function AdminAccountsPage() {
  const access = await requireAdmin();

  if (!access.authorized) {
    if (access.response.status === 401) {
      redirect("/login");
    }

    redirect("/");
  }

  return (
    <AppShell>
      <div className="dashboard-content">
        <AccountAccessWorkspace />
      </div>
    </AppShell>
  );
}