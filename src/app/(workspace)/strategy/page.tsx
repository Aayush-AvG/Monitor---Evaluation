import { AppShell } from "@/components/layout/app-shell";
import { StrategyWorkspace } from "@/modules/strategy/components/strategy-workspace";

export default function StrategyPage() {
  return (
    <AppShell>
      <StrategyWorkspace />
    </AppShell>
  );
}