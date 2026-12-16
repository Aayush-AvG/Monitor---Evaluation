
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FolderKanban,
  MapPin,
  RefreshCw,
  Users,
} from "lucide-react";

import "@/modules/planning/components/planning-workspace.css";

type ProjectStatus =
  | "PLANNING"
  | "ACTIVE"
  | "ON_HOLD"
  | "COMPLETED"
  | "CANCELLED";

type ProjectDetail = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  status: ProjectStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
  output: {
    id: string;
    title: string;
    priority: {
      id: string;
      title: string;
    };
  };
  districts: {
    district: {
      id: string;
      name: string;
      province: {
        id: string;
        name: string;
      };
    };
  }[];
  activities: {
    id: string;
    title: string;
    description: string | null;
    status: string;
    startDate: string | null;
    dueDate: string | null;
    updatedAt: string;
    assignedTo: {
      id: string;
      fullName: string;
    } | null;
  }[];
  _count: {
    activities: number;
  };
};

type TeamAssignment = {
  id: string;
  role: "LEAD" | "EMPLOYEE";
  startAt: string;
  endAt: string | null;
  user: {
    id: string;
    fullName: string;
    email: string;
  };
};

type ProjectDetailResponse = {
  project: ProjectDetail;
  team: TeamAssignment[];
  permissions: {
    canView: boolean;
    canLead: boolean;
    canWork: boolean;
    canManage: boolean;
    isAdmin: boolean;
  };
};

const statuses: ProjectStatus[] = [
  "PLANNING",
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
];

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").toLowerCase();
}

function statusClass(value: string) {
  switch (value) {
    case "ACTIVE":
      return "planning-status-active";
    case "COMPLETED":
      return "planning-status-completed";
    case "ON_HOLD":
      return "planning-status-hold";
    case "CANCELLED":
      return "planning-status-cancelled";
    default:
      return "planning-status-planning";
  }
}

export function ProjectDetailWorkspace({
  projectId,
}: {
  projectId: string;
}) {
  const [data, setData] = useState<ProjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedStatus, setSelectedStatus] =
    useState<ProjectStatus>("PLANNING");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProject = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load Project.");
      }

      const payload = result as ProjectDetailResponse;

      setData(payload);
      setSelectedStatus(payload.project.status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Project.",
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  async function updateStatus() {
    if (!data || selectedStatus === data.project.status) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status: selectedStatus,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update Project.");
      }

      setNotice("Project status updated.");
      await loadProject();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update Project.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="dashboard-content planning-page">
        <div className="planning-state">
          <RefreshCw size={22} className="button-spinner" />
          <span>Loading Project...</span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="dashboard-content planning-page">
        <Link href="/projects" className="text-link">
          <ArrowLeft size={14} />
          Back to Projects
        </Link>

        <div className="planning-message planning-message-error" role="alert">
          {error || "This Project could not be loaded."}
        </div>

        <button
          type="button"
          className="button-secondary"
          onClick={() => void loadProject()}
        >
          <RefreshCw size={14} />
          Try again
        </button>
      </div>
    );
  }

  const { project, team, permissions } = data;

  const leads = team.filter((member) => member.role === "LEAD");
  const employees = team.filter(
    (member) => member.role === "EMPLOYEE",
  );

  const provinceNames = [
    ...new Set(
      project.districts.map(
        (item) => item.district.province.name,
      ),
    ),
  ];

  const activityCounts = project.activities.reduce<Record<string, number>>(
    (counts, activity) => {
      counts[activity.status] = (counts[activity.status] ?? 0) + 1;
      return counts;
    },
    {},
  );

  return (
    <div className="dashboard-content planning-page">
      <div className="project-detail-back">
        <Link href="/projects" className="text-link">
          <ArrowLeft size={14} />
          All Projects
        </Link>
      </div>

      <section className="page-heading project-detail-heading">
        <div>
          <div className="eyebrow">
            Workspace / Project Delivery / Overview
          </div>

          <div className="planning-record-meta">
            <span className={`planning-status ${statusClass(project.status)}`}>
              {statusLabel(project.status)}
            </span>

            <span>{project.code || "No project code"}</span>
          </div>

          <h1 className="page-title">{project.name}</h1>

          <p className="page-description">
            {project.description || "No project description has been added."}
          </p>
        </div>

        <div className="planning-heading-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadProject()}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>

          <Link
            href={`/activities?projectId=${encodeURIComponent(project.id)}`}
            className="button-primary"
          >
            View activities
            <ArrowRight size={14} />
          </Link>
        </div>
      </section>

      {error && (
        <div className="planning-message planning-message-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="planning-message planning-message-success" role="status">
          {notice}
        </div>
      )}

      <section className="project-detail-grid">
        <article className="content-card project-detail-card project-detail-main-card">
          <div className="project-detail-card-heading">
            <div className="project-detail-icon">
              <FolderKanban size={18} />
            </div>
            <div>
              <h2 className="card-title">Project overview</h2>
              <p className="card-subtitle">
                Strategic alignment and delivery period.
              </p>
            </div>
          </div>

          <div className="project-detail-line">
            <span>Contributing Output</span>
            <strong>{project.output.title}</strong>
          </div>

          <div className="project-detail-line">
            <span>Organization Priority</span>
            <strong>{project.output.priority.title}</strong>
          </div>

          <div className="project-detail-line">
            <span>Start date</span>
            <strong>{formatDate(project.startDate)}</strong>
          </div>

          <div className="project-detail-line">
            <span>End date</span>
            <strong>{formatDate(project.endDate)}</strong>
          </div>

          <div className="project-detail-line">
            <span>Last updated</span>
            <strong>{formatDate(project.updatedAt)}</strong>
          </div>
        </article>

        <article className="content-card project-detail-card">
          <div className="project-detail-card-heading">
            <div className="project-detail-icon">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <h2 className="card-title">Project status</h2>
              <p className="card-subtitle">
                {permissions.canManage
                  ? "Update the current delivery status."
                  : "Current project delivery status."}
              </p>
            </div>
          </div>

          <div className="project-detail-current-status">
            <span className={`planning-status ${statusClass(project.status)}`}>
              {statusLabel(project.status)}
            </span>
          </div>

          {permissions.canManage ? (
            <div className="project-detail-status-form">
              <label className="planning-field">
                <span>Change status</span>
                <select
                  value={selectedStatus}
                  onChange={(event) =>
                    setSelectedStatus(event.target.value as ProjectStatus)
                  }
                >
                  {statuses.map((status) => (
                    <option key={status} value={status}>
                      {statusLabel(status)}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="button-primary"
                onClick={() => void updateStatus()}
                disabled={
                  saving || selectedStatus === project.status
                }
              >
                {saving ? "Saving..." : "Save status"}
              </button>
            </div>
          ) : (
            <p className="project-detail-muted">
              Only an Admin or assigned Output Lead can change Project status.
            </p>
          )}
        </article>

        <article className="content-card project-detail-card">
          <div className="project-detail-card-heading">
            <div className="project-detail-icon">
              <MapPin size={18} />
            </div>
            <div>
              <h2 className="card-title">Geographic coverage</h2>
              <p className="card-subtitle">
                Project operating districts.
              </p>
            </div>
          </div>

          <div className="project-detail-coverage-summary">
            <strong>{project.districts.length}</strong>
            <span>
              {project.districts.length === 1 ? "District" : "Districts"}
            </span>
            <strong>{provinceNames.length}</strong>
            <span>
              {provinceNames.length === 1 ? "Province" : "Provinces"}
            </span>
          </div>

          {project.districts.length > 0 ? (
            <div className="project-detail-district-list">
              {project.districts.map(({ district }) => (
                <span key={district.id} className="project-detail-chip">
                  {district.name}
                  <small>{district.province.name}</small>
                </span>
              ))}
            </div>
          ) : (
            <p className="project-detail-muted">
              No district coverage has been recorded.
            </p>
          )}
        </article>

        <article className="content-card project-detail-card">
          <div className="project-detail-card-heading">
            <div className="project-detail-icon">
              <Users size={18} />
            </div>
            <div>
              <h2 className="card-title">Output team</h2>
              <p className="card-subtitle">
                Current assignments inherited from the parent Output.
              </p>
            </div>
          </div>

          <div className="project-detail-team-section">
            <h3>Leads ({leads.length})</h3>

            {leads.length > 0 ? (
              leads.map((member) => (
                <div className="project-detail-person" key={member.id}>
                  <strong>{member.user.fullName}</strong>
                  <span>{member.user.email}</span>
                </div>
              ))
            ) : (
              <p className="project-detail-muted">No active Leads assigned.</p>
            )}
          </div>

          <div className="project-detail-team-section">
            <h3>Employees ({employees.length})</h3>

            {employees.length > 0 ? (
              employees.map((member) => (
                <div className="project-detail-person" key={member.id}>
                  <strong>{member.user.fullName}</strong>
                  <span>{member.user.email}</span>
                </div>
              ))
            ) : (
              <p className="project-detail-muted">
                No active Employees assigned.
              </p>
            )}
          </div>

          {permissions.isAdmin && (
            <Link href="/strategy" className="text-link">
              Manage Output assignments
              <ArrowRight size={13} />
            </Link>
          )}
        </article>
      </section>

      <section className="content-card project-detail-activities">
        <div className="project-detail-section-heading">
          <div>
            <h2 className="card-title">Activities</h2>
            <p className="card-subtitle">
              Recent work recorded under this Project.
            </p>
          </div>

          <Link
            href={`/activities?projectId=${encodeURIComponent(project.id)}`}
            className="button-secondary"
          >
            All activities
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="project-detail-activity-summary">
          <div>
            <FolderKanban size={16} />
            <strong>{project._count.activities}</strong>
            <span>Total activities</span>
          </div>

          <div>
            <Clock3 size={16} />
            <strong>{activityCounts.IN_PROGRESS ?? 0}</strong>
            <span>In progress</span>
          </div>

          <div>
            <CheckCircle2 size={16} />
            <strong>{activityCounts.COMPLETED ?? 0}</strong>
            <span>Completed</span>
          </div>
        </div>

        {project.activities.length > 0 ? (
          <div className="project-detail-activity-list">
            {project.activities.map((activity) => (
              <article
                className="project-detail-activity"
                key={activity.id}
              >
                <div>
                  <strong>{activity.title}</strong>
                  {activity.description && (
                    <p>{activity.description}</p>
                  )}
                  <span>
                    {activity.assignedTo
                      ? `Assigned to ${activity.assignedTo.fullName}`
                      : "Unassigned"}
                  </span>
                </div>

                <div className="project-detail-activity-meta">
                  <span className="planning-status planning-status-planning">
                    {statusLabel(activity.status)}
                  </span>
                  <small>
                    Due {formatDate(activity.dueDate)}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="planning-empty project-detail-activity-empty">
            <div className="planning-empty-icon">
              <CalendarDays size={22} />
            </div>
            <h3>No activities yet</h3>
            <p>
              Activities created under this Project will appear here.
            </p>
            <Link
              href={`/activities?projectId=${encodeURIComponent(project.id)}`}
              className="button-primary"
            >
              Open activity workspace
              <ArrowRight size={14} />
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
