
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  LoaderCircle,
  RefreshCw,
  UserPlus,
  UserRound,
  XCircle,
} from "lucide-react";

type AssignmentRole = "LEAD" | "EMPLOYEE";

type AssignmentMember = {
  id: string;
  fullName: string;
  email: string;
};

type OutputAssignment = {
  id: string;
  userId: string;
  role: AssignmentRole;
  startAt: string;
  endAt: string | null;
  assignmentReason: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  isEffective: boolean;
  createdAt: string;
  user: AssignmentMember & {
    accountStatus?: string;
  };
  assignedBy: {
    id: string;
    fullName: string;
  } | null;
  revokedBy: {
    id: string;
    fullName: string;
  } | null;
};

type AssignmentResponse = {
  output: {
    id: string;
    title: string;
  };
  assignments: OutputAssignment[];
  members: AssignmentMember[];
};

type Props = {
  outputId: string;
};

function formatDate(value: string | null) {
  if (!value) return "No end date";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function dateInputToStart(value: string) {
  if (!value) return undefined;

  return new Date(`${value}T00:00:00`).toISOString();
}

// The database treats endAt as an exclusive boundary.
// Adding one day makes the selected end date inclusive in the UI.
function dateInputToEnd(value: string) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + 1);

  return date.toISOString();
}

export function OutputAssignmentManager({ outputId }: Props) {
  const [data, setData] = useState<AssignmentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [userId, setUserId] = useState("");
  const [role, setRole] = useState<AssignmentRole>("EMPLOYEE");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const [revocationReasons, setRevocationReasons] = useState<
    Record<string, string>
  >({});
  const [revokingId, setRevokingId] = useState("");

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/admin/outputs/${outputId}/assignments`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to load Output assignments.",
        );
      }

      setData(result as AssignmentResponse);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Output assignments.",
      );
    } finally {
      setLoading(false);
    }
  }, [outputId]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  async function createAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId) {
      setError("Select an organization member.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/outputs/${outputId}/assignments`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            userId,
            role,
            startAt: dateInputToStart(startDate),
            endAt: dateInputToEnd(endDate),
            reason: reason.trim() || null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to create assignment.",
        );
      }

      setUserId("");
      setRole("EMPLOYEE");
      setStartDate("");
      setEndDate("");
      setReason("");
      setNotice("Output assignment created.");

      await loadAssignments();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create assignment.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function revokeAssignment(
    event: FormEvent<HTMLFormElement>,
    assignmentId: string,
  ) {
    event.preventDefault();

    const revokeReason = revocationReasons[assignmentId]?.trim();

    if (!revokeReason || revokeReason.length < 3) {
      setError("Enter a revocation reason of at least 3 characters.");
      return;
    }

    setRevokingId(assignmentId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/outputs/${outputId}/assignments/${assignmentId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reason: revokeReason,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to revoke assignment.",
        );
      }

      setNotice("Assignment revoked. Its history has been preserved.");

      setRevocationReasons((current) => {
        const next = { ...current };
        delete next[assignmentId];
        return next;
      });

      await loadAssignments();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to revoke assignment.",
      );
    } finally {
      setRevokingId("");
    }
  }

  const activeAssignments =
    data?.assignments.filter((item) => !item.revokedAt) ?? [];

  const historicalAssignments =
    data?.assignments.filter((item) => item.revokedAt) ?? [];

  return (
    <section className="output-assignment-panel">
      <div className="output-assignment-heading">
        <div>
          <h5>Output team</h5>
          <p>
            Assign Leads and Employees responsible for this Output.
          </p>
        </div>

        <button
          type="button"
          className="button-secondary output-assignment-refresh"
          onClick={() => void loadAssignments()}
          disabled={loading}
          aria-label="Refresh assignments"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {error && (
        <div className="strategy-message strategy-message-error">
          {error}
        </div>
      )}

      {notice && (
        <div className="strategy-message strategy-message-success">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="output-assignment-loading">
          <LoaderCircle size={18} className="button-spinner" />
          Loading team assignments...
        </div>
      ) : data ? (
        <>
          <div className="output-assignment-section-title">
            <span>Current and scheduled assignments</span>
            <span>{activeAssignments.length}</span>
          </div>

          {activeAssignments.length === 0 ? (
            <div className="output-assignment-empty">
              No assignments have been made for this Output yet.
            </div>
          ) : (
            <div className="output-assignment-list">
              {activeAssignments.map((assignment) => (
                <article
                  className="output-assignment-card"
                  key={assignment.id}
                >
                  <div className="output-assignment-person">
                    <div className="output-assignment-avatar">
                      <UserRound size={16} />
                    </div>

                    <div className="output-assignment-person-copy">
                      <strong>{assignment.user.fullName}</strong>
                      <span>{assignment.user.email}</span>
                    </div>
                  </div>

                  <div className="output-assignment-details">
                    <span
                      className={`output-assignment-role output-assignment-role-${assignment.role.toLowerCase()}`}
                    >
                      {assignment.role === "LEAD" ? "Lead" : "Employee"}
                    </span>

                    <span
                      className={`output-assignment-state ${
                        assignment.isEffective
                          ? "is-effective"
                          : "is-scheduled"
                      }`}
                    >
                      {assignment.isEffective ? "Effective" : "Scheduled"}
                    </span>

                    <span>
                      {formatDate(assignment.startAt)} –{" "}
                      {formatDate(assignment.endAt)}
                    </span>
                  </div>

                  {assignment.assignmentReason && (
                    <p className="output-assignment-reason">
                      {assignment.assignmentReason}
                    </p>
                  )}

                  <div className="output-assignment-audit">
                    Assigned by{" "}
                    {assignment.assignedBy?.fullName ?? "Unknown"} ·{" "}
                    {formatDate(assignment.createdAt)}
                  </div>

                  <form
                    className="output-assignment-revoke"
                    onSubmit={(event) =>
                      void revokeAssignment(event, assignment.id)
                    }
                  >
                    <input
                      value={revocationReasons[assignment.id] ?? ""}
                      onChange={(event) =>
                        setRevocationReasons((current) => ({
                          ...current,
                          [assignment.id]: event.target.value,
                        }))
                      }
                      placeholder="Reason for revoking this assignment"
                      minLength={3}
                      maxLength={500}
                      required
                      aria-label={`Revocation reason for ${assignment.user.fullName}`}
                    />

                    <button
                      type="submit"
                      className="button-secondary output-assignment-revoke-button"
                      disabled={revokingId === assignment.id}
                    >
                      {revokingId === assignment.id ? (
                        <LoaderCircle
                          size={13}
                          className="button-spinner"
                        />
                      ) : (
                        <XCircle size={13} />
                      )}
                      Revoke
                    </button>
                  </form>
                </article>
              ))}
            </div>
          )}

          <div className="output-assignment-form-wrap">
            <div className="output-assignment-section-title">
              <span>Make an assignment</span>
              <UserPlus size={15} />
            </div>

            {data.members.length === 0 ? (
              <div className="output-assignment-empty">
                There are no active organization members available to assign.
              </div>
            ) : (
              <form
                className="output-assignment-form"
                onSubmit={createAssignment}
              >
                <label className="strategy-field">
                  <span>Organization member</span>
                  <select
                    value={userId}
                    onChange={(event) => setUserId(event.target.value)}
                    required
                  >
                    <option value="">Select a person</option>
                    {data.members.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.fullName} — {member.email}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="strategy-field">
                  <span>Output role</span>
                  <select
                    value={role}
                    onChange={(event) =>
                      setRole(event.target.value as AssignmentRole)
                    }
                  >
                    <option value="LEAD">Lead</option>
                    <option value="EMPLOYEE">Employee</option>
                  </select>
                </label>

                <div className="output-assignment-date-grid">
                  <label className="strategy-field">
                    <span>Start date</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(event) =>
                        setStartDate(event.target.value)
                      }
                    />
                  </label>

                  <label className="strategy-field">
                    <span>End date (optional)</span>
                    <input
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(event) =>
                        setEndDate(event.target.value)
                      }
                    />
                  </label>
                </div>

                <label className="strategy-field">
                  <span>Assignment reason (optional)</span>
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Describe the person's responsibility..."
                    rows={2}
                    maxLength={500}
                  />
                </label>

                <div className="output-assignment-form-footer">
                  <p>
                    A person can hold different roles across different
                    Outputs.
                  </p>

                  <button
                    type="submit"
                    className="button-primary"
                    disabled={saving || !userId}
                  >
                    {saving ? (
                      <LoaderCircle
                        size={14}
                        className="button-spinner"
                      />
                    ) : (
                      <UserPlus size={14} />
                    )}
                    Assign to Output
                  </button>
                </div>
              </form>
            )}
          </div>

          {historicalAssignments.length > 0 && (
            <div className="output-assignment-history">
              <div className="output-assignment-section-title">
                <span>Revoked assignment history</span>
                <span>{historicalAssignments.length}</span>
              </div>

              {historicalAssignments.map((assignment) => (
                <article
                  className="output-assignment-history-item"
                  key={assignment.id}
                >
                  <div>
                    <strong>{assignment.user.fullName}</strong>
                    <span>
                      {assignment.role === "LEAD" ? "Lead" : "Employee"}
                      {" · "}
                      Assigned {formatDate(assignment.startAt)}
                    </span>
                  </div>

                  <div className="output-assignment-history-meta">
                    <span>
                      Revoked {formatDate(assignment.revokedAt)}
                    </span>
                    <span>
                      By {assignment.revokedBy?.fullName ?? "Unknown"}
                    </span>
                    {assignment.revocationReason && (
                      <p>{assignment.revocationReason}</p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
