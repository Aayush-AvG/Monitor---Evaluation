
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ClipboardCheck,
  Clock3,
  FolderKanban,
  Layers3,
  Target,
  Users,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { requireActiveUser } from "@/lib/auth/require-active-user";
import { prisma } from "@/lib/prisma";

function formatDate(value: Date | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(value);
}

function relativeTime(value: Date) {
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - value.getTime()) / 1000),
  );

  const formatter = new Intl.RelativeTimeFormat("en", {
    numeric: "auto",
  });

  if (seconds < 60) return formatter.format(-seconds, "second");

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return formatter.format(-minutes, "minute");

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return formatter.format(-hours, "hour");

  return formatter.format(-Math.floor(hours / 24), "day");
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase();
}

function statusClass(status: string) {
  switch (status) {
    case "ACTIVE":
      return "status-active";
    case "COMPLETED":
      return "status-completed";
    case "ON_HOLD":
      return "status-delayed";
    case "CANCELLED":
      return "status-inactive";
    default:
      return "status-review";
  }
}

const approvalLabels: Record<string, string> = {
  ATTENDANCE: "Attendance review",
  TIME_ENTRY: "Work log review",
  REPORT: "Project report review",
};

export default async function DashboardPage() {
  const currentUser = await requireActiveUser();

  const membership = await prisma.organizationMember.findFirst({
    where: {
      userId: currentUser.id,
    },
    orderBy: {
      joinedAt: "asc",
    },
    select: {
      organizationId: true,
      role: true,
      organization: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!membership) {
    return (
      <AppShell>
        <div className="dashboard-content">
          <section className="content-card">
            <h1 className="card-title">Organization membership required</h1>
            <p className="card-subtitle">
              Your account is active, but it is not connected to an organization.
              Contact an administrator.
            </p>
          </section>
        </div>
      </AppShell>
    );
  }

  const organizationId = membership.organizationId;

  const [
    priorityCount,
    outputCount,
    projectCount,
    activityCount,
    activeMemberCount,
    indicatorCount,
    approvalRows,
    projects,
    recentActivities,
  ] = await Promise.all([
    prisma.priority.count({
      where: {
        organizationId,
        archivedAt: null,
      },
    }),

    prisma.output.count({
      where: {
        organizationId,
        archivedAt: null,
        priority: {
          archivedAt: null,
        },
      },
    }),

    prisma.project.count({
      where: {
        organizationId,
        archivedAt: null,
      },
    }),

    prisma.activity.count({
      where: {
        project: {
          organizationId,
          archivedAt: null,
        },
      },
    }),

    prisma.organizationMember.count({
      where: {
        organizationId,
        user: {
          accountStatus: "ACTIVE",
        },
      },
    }),

    prisma.indicator.count({
      where: {
        organizationId,
        archivedAt: null,
      },
    }),

    prisma.approvalRequest.findMany({
      where: {
        status: "SUBMITTED",
      },
      select: {
        targetType: true,
      },
    }),

    prisma.project.findMany({
      where: {
        organizationId,
        archivedAt: null,
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 6,
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        endDate: true,
        output: {
          select: {
            title: true,
            priority: {
              select: {
                title: true,
              },
            },
          },
        },
        activities: {
          select: {
            status: true,
          },
        },
      },
    }),

    prisma.activity.findMany({
      where: {
        project: {
          organizationId,
          archivedAt: null,
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 6,
      select: {
        id: true,
        title: true,
        createdAt: true,
        creator: {
          select: {
            fullName: true,
          },
        },
        project: {
          select: {
            name: true,
          },
        },
      },
    }),
  ]);

  const approvalCounts = approvalRows.reduce<Record<string, number>>(
    (counts, approval) => {
      counts[approval.targetType] =
        (counts[approval.targetType] ?? 0) + 1;

      return counts;
    },
    {},
  );

  const pendingApprovalCount = approvalRows.length;

  const metrics = [
    {
      label: "Organizational priorities",
      value: priorityCount,
      icon: Target,
      detail: "Non-archived priorities",
    },
    {
      label: "Defined outputs",
      value: outputCount,
      icon: Layers3,
      detail: "Linked to active priorities",
    },
    {
      label: "Projects",
      value: projectCount,
      icon: FolderKanban,
      detail: "Non-archived projects",
    },
    {
      label: "Activities",
      value: activityCount,
      icon: Activity,
      detail: "Across non-archived projects",
    },
  ];

  return (
    <AppShell>
      <div className="dashboard-content">
        <section className="page-heading">
          <div>
            <div className="eyebrow">
              Workspace / Overview
            </div>

            <h1 className="page-title">
              Organization Dashboard
            </h1>

            <p className="page-description">
              {membership.organization.name} — monitor priorities,
              outputs, projects and implementation.
            </p>
          </div>

          {membership.role === "ADMIN" ? (
            <Link
              href="/strategy#priority-create"
              className="button-primary"
            >
              <Target size={16} />
              Create priority
            </Link>
          ) : (
            <Link href="/strategy" className="button-secondary">
              View strategy
              <ArrowRight size={15} />
            </Link>
          )}
        </section>

        <section
          className="stats-grid"
          aria-label="Organization planning totals"
        >
          {metrics.map((metric) => {
            const Icon = metric.icon;

            return (
              <article className="stat-card" key={metric.label}>
                <div className="stat-top">
                  <span>{metric.label}</span>

                  <div className="stat-icon" aria-hidden="true">
                    <Icon size={18} />
                  </div>
                </div>

                <div className="stat-value">
                  {metric.value}
                </div>

                <div className="stat-bottom">
                  <span>{metric.detail}</span>
                </div>
              </article>
            );
          })}
        </section>

        <section
          className="dashboard-grid"
          aria-label="Organization snapshot and pending approvals"
        >
          <article className="content-card">
            <div className="card-heading">
              <div>
                <h2 className="card-title">
                  Organization snapshot
                </h2>

                <p className="card-subtitle">
                  Current workforce and monitoring records
                </p>
              </div>
            </div>

            <ul className="approval-list">
              <li className="approval-item">
                <div className="approval-icon">
                  <Users size={17} />
                </div>

                <div>
                  <div className="approval-title">
                    Active organization members
                  </div>
                  <div className="approval-meta">
                    Approved accounts with membership
                  </div>
                </div>

                <span className="approval-count">
                  {activeMemberCount}
                </span>
              </li>

              <li className="approval-item">
                <div className="approval-icon">
                  <Target size={17} />
                </div>

                <div>
                  <div className="approval-title">
                    Active indicators
                  </div>
                  <div className="approval-meta">
                    Non-archived indicator definitions
                  </div>
                </div>

                <span className="approval-count">
                  {indicatorCount}
                </span>
              </li>

              <li className="approval-item">
                <div className="approval-icon">
                  <ClipboardCheck size={17} />
                </div>

                <div>
                  <div className="approval-title">
                    Pending approvals
                  </div>
                  <div className="approval-meta">
                    Submitted items awaiting review
                  </div>
                </div>

                <span className="approval-count">
                  {pendingApprovalCount}
                </span>
              </li>
            </ul>
          </article>

          <article className="content-card">
            <div className="card-heading">
              <div>
                <h2 className="card-title">
                  Approval queue
                </h2>

                <p className="card-subtitle">
                  Submitted records grouped by type
                </p>
              </div>
            </div>

            {pendingApprovalCount === 0 ? (
             <p className="card-subtitle">
  There are no submitted approval requests.
</p>
            ) : (
              <ul className="approval-list">
                {Object.entries(approvalCounts).map(([type, count]) => (
                  <li className="approval-item" key={type}>
                    <div className="approval-icon">
                      <ClipboardCheck size={17} />
                    </div>

                    <div>
                      <div className="approval-title">
                        {approvalLabels[type] ?? type}
                      </div>
                      <div className="approval-meta">
                        Awaiting review
                      </div>
                    </div>

                    <span className="approval-count">
                      {count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </section>

        <section className="content-card projects-card">
          <div className="card-heading">
            <div>
              <h2 className="card-title">
                Project overview
              </h2>

              <p className="card-subtitle">
                Projects and their linked strategic outputs
              </p>
            </div>

            <Link href="/projects" className="text-link">
              All projects <ArrowRight size={12} />
            </Link>
          </div>

          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">PROJECT</th>
                  <th scope="col">STRATEGIC OUTPUT</th>
                  <th scope="col">ACTIVITY COMPLETION</th>
                  <th scope="col">STATUS</th>
                  <th scope="col">END DATE</th>
                </tr>
              </thead>

              <tbody>
                {projects.map((project) => {
                  const total = project.activities.length;
                  const completed = project.activities.filter(
                    (activity) => activity.status === "COMPLETED",
                  ).length;

                  const progress =
                    total > 0
                      ? Math.round((completed / total) * 100)
                      : null;

                  return (
                    <tr key={project.id}>
                      <td>
                        <div className="project-name">
                          {project.name}
                        </div>

                        <div className="project-code">
                          {project.code || "No project code"}
                        </div>
                      </td>

                      <td>
                        <div className="project-name">
                          {project.output.title}
                        </div>

                        <div className="project-code">
                          {project.output.priority.title}
                        </div>
                      </td>

                      <td>
                        {progress === null
                          ? "No activities yet"
                          : `${completed}/${total} · ${progress}%`}
                      </td>

                      <td>
                        <span
                          className={`status-badge ${statusClass(project.status)}`}
                        >
                          {statusLabel(project.status)}
                        </span>
                      </td>

                      <td>{formatDate(project.endDate)}</td>
                    </tr>
                  );
                })}

                {projects.length === 0 && (
                  <tr>
                    <td colSpan={5}>
                      No projects have been created yet. Create an
                      organizational priority and output first, then add a
                      project.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="content-card">
          <div className="card-heading">
            <div>
              <h2 className="card-title">
                Recently created activities
              </h2>

              <p className="card-subtitle">
                Latest activity records across the organization
              </p>
            </div>

            <Link href="/activities" className="text-link">
              All activities <ArrowRight size={12} />
            </Link>
          </div>

          {recentActivities.length === 0 ? (
            <p className="card-subtitle">
  There are no submitted approval requests.
</p>
          ) : (
            <ul className="activity-list">
              {recentActivities.map((item) => (
                <li className="activity-item" key={item.id}>
                  <div className="activity-marker" aria-hidden="true" />

                  <div>
                    <div className="activity-description">
                      {item.title}
                    </div>

                    <div className="activity-time">
                      <Clock3 size={11} />
                      <span>
                        {item.project.name}
                        {" · "}
                        {item.creator?.fullName ?? "Unknown creator"}
                        {" · "}
                        {relativeTime(item.createdAt)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
