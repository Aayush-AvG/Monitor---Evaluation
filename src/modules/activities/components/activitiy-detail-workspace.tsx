
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  LoaderCircle,
  Save,
} from "lucide-react";
import { ActivityEvidencePanel } from "@/modules/activities/components/activity-evidence-panel";
type ActivityStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "BLOCKED"
  | "CANCELLED";

type ActivityData = {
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
  assignedTo: { id: string; fullName: string | null; email: string } | null;
  creator: { id: string; fullName: string | null } | null;
  project: {
    id: string;
    name: string;
    code: string | null;
    outputId: string;
    output: {
      id: string;
      name: string;
      priority: { id: string; name: string } | null;
    };
  };
};

type HistoryEntry = {
  id: string;
  action: string;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; fullName: string | null } | null;
};

type Permissions = {
  isAdmin: boolean;
  canLead: boolean;
  canWork: boolean;
  canEdit: boolean;
};

const statusLabels: Record<ActivityStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  BLOCKED: "Blocked",
  CANCELLED: "Cancelled",
};

function dateInputValue(value: string | null) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function displayDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function displayDateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function ActivityDetailWorkspace({
  activityId,
}: {
  activityId: string;
}) {
  const [activity, setActivity] = useState<ActivityData | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [status, setStatus] = useState<ActivityStatus>("NOT_STARTED");
  const [progressNote, setProgressNote] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/activities/${activityId}`, {
        cache: "no-store",
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to load this activity.");
      }

      const item = payload.activity as ActivityData;

      setActivity(item);
      setHistory(payload.history ?? []);
      setPermissions(payload.permissions);
      setTitle(item.title);
      setDescription(item.description ?? "");
      setAssignedToId(item.assignedToId ?? "");
      setStartDate(dateInputValue(item.startDate));
      setDueDate(dateInputValue(item.dueDate));
      setEstimatedMinutes(
        item.estimatedMinutes === null
          ? ""
          : String(item.estimatedMinutes),
      );
      setStatus(item.status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load this activity.",
      );
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  async function submitUpdate(
    body: Record<string, string | number | null>,
  ) {
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(`/api/activities/${activityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to save the update.");
      }

      if (body.progressNote !== undefined) {
        setProgressNote("");
        setSuccess("Progress update saved.");
      } else {
        setSuccess("Activity updated.");
      }

      await loadActivity();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save the update.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    void submitUpdate({
      title,
      description: description.trim() || null,
      assignedToId: assignedToId || null,
      startDate: startDate || null,
      dueDate: dueDate || null,
      estimatedMinutes:
        estimatedMinutes.trim() === ""
          ? null
          : Number(estimatedMinutes),
      status,
    });
  }

  function handleProgressSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const update: Record<string, string> = {};

    if (status !== activity?.status) {
      update.status = status;
    }

    if (progressNote.trim()) {
      update.progressNote = progressNote.trim();
    }

    if (Object.keys(update).length === 0) {
      setError("Choose a new status or enter a progress note.");
      return;
    }

    void submitUpdate(update);
  }

  if (loading) {
    return (
      <div className="activity-detail-loading">
        <LoaderCircle className="activity-detail-spinner" size={20} />
        Loading activity...
      </div>
    );
  }

  if (!activity) {
    return (
      <section className="activity-detail-page">
        <Link href="/activities" className="activity-detail-back">
          <ArrowLeft size={16} /> Back to activities
        </Link>
        <div className="activity-detail-message activity-detail-error">
          {error || "This activity could not be found."}
        </div>
      </section>
    );
  }

  const canEdit = Boolean(permissions?.canEdit);
  const canUpdateProgress = Boolean(
    permissions?.canWork || permissions?.canEdit,
  );

  return (
    <section className="activity-detail-page">
      <Link href="/activities" className="activity-detail-back">
        <ArrowLeft size={16} />
        Back to activities
      </Link>

      <header className="activity-detail-header">
        <div>
          <p className="activity-detail-eyebrow">
            {activity.project.name}
            {activity.project.code ? ` · ${activity.project.code}` : ""}
          </p>
          <h1>{activity.title}</h1>
          <p className="activity-detail-subtitle">
            {activity.project.output.name}
            {activity.project.output.priority
              ? ` · ${activity.project.output.priority.name}`
              : ""}
          </p>
        </div>

        <span
          className={`activity-detail-status activity-detail-status-${activity.status.toLowerCase()}`}
        >
          {statusLabels[activity.status]}
        </span>
      </header>

      {error && (
        <div className="activity-detail-message activity-detail-error">
          {error}
        </div>
      )}
      {success && (
        <div className="activity-detail-message activity-detail-success">
          {success}
        </div>
      )}

      <div className="activity-detail-grid">
        <div className="activity-detail-main">
          <section className="activity-detail-panel">
            <h2>Activity overview</h2>
            <p className="activity-detail-description">
              {activity.description || "No description has been added."}
            </p>

            <div className="activity-detail-facts">
              <div>
                <span>Assigned to</span>
                <strong>
                  {activity.assignedTo?.fullName ||
                    activity.assignedTo?.email ||
                    "Unassigned"}
                </strong>
              </div>
              <div>
                <span>Created by</span>
                <strong>
                  {activity.creator?.fullName || "Not available"}
                </strong>
              </div>
              <div>
                <span>
                  <CalendarDays size={14} /> Start date
                </span>
                <strong>{displayDate(activity.startDate)}</strong>
              </div>
              <div>
                <span>
                  <CalendarDays size={14} /> Due date
                </span>
                <strong>{displayDate(activity.dueDate)}</strong>
              </div>
              <div>
                <span>
                  <Clock3 size={14} /> Estimated effort
                </span>
                <strong>
                  {activity.estimatedMinutes === null
                    ? "Not set"
                    : `${activity.estimatedMinutes} minutes`}
                </strong>
              </div>
              <div>
                <span>Last updated</span>
                <strong>{displayDateTime(activity.updatedAt)}</strong>
              </div>
            </div>
          </section>

<ActivityEvidencePanel activityId={activityId} />
          {canEdit && (
            <section className="activity-detail-panel">
              <h2>Edit activity</h2>
              <form
                className="activity-detail-form"
                onSubmit={handleEditSubmit}
              >
                <label>
                  Activity title
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    maxLength={180}
                  />
                </label>

                <label>
                  Description
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={4}
                    maxLength={5000}
                  />
                </label>

                <label>
                  Assignee user ID
                  <input
                    value={assignedToId}
                    onChange={(event) => setAssignedToId(event.target.value)}
                    placeholder="Leave blank to unassign"
                  />
                  <small>
                    Enter the ID of an active Employee assigned to this
                    Output. The server validates the assignment.
                  </small>
                </label>

                <div className="activity-detail-form-row">
                  <label>
                    Start date
                    <input
                      type="date"
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                    />
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                    />
                  </label>
                </div>

                <div className="activity-detail-form-row">
                  <label>
                    Estimated minutes
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      value={estimatedMinutes}
                      onChange={(event) =>
                        setEstimatedMinutes(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    Status
                    <select
                      value={status}
                      onChange={(event) =>
                        setStatus(event.target.value as ActivityStatus)
                      }
                    >
                      {activityStatusesForManagers.map((value) => (
                        <option key={value} value={value}>
                          {statusLabels[value]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <button type="submit" disabled={saving}>
                  {saving ? (
                    <LoaderCircle size={16} className="activity-detail-spinner" />
                  ) : (
                    <Save size={16} />
                  )}
                  Save activity
                </button>
              </form>
            </section>
          )}

          {canUpdateProgress && (
            <section className="activity-detail-panel">
              <h2>Progress update</h2>
              <form
                className="activity-detail-form"
                onSubmit={handleProgressSubmit}
              >
                <label>
                  Current status
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as ActivityStatus)
                    }
                  >
                    {(canEdit
                      ? activityStatusesForManagers
                      : employeeStatuses
                    ).map((value) => (
                      <option key={value} value={value}>
                        {statusLabels[value]}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Progress note
                  <textarea
                    value={progressNote}
                    onChange={(event) => setProgressNote(event.target.value)}
                    rows={3}
                    maxLength={2000}
                    placeholder="Describe the progress or any blockers..."
                  />
                </label>

                <button type="submit" disabled={saving}>
                  {saving ? (
                    <LoaderCircle size={16} className="activity-detail-spinner" />
                  ) : (
                    <Save size={16} />
                  )}
                  Submit progress
                </button>
              </form>
            </section>
          )}
        </div>

        <aside className="activity-detail-panel activity-detail-history">
          <h2>Activity history</h2>
          {history.length === 0 ? (
            <p className="activity-detail-muted">
              No recorded updates yet.
            </p>
          ) : (
            <ol>
              {history.map((entry) => (
                <li key={entry.id}>
                  <strong>
                    {entry.actor?.fullName || "System"}
                  </strong>
                  <span>{entry.action.replaceAll("_", " ").toLowerCase()}</span>
                  <time>{displayDateTime(entry.createdAt)}</time>
                  {typeof entry.afterData?.progressNote === "string" && (
                    <p>{entry.afterData.progressNote}</p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </section>
  );
}

const activityStatusesForManagers: ActivityStatus[] = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "BLOCKED",
  "CANCELLED",
];

const employeeStatuses: ActivityStatus[] = [
  "IN_PROGRESS",
  "COMPLETED",
  "BLOCKED",
];
