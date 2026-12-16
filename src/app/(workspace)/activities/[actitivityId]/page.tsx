
import { AppShell } from "@/components/layout/app-shell";
import { ActivityDetailWorkspace } from "@/modules/activities/components/activitiy-detail-workspace";

type ActivityDetailPageProps = {
  params: Promise<{ activityId: string }>;
};

export default async function ActivityDetailPage({
  params,
}: ActivityDetailPageProps) {
  const { activityId } = await params;

  return (
    <AppShell>
      <ActivityDetailWorkspace activityId={activityId} />
    </AppShell>
  );
}
