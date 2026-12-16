
import { AppShell } from "@/components/layout/app-shell";
import { ProjectDetailWorkspace } from "@/modules/projects/components/project-detail-workspace";

type PageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function ProjectDetailPage({
  params,
}: PageProps) {
  const { projectId } = await params;

  return (
    <AppShell>
      <ProjectDetailWorkspace projectId={projectId} />
    </AppShell>
  );
}
