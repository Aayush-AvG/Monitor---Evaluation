import { AppShell } from "@/components/layout/app-shell";
import { IndicatorsWorkspace } from "@/modules/indicators/components/indicators-workspace";

export default function IndicatorsPage() {
  return (
    <AppShell>
      <IndicatorsWorkspace />
    </AppShell>
  );
}