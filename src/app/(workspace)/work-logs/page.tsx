import { AppShell } from "@/components/layout/app-shell";
import { WorkLogsWorkspace } from "@/modules/work-logs/components/work-logs-workspace";

export default function WorkLogsPage() {
  return (
    <AppShell>
      <WorkLogsWorkspace />
    </AppShell>
  );
}