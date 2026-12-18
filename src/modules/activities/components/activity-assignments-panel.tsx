"use client";

import { useCallback, useEffect, useState } from "react";
import { Users, Save, RefreshCw, Star } from "lucide-react";

type Person = {
  id: string;
  fullName: string;
  email: string;
};

type Assignment = {
  id: string;
  userId: string;
  isPrimary: boolean;
  user: Person;
};

type Props = {
  activityId: string;
  initialVersion: number;
  canManage: boolean;
  onVersionChange: (version: number) => void;
};

export function ActivityAssignmentsPanel({
  activityId,
  initialVersion,
  canManage,
  onVersionChange,
}: Props) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [availableMembers, setAvailableMembers] = useState<Person[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [primaryId, setPrimaryId] = useState("");
  const [version, setVersion] = useState(initialVersion);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const endpoint = `/api/activities/${encodeURIComponent(activityId)}/assignments`;

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load Activity assignments.");
      }

      const rows: Assignment[] = result.assignments ?? [];

      setAssignments(rows);
      setAvailableMembers(result.availableMembers ?? []);
      setSelectedIds(rows.map((row) => row.userId));
      setPrimaryId(result.primaryAssigneeId ?? "");
      setVersion(result.version);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load Activity assignments.",
      );
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  function toggleMember(userId: string) {
    setSelectedIds((current) => {
      if (current.includes(userId)) {
        const next = current.filter((id) => id !== userId);
        if (primaryId === userId) setPrimaryId("");
        return next;
      }

      return [...current, userId];
    });
  }

  async function saveAssignments() {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assigneeIds: selectedIds,
          primaryAssigneeId: primaryId || null,
          expectedVersion: version,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        if (result.code === "VERSION_CONFLICT") {
          await loadAssignments();
        }

        throw new Error(result.error || "Unable to save assignments.");
      }

      setAssignments(result.assignments);
      setVersion(result.version);
      onVersionChange(result.version);
      setNotice("Activity assignments saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save assignments.",
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedMembers = assignments.length
    ? assignments
    : availableMembers
        .filter((person) => selectedIds.includes(person.id))
        .map((user) => ({
          id: user.id,
          userId: user.id,
          isPrimary: user.id === primaryId,
          user,
        }));

  return (
    <section className="content-card activity-assignments-card">
      <div className="project-detail-card-heading">
        <div className="project-detail-icon">
          <Users size={18} />
        </div>
        <div>
          <h2 className="card-title">Assigned team</h2>
          <p className="card-subtitle">
            {selectedIds.length} assigned staff member
            {selectedIds.length === 1 ? "" : "s"}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadAssignments()}
            disabled={loading || saving}
            aria-label="Refresh assignments"
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>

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

      {loading ? (
        <p className="project-detail-muted">Loading assigned team...</p>
      ) : (
        <>
          {canManage && (
            <div className="activity-assignment-picker">
              <h3>Project members</h3>

              {availableMembers.length === 0 ? (
                <p className="project-detail-muted">
                  No active Project members are available.
                </p>
              ) : (
                availableMembers.map((person) => (
                  <label
                    className="activity-assignment-option"
                    key={person.id}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(person.id)}
                      disabled={saving}
                      onChange={() => toggleMember(person.id)}
                    />
                    <span>
                      <strong>{person.fullName}</strong>
                      <small>{person.email}</small>
                    </span>
                  </label>
                ))
              )}

              <label className="planning-field activity-primary-select">
                <span>Primary accountable assignee</span>
                <select
                  value={primaryId}
                  disabled={saving || selectedIds.length === 0}
                  onChange={(event) => setPrimaryId(event.target.value)}
                >
                  <option value="">Select primary assignee</option>
                  {availableMembers
                    .filter((person) => selectedIds.includes(person.id))
                    .map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.fullName}
                      </option>
                    ))}
                </select>
              </label>

              <button
                type="button"
                className="button-primary"
                onClick={() => void saveAssignments()}
                disabled={
                  saving ||
                  (selectedIds.length > 0 && !primaryId)
                }
              >
                <Save size={14} />
                {saving ? "Saving..." : "Save assigned team"}
              </button>
            </div>
          )}

          <div className="activity-assignment-current">
            <h3>Current assignment</h3>

            {selectedMembers.length === 0 ? (
              <p className="project-detail-muted">No one is assigned yet.</p>
            ) : (
              selectedMembers.map((assignment) => (
                <div
                  className="activity-assignment-person"
                  key={assignment.userId}
                >
                  <div>
                    <strong>{assignment.user.fullName}</strong>
                    <small>{assignment.user.email}</small>
                  </div>

                  {assignment.userId === primaryId && (
                    <span className="activity-primary-badge">
                      <Star size={12} />
                      Primary
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}