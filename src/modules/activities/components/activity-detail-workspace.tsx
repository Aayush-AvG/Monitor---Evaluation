
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Save,
  UserRound,
} from "lucide-react";
import { ActivityAssignmentsPanel } from "@/modules/activities/components/activity-assignments-panel";
import { ActivitySessionsPanel } from "@/modules/activities/components/activity-sessions-panel";
import "@/modules/planning/components/planning-workspace.css";

type ActivityStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "BLOCKED"
  | "CANCELLED";

type Activity = {
  id: string;
  title: string;
  description: string | null;
  status: ActivityStatus;
  assignedToId: string | null;
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  estimatedMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  project: {
    id: string;
    name: string;
    code: string | null;
    outputId: string;
    output: {
      id: string;
      title: string;
      priority: {
        id: string;
        title: string;
      };
    };
  };
  assignedTo: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  creator: {
    id: string;
    fullName: string;
  } | null;
};

type HistoryEntry = {
  id: string;
  action: string;
  createdAt: string;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  actor: {
    id: string;
    fullName: string;
  } | null;
};

type ActivityResponse = {
  activity: Activity;
  history: HistoryEntry[];
  permissions: {
    isAdmin: boolean;
    canLead: boolean;
    canWork: boolean;
    canEdit: boolean;
  };
};

type ActivityDraft = {
  title: string;
  description: string;
  status: ActivityStatus;
  startDate: string;
  dueDate: string;
  estimatedMinutes: string;
  progressNote: string;
};

const statuses: ActivityStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "BLOCKED",
  "CANCELLED",
];

function dateInput(value: string | null) {
  return value ? value.slice(0, 10) : "";
}

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").toLowerCase();
}

function statusClass(value: string) {
  switch (value) {
    case "IN_PROGRESS":
      return "planning-status-active";
    case "COMPLETED":
      return "planning-status-completed";
    case "BLOCKED":
      return "planning-status-hold";
    case "CANCELLED":
      return "planning-status-cancelled";
    default:
      return "planning-status-planning";
  }
}

function historyDescription(entry: HistoryEntry) {
  const note = entry.afterData?.progressNote;

  if (typeof note === "string" && note.trim()) {
    return note;
  }

  return entry.action.replaceAll("_", " ").toLowerCase();
}

export function ActivityDetailWorkspace({
  activityId,
}: {
  activityId: string;
}) {
  const [data, setData] = useState<ActivityResponse | null>(null);
  const [draft, setDraft] = useState<ActivityDraft | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/activities/${encodeURIComponent(activityId)}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load Activity.");
      }

      const payload = result as ActivityResponse;

      setData(payload);

      setDraft({
        title: payload.activity.title,
        description: payload.activity.description ?? "",
        status: payload.activity.status,
        startDate: dateInput(payload.activity.startDate),
        dueDate: dateInput(payload.activity.dueDate),
        estimatedMinutes:
          payload.activity.estimatedMinutes?.toString() ?? "",
        progressNote: "",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Activity.",
      );
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  function updateDraft<K extends keyof ActivityDraft>(
    field: K,
    value: ActivityDraft[K],
  ) {
    setDraft((current) =>
      current ? { ...current, [field]: value } : current,
    );
  }

  async function saveChanges(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !draft) return;

    const { permissions } = data;

    if (
      draft.startDate &&
      draft.dueDate &&
      new Date(draft.dueDate) < new Date(draft.startDate)
    ) {
      setError("The due date cannot be earlier than the start date.");
      return;
    }

    const payload: Record<string, unknown> = {
      status: draft.status,
      expectedVersion: data.activity.version,
    };

    if (permissions.canEdit) {
      payload.title = draft.title;
      payload.description = draft.description || null;
      payload.startDate = draft.startDate || null;
      payload.dueDate = draft.dueDate || null;
      payload.estimatedMinutes =
        draft.estimatedMinutes.trim() === ""
          ? null
          : Number(draft.estimatedMinutes);
    }

    if (draft.progressNote.trim()) {
      payload.progressNote = draft.progressNote.trim();
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/activities/${encodeURIComponent(activityId)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update Activity.");
      }

      setNotice("Activity updated successfully.");
      await loadActivity();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update Activity.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="dashboard-content planning-page">
        <div className="planning-state">
          <LoaderCircle size={22} className="button-spinner" />
          <span>Loading Activity...</span>
        </div>
      </div>
    );
  }

  if (!data || !draft) {
    return (
      <div className="dashboard-content planning-page">
        <Link href="/activities" className="text-link">
          <ArrowLeft size={14} />
          Back to Activities
        </Link>

        <div className="planning-message planning-message-error" role="alert">
          {error || "This Activity could not be loaded."}
        </div>

        <button
          type="button"
          className="button-secondary"
          onClick={() => void loadActivity()}
        >
          <RefreshCw size={14} />
          Try again
        </button>
      </div>
    );
  }

  const { activity, history, permissions } = data;

  return (
    <div className="dashboard-content planning-page">
      <div className="project-detail-back">
        <Link href="/activities" className="text-link">
          <ArrowLeft size={14} />
          All Activities
        </Link>
      </div>

      <section className="page-heading">
        <div>
          <div className="eyebrow">
            Workspace / Activities / Details
          </div>

          <div className="planning-record-meta">
            <span className={`planning-status ${statusClass(activity.status)}`}>
              {statusLabel(activity.status)}
            </span>

            <span>{activity.project.code || "Project activity"}</span>
          </div>

          <h1>{activity.title}</h1>

          <p className="card-subtitle">
            {activity.project.name}
          </p>
        </div>

        <button
          type="button"
          className="button-secondary"
          onClick={() => void loadActivity()}
          disabled={loading}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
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

      <div className="project-detail-grid">
        <main className="project-detail-main">
          <section className="content-card">
            <div className="planning-form-heading">
              <div>
                <h2 className="card-title">Activity information</h2>
                <p className="card-subtitle">
                  Details, delivery status and progress.
                </p>
              </div>
            </div>

            <form className="planning-form" onSubmit={saveChanges}>
              {permissions.canEdit ? (
                <>
                  <label className="planning-field">
                    <span>Activity title</span>
                    <input
                      value={draft.title}
                      onChange={(event) =>
                        updateDraft("title", event.target.value)
                      }
                      minLength={1}
                      maxLength={180}
                      required
                    />
                  </label>

                  <label className="planning-field">
                    <span>Description</span>
                    <textarea
                      value={draft.description}
                      onChange={(event) =>
                        updateDraft("description", event.target.value)
                      }
                      rows={4}
                      maxLength={5000}
                    />
                  </label>
                </>
              ) : (
                <div>
                  <h3 className="card-title">{activity.title}</h3>
                  <p className="card-subtitle">
                    {activity.description || "No description provided."}
                  </p>
                </div>
              )}

              <div className="planning-form-grid">
                <label className="planning-field">
                  <span>Delivery status</span>
                  <select
                    value={draft.status}
                    onChange={(event) =>
                      updateDraft(
                        "status",
                        event.target.value as ActivityStatus,
                      )
                    }
                    disabled={!permissions.canEdit && !permissions.canWork}
                  >
                    {statuses
                      .filter(
                        (status) =>
                          permissions.canEdit ||
                          ["IN_PROGRESS", "COMPLETED", "BLOCKED"].includes(status),
                      )
                      .map((status) => (
                        <option key={status} value={status}>
                          {statusLabel(status)}
                        </option>
                      ))}
                  </select>
                </label>

                {permissions.canEdit && (
                  <>
                    <label className="planning-field">
                      <span>Start date</span>
                      <input
                        type="date"
                        value={draft.startDate}
                        onChange={(event) =>
                          updateDraft("startDate", event.target.value)
                        }
                      />
                    </label>

                    <label className="planning-field">
                      <span>Due date</span>
                      <input
                        type="date"
                        value={draft.dueDate}
                        onChange={(event) =>
                          updateDraft("dueDate", event.target.value)
                        }
                      />
                    </label>

                    <label className="planning-field">
                      <span>Estimated duration (minutes)</span>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={draft.estimatedMinutes}
                        onChange={(event) =>
                          updateDraft("estimatedMinutes", event.target.value)
                        }
                      />
                    </label>
                  </>
                )}
              </div>

              {permissions.canWork && (
                <label className="planning-field">
                  <span>Progress update / Note</span>
                  <textarea
                    value={draft.progressNote}
                    onChange={(event) =>
                      updateDraft("progressNote", event.target.value)
                    }
                    placeholder="Describe the progress, blockers or work completed..."
                    rows={3}
                    maxLength={2000}
                  />
                </label>
              )}

              {(permissions.canEdit || permissions.canWork) && (
                <div className="planning-form-actions">
                  <button
                    type="submit"
                    className="button-primary"
                    disabled={saving}
                  >
                    {saving ? (
                      <LoaderCircle size={15} className="button-spinner" />
                    ) : (
                      <Save size={15} />
                    )}
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              )}

              {!permissions.canEdit && !permissions.canWork && (
                <div className="planning-message planning-message-info">
                  You have view-only access to this Activity.
                </div>
              )}
            </form>
          </section>

<ActivitySessionsPanel
  activityId={activity.id}
  canManage={permissions.canEdit || permissions.canWork}
/>

          <section className="content-card">
            <div className="planning-form-heading">
              <div>
                <h2 className="card-title">Activity history</h2>
                <p className="card-subtitle">
                  Recorded updates and accountability trail.
                </p>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="planning-state">
                No recorded updates yet.
              </div>
            ) : (
              <div className="project-activity-list">
                {history.map((entry) => (
                  <article key={entry.id} className="project-activity-item">
                    <div className="project-activity-icon">
                      <CheckCircle2 size={16} />
                    </div>

                    <div className="project-activity-content">
                      <strong>
                        {entry.actor?.fullName || "System"}
                      </strong>

                      <p>{historyDescription(entry)}</p>

                      <span className="card-subtitle">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </main>

        <aside className="project-detail-sidebar">

       <ActivityAssignmentsPanel
  activityId={activity.id}
  initialVersion={activity.version}
  canManage={permissions.canEdit}
  onVersionChange={(version) =>
    setData((current) =>
      current
        ? {
            ...current,
            activity: { ...current.activity, version },
          }
        : current,
    )
  }
/>
          <section className="content-card">
            <h2 className="card-title">Accountability</h2>

            <div className="project-detail-stat">
              <UserRound size={17} />
              <div>
                <span>Assigned to</span>
                <strong>
                  {activity.assignedTo?.fullName || "Unassigned"}
                </strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <UserRound size={17} />
              <div>
                <span>Created by</span>
                <strong>
                  {activity.creator?.fullName || "Not available"}
                </strong>
              </div>
            </div>
          </section>

          <section className="content-card">
            <h2 className="card-title">Schedule</h2>

            <div className="project-detail-stat">
              <CalendarDays size={17} />
              <div>
                <span>Start date</span>
                <strong>{formatDate(activity.startDate)}</strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <CalendarDays size={17} />
              <div>
                <span>Due date</span>
                <strong>{formatDate(activity.dueDate)}</strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <Clock3 size={17} />
              <div>
                <span>Estimated duration</span>
                <strong>
                  {activity.estimatedMinutes !== null
                    ? `${activity.estimatedMinutes} minutes`
                    : "Not set"}
                </strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <CheckCircle2 size={17} />
              <div>
                <span>Completed on</span>
                <strong>{formatDate(activity.completedAt)}</strong>
              </div>
            </div>
          </section>

          <section className="content-card">
            <h2 className="card-title">Strategy alignment</h2>

            <div className="project-detail-stat">
              <div>
                <span>Project</span>
                <strong>{activity.project.name}</strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <div>
                <span>Output</span>
                <strong>{activity.project.output.title}</strong>
              </div>
            </div>

            <div className="project-detail-stat">
              <div>
                <span>Organization priority</span>
                <strong>
                  {activity.project.output.priority.title}
                </strong>
              </div>
            </div>

            <Link
              href={`/projects/${encodeURIComponent(activity.project.id)}`}
              className="text-link"
            >
              View Project
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
