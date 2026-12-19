
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Save,
  Send,
  Clock3,
  ClipboardList,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";

import "./work-logs-workspace.css";

type ProjectOption = {
  id: string;
  name: string;
  activities: {
    id: string;
    title: string;
    status: string;
  }[];
};

type Allocation = {
  id?: string;
  projectId: string;
  activityId: string;
  minutes: number;
  description: string;
};

type Entry = {
  id: string;
  projectId: string;
  activityId: string | null;
  minutes: number;
  description: string | null;
  status: string;
  project: { id: string; name: string };
  activity: { id: string; title: string } | null;
  editor: { id: string; fullName: string } | null;
  reviewer: { id: string; fullName: string } | null;
  reviewNote: string | null;
};

type WorkLog = {
  id: string;
  date: string;
  status: string;
  version: number;
  user: { id: string; fullName: string };
  entries: Entry[];
};

type ApiResponse = {
  logs: WorkLog[];
  projects: ProjectOption[];
  canViewTeam: boolean;
  isAdmin: boolean;
};

function todayKey() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function dateKey(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

function minutesLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (hours && remainder) return `${hours}h ${remainder}m`;
  if (hours) return `${hours}h`;
  return `${remainder}m`;
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").toLowerCase();
}

export function WorkLogsWorkspace() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [view, setView] = useState<"personal" | "team">("personal");
  const [date, setDate] = useState(todayKey());
  const [selectedLog, setSelectedLog] = useState<WorkLog | null>(null);
  const [allocations, setAllocations] = useState<Allocation[]>([
    {
      projectId: "",
      activityId: "",
      minutes: 60,
      description: "",
    },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`/api/work-logs?view=${view}`, {
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load work logs.");
      }

      setData(result as ApiResponse);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load work logs.",
      );
    } finally {
      setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalMinutes = allocations.reduce(
    (sum, item) => sum + Number(item.minutes || 0),
    0,
  );

  function addAllocation() {
    setAllocations((current) => [
      ...current,
      {
        projectId: data?.projects[0]?.id ?? "",
        activityId: "",
        minutes: 60,
        description: "",
      },
    ]);
  }

  function updateAllocation(
    index: number,
    changes: Partial<Allocation>,
  ) {
    setAllocations((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...changes } : item,
      ),
    );
  }

  function removeAllocation(index: number) {
    setAllocations((current) =>
      current.filter((_, itemIndex) => itemIndex !== index),
    );
  }

  function startNewLog() {
    setSelectedLog(null);
    setDate(todayKey());
    setAllocations([
      {
        projectId: data?.projects[0]?.id ?? "",
        activityId: "",
        minutes: 60,
        description: "",
      },
    ]);
    setMessage("");
    setError("");
  }

  function editLog(log: WorkLog) {
    setSelectedLog(log);
    setDate(dateKey(log.date));
    setAllocations(
      log.entries.map((entry) => ({
        id: entry.id,
        projectId: entry.projectId,
        activityId: entry.activityId ?? "",
        minutes: entry.minutes,
        description: entry.description ?? "",
      })),
    );
    setMessage("");
    setError("");
    setView("personal");
  }

  async function saveLog(submit: boolean) {
    if (!allocations.length) {
      setError("Add at least one work allocation.");
      return;
    }

    if (allocations.some((item) => !item.projectId || item.minutes < 1)) {
      setError("Every allocation needs a Project and valid minutes.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/work-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          expectedVersion: selectedLog?.version,
          submit,
          allocations: allocations.map((item) => ({
            ...item,
            activityId: item.activityId || null,
            description: item.description || null,
            minutes: Number(item.minutes),
          })),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save work log.");
      }

    setMessage(
  submit
    ? "Daily work log submitted for review."
    : "Daily work log saved as draft.",
);
setSelectedLog(null);
setDate(todayKey());
setAllocations([
  {
    projectId: data?.projects[0]?.id ?? "",
    activityId: "",
    minutes: 60,
    description: "",
  },
]);
await load();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Unable to save work log.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function reviewEntry(
    logId: string,
    entryId: string,
    status: "APPROVED" | "REVISION_REQUESTED" | "REJECTED",
  ) {
    const reviewNote =
      status === "APPROVED"
        ? null
        : window.prompt("Add a review note (optional):");

    try {
      const response = await fetch(`/api/work-logs/${logId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId,
          status,
          reviewNote,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to review allocation.");
      }

      setMessage(`Allocation ${statusLabel(status)}.`);
      await load();
    } catch (reviewError) {
      setError(
        reviewError instanceof Error
          ? reviewError.message
          : "Unable to review allocation.",
      );
    }
  }

  const canEdit =
    !selectedLog ||
    selectedLog.status === "DRAFT" ||
    selectedLog.status === "REVISION_REQUESTED";

  return (
    <div className="worklogs-page">
      <header className="worklogs-heading">
        <div>
          <div className="worklogs-eyebrow">OPERATIONS / TIME ALLOCATION</div>
          <h1>Daily Work Logs</h1>
          <p>
            Record how your working time was allocated across Projects and
            Activities.
          </p>
        </div>

        <div className="worklogs-heading-actions">
          {data?.canViewTeam && (
            <div className="worklogs-view-switch">
              <button
                type="button"
                className={view === "personal" ? "active" : ""}
                onClick={() => setView("personal")}
              >
                My logs
              </button>
              <button
                type="button"
                className={view === "team" ? "active" : ""}
                onClick={() => setView("team")}
              >
                Team review
              </button>
            </div>
          )}

          {view === "personal" && (
            <button
              className="worklogs-primary-button"
              type="button"
              onClick={startNewLog}
            >
              <Plus size={16} />
              New daily log
            </button>
          )}
        </div>
      </header>

      {error && <div className="worklogs-message error">{error}</div>}
      {message && <div className="worklogs-message success">{message}</div>}

      {view === "personal" && (
        <section className="worklogs-editor">
          <div className="worklogs-section-heading">
            <div>
              <h2>{selectedLog ? "Edit daily log" : "Record your work"}</h2>
              <p>
                One log per day, with as many Project allocations as needed.
              </p>
            </div>
            {selectedLog && (
              <span className={`worklogs-status status-${selectedLog.status.toLowerCase()}`}>
                {statusLabel(selectedLog.status)}
              </span>
            )}
          </div>

          <div className="worklogs-date-row">
            <label className="worklogs-field">
              Work date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={Boolean(selectedLog && !canEdit)}
              />
            </label>

            <div className="worklogs-total">
              <Clock3 size={18} />
              <div>
                <strong>{minutesLabel(totalMinutes)}</strong>
                <span>Total allocated</span>
              </div>
            </div>
          </div>

          {allocations.map((allocation, index) => {
            const project = data?.projects.find(
              (item) => item.id === allocation.projectId,
            );

            return (
              <div className="worklogs-allocation" key={allocation.id ?? index}>
                <div className="worklogs-allocation-heading">
                  <strong>Allocation {index + 1}</strong>
                  <button
                    type="button"
                    className="worklogs-remove"
                    onClick={() => removeAllocation(index)}
                    disabled={!canEdit || allocations.length === 1}
                  >
                    Remove
                  </button>
                </div>

                <div className="worklogs-allocation-grid">
                  <label className="worklogs-field">
                    Project
                    <select
                      value={allocation.projectId}
                      disabled={!canEdit}
                      onChange={(event) =>
                        updateAllocation(index, {
                          projectId: event.target.value,
                          activityId: "",
                        })
                      }
                    >
                      <option value="">Select Project</option>
                      {data?.projects.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="worklogs-field">
                    Activity (optional)
                    <select
                      value={allocation.activityId}
                      disabled={!canEdit || !project}
                      onChange={(event) =>
                        updateAllocation(index, {
                          activityId: event.target.value,
                        })
                      }
                    >
                      <option value="">Project-level work</option>
                      {project?.activities.map((activity) => (
                        <option key={activity.id} value={activity.id}>
                          {activity.title}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="worklogs-field">
                    Time (minutes)
                    <input
                      type="number"
                      min="1"
                      max="1440"
                      value={allocation.minutes}
                      disabled={!canEdit}
                      onChange={(event) =>
                        updateAllocation(index, {
                          minutes: Number(event.target.value),
                        })
                      }
                    />
                  </label>

                  <label className="worklogs-field worklogs-field-wide">
                    Work performed
                    <textarea
                      value={allocation.description}
                      disabled={!canEdit}
                      placeholder="Briefly describe the work completed..."
                      onChange={(event) =>
                        updateAllocation(index, {
                          description: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            );
          })}

          {canEdit && (
            <>
              <button
                type="button"
                className="worklogs-add-button"
                onClick={addAllocation}
              >
                <Plus size={15} />
                Add another Project allocation
              </button>

              <div className="worklogs-form-footer">
                <span>
                  {totalMinutes > 1440
                    ? "Total exceeds 24 hours."
                    : `${minutesLabel(1440 - totalMinutes)} remaining in the day`}
                </span>
                <div>
                  <button
                    type="button"
                    className="worklogs-secondary-button"
                    onClick={() => saveLog(false)}
                    disabled={saving || totalMinutes > 1440}
                  >
                    <Save size={15} />
                    Save draft
                  </button>
                  <button
                    type="button"
                    className="worklogs-primary-button"
                    onClick={() => saveLog(true)}
                    disabled={saving || totalMinutes > 1440}
                  >
                    <Send size={15} />
                    Submit log
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      <section className="worklogs-list-section">
        <div className="worklogs-section-heading">
          <div>
            <h2>{view === "team" ? "Project work log review" : "Your recent logs"}</h2>
            <p>
              {view === "team"
                ? "Submitted allocations from Projects you lead."
                : "Open a draft or revision-requested log to continue editing."}
            </p>
          </div>
          <span className="worklogs-count">
            {data?.logs.length ?? 0} records
          </span>
        </div>

        {loading ? (
          <div className="worklogs-empty">Loading work logs...</div>
        ) : !data?.logs.length ? (
          <div className="worklogs-empty">
            <ClipboardList size={24} />
            <strong>No work logs found</strong>
            <span>Your daily allocations will appear here.</span>
          </div>
        ) : (
          <div className="worklogs-log-list">
            {data.logs.map((log) => (
              <article className="worklogs-log-card" key={log.id}>
                <div className="worklogs-log-header">
                  <div>
                    <strong>{new Date(log.date).toLocaleDateString("en", {
                      weekday: "short",
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}</strong>
                    {view === "team" && (
                      <span className="worklogs-owner">{log.user.fullName}</span>
                    )}
                  </div>
                  <span className={`worklogs-status status-${log.status.toLowerCase()}`}>
                    {statusLabel(log.status)}
                  </span>
                </div>

                <div className="worklogs-log-entries">
                  {log.entries.map((entry) => (
                    <div className="worklogs-log-entry" key={entry.id}>
                      <div>
                        <strong>{entry.project.name}</strong>
                        <span>
                          {entry.activity?.title ?? "Project-level work"}
                        </span>
                        {entry.description && <p>{entry.description}</p>}
                        {entry.editor && (
                          <small>Last edited by {entry.editor.fullName}</small>
                        )}
                        {entry.reviewNote && (
                          <small>Review note: {entry.reviewNote}</small>
                        )}
                      </div>
                      <div className="worklogs-entry-side">
                        <strong>{minutesLabel(entry.minutes)}</strong>
                        <span className={`worklogs-status status-${entry.status.toLowerCase()}`}>
                          {statusLabel(entry.status)}
                        </span>
                        {view === "team" && entry.status === "SUBMITTED" && (
                          <div className="worklogs-review-actions">
                            <button
                              type="button"
                              title="Approve"
                              onClick={() =>
                                reviewEntry(log.id, entry.id, "APPROVED")
                              }
                            >
                              <CheckCircle2 size={15} />
                            </button>
                            <button
                              type="button"
                              title="Request revision"
                              onClick={() =>
                                reviewEntry(log.id, entry.id, "REVISION_REQUESTED")
                              }
                            >
                              <RotateCcw size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {view === "personal" &&
                  ["DRAFT", "REVISION_REQUESTED"].includes(log.status) && (
                    <button
                      type="button"
                      className="worklogs-edit-button"
                      onClick={() => editLog(log)}
                    >
                      Edit this daily log
                    </button>
                  )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
