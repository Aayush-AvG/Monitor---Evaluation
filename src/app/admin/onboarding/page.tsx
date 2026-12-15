
import { redirect } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/lib/auth/require-admin";
import { OnboardingWorkspace } from "@/modules/admin-onboarding/components/onboarding-workspace";

import "@/modules/admin-onboarding/components/onboarding-workspace.css";

export default async function AdminOnboardingPage() {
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
        <OnboardingWorkspace />
      </div>
    </AppShell>
  );
}
