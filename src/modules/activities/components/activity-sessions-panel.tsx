"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  LoaderCircle,
  Plus,
  Save,
  Users,
} from "lucide-react";

type Session = {
  id: string;
  title: string;
  sessionDate: string;
  startsAt: string | null;
  endsAt: string | null;
  venue: string | null;
  facilitator: string | null;
  notes: string | null;
  status: "PLANNED" | "COMPLETED" | "CANCELLED";
  version: number;
  _count?: { attendanceRecords: number };
};

type AttendanceRecord = {
  id?: string;
  participantId?: string | null;
  participant?: {
    id: string;
    fullName: string;
  } | null;
  fullName: string;
  category: string;
  affiliation: string;
  originLocality: string;
  status: "PRESENT" | "PARTIALLY_ATTENDED" | "ABSENT" | "EXCUSED";
  quantity: number;
};

const categories = [
  "COMMUNITY_MEMBER",
  "GOVERNMENT_REPRESENTATIVE",
  "ELECTED_REPRESENTATIVE",
  "NGO_CSO_REPRESENTATIVE",
  "STUDENT",
  "PROJECT_STAFF",
  "VOLUNTEER",
  "COMMUNITY_LEADER",
  "SERVICE_PROVIDER",
  "OTHER",
];

const attendanceStatuses = [
  "PRESENT",
  "PARTIALLY_ATTENDED",
  "ABSENT",
  "EXCUSED",
] as const;

function dateValue(value: string) {
  return value ? value.slice(0, 10) : "";
}

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase();
}

export function ActivitySessionsPanel({
  activityId,
  canManage,
}: {
  activityId: string;
  canManage: boolean;
}) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  const [title, setTitle] = useState("");
  const [sessionDate, setSessionDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [venue, setVenue] = useState("");
  const [facilitator, setFacilitator] = useState("");
  const [notes, setNotes] = useState("");

  const [participantName, setParticipantName] = useState("");
  const [category, setCategory] = useState("COMMUNITY_MEMBER");
  const [affiliation, setAffiliation] = useState("");
  const [origin, setOrigin] = useState("");
  const [attendanceStatus, setAttendanceStatus] =
    useState<AttendanceRecord["status"]>("PRESENT");
  const [quantity, setQuantity] = useState("1");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sessionsUrl =
    `/api/activities/${encodeURIComponent(activityId)}/sessions`;

  const loadSessions = useCallback(async () => {
    const response = await fetch(sessionsUrl, {
      cache: "no-store",
    });
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to load sessions.");
    }

    setSessions(result.sessions);
  }, [sessionsUrl]);

  useEffect(() => {
    void loadSessions().catch((err) => {
      setError(err instanceof Error ? err.message : "Unable to load sessions.");
    });
  }, [loadSessions]);

  async function selectSession(session: Session) {
    setSelected(session);
    setTitle(session.title);
    setSessionDate(dateValue(session.sessionDate));
    setStartTime(session.startsAt?.slice(11, 16) ?? "");
    setEndTime(session.endsAt?.slice(11, 16) ?? "");
    setVenue(session.venue ?? "");
    setFacilitator(session.facilitator ?? "");
    setNotes(session.notes ?? "");
    setError("");
    setAttendance([]);

    setLoading(true);

    try {
      const response = await fetch(
        `${sessionsUrl}/${encodeURIComponent(session.id)}/attendance`,
        { cache: "no-store" },
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load attendance.");
      }

      setAttendance(
        result.records.map((record: {
          id: string;
          participantId: string | null;
          participant: { id: string; fullName: string } | null;
          category: string | null;
          affiliation: string | null;
          originLocality: string | null;
          status: AttendanceRecord["status"];
          quantity: number;
        }) => ({
          id: record.id,
          participantId: record.participantId,
          participant: record.participant,
          fullName: record.participant?.fullName ?? "",
          category: record.category ?? "COMMUNITY_MEMBER",
          affiliation: record.affiliation ?? "",
          originLocality: record.originLocality ?? "",
          status: record.status,
          quantity: record.quantity,
        })),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load attendance.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function createSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(sessionsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          sessionDate,
          startTime: startTime || null,
          endTime: endTime || null,
          venue: venue || null,
          facilitator: facilitator || null,
          notes: notes || null,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to create session.");
      }

      await loadSessions();
      await selectSession(result.session);
      setNotice("Session created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create session.");
    } finally {
      setSaving(false);
    }
  }

  async function updateSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `${sessionsUrl}/${encodeURIComponent(selected.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: selected.version,
            title,
            sessionDate,
            startTime: startTime || null,
            endTime: endTime || null,
            venue: venue || null,
            facilitator: facilitator || null,
            notes: notes || null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update session.");
      }

      setSelected(result.session);
      await loadSessions();
      setNotice("Session details updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update session.");
    } finally {
      setSaving(false);
    }
  }

  async function changeSessionStatus(
    status: Session["status"],
  ) {
    if (!selected) return;

    setSaving(true);
    setError("");

    try {
      const response = await fetch(
        `${sessionsUrl}/${encodeURIComponent(selected.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedVersion: selected.version,
            status,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update session status.");
      }

      setSelected(result.session);
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update session.",
      );
    } finally {
      setSaving(false);
    }
  }

  function addAttendanceRecord() {
    const name = participantName.trim();
    const count = Math.max(1, Number(quantity) || 1);

    if (name && count !== 1) {
      setError("Named participants must have a quantity of one.");
      return;
    }

    setAttendance((current) => [
      ...current,
      {
        fullName: name,
        category,
        affiliation,
        originLocality: origin,
        status: attendanceStatus,
        quantity: count,
      },
    ]);

    setParticipantName("");
    setAffiliation("");
    setOrigin("");
    setQuantity("1");
    setError("");
  }

  async function saveAttendance() {
    if (!selected) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `${sessionsUrl}/${encodeURIComponent(selected.id)}/attendance`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            records: attendance.map((record) => ({
              ...(record.participantId
                ? { participantId: record.participantId }
                : record.fullName
                  ? { fullName: record.fullName }
                  : {}),
              category: record.category || null,
              affiliation: record.affiliation || null,
              originLocality: record.originLocality || null,
              status: record.status,
              quantity: record.quantity,
            })),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save attendance.");
      }

      await selectSession(selected);
      await loadSessions();
      setNotice("Attendance register saved.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save attendance.",
      );
    } finally {
      setSaving(false);
    }
  }

  const totals = attendance.reduce(
    (acc, record) => {
      acc[record.status] += record.quantity;
      return acc;
    },
    {
      PRESENT: 0,
      PARTIALLY_ATTENDED: 0,
      ABSENT: 0,
      EXCUSED: 0,
    },
  );

  return (
    <section className="content-card activity-sessions-panel">
      <div className="planning-form-heading">
        <div>
          <h2 className="card-title">Sessions & attendance</h2>
          <p className="card-subtitle">
            Record individual occurrences and their participant registers.
          </p>
        </div>
        <CalendarDays size={20} />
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

      <div className="activity-session-list">
        {sessions.length === 0 ? (
          <p className="planning-state">
            No sessions recorded yet. Create the first session when the
            occurrence is arranged.
          </p>
        ) : (
          sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              className={`activity-session-item ${
                selected?.id === session.id ? "is-selected" : ""
              }`}
              onClick={() => void selectSession(session)}
            >
              <span>
                <strong>{session.title}</strong>
                <small>
                  {dateValue(session.sessionDate)} · {session.venue || "Venue not set"}
                </small>
              </span>
              <span className="activity-session-meta">
                {label(session.status)}
                <small>
                  {session._count?.attendanceRecords ?? 0} register entries
                </small>
              </span>
            </button>
          ))
        )}
      </div>

      {canManage && (
        <form className="planning-form activity-session-form" onSubmit={createSession}>
          <h3 className="card-title">
            <Plus size={16} /> Create another session
          </h3>

          <div className="planning-form-grid">
            <label className="planning-field">
              <span>Session title / topic</span>
              <input
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Financial literacy — Session 1"
              />
            </label>

            <label className="planning-field">
              <span>Actual session date</span>
              <input
                required
                type="date"
                value={sessionDate}
                onChange={(event) => setSessionDate(event.target.value)}
              />
            </label>

            <label className="planning-field">
              <span>Start time</span>
              <input
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              />
            </label>

            <label className="planning-field">
              <span>End time</span>
              <input
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
              />
            </label>

            <label className="planning-field">
              <span>Venue</span>
              <input
                value={venue}
                onChange={(event) => setVenue(event.target.value)}
              />
            </label>

            <label className="planning-field">
              <span>Facilitator(s)</span>
              <input
                value={facilitator}
                onChange={(event) => setFacilitator(event.target.value)}
              />
            </label>
          </div>

          <label className="planning-field">
            <span>Session notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </label>

          <button className="button-primary" type="submit" disabled={saving}>
            {saving ? <LoaderCircle size={15} className="button-spinner" /> : <Plus size={15} />}
            Create session
          </button>
        </form>
      )}

      {selected && (
        <div className="activity-session-detail">
          <div className="planning-form-heading">
            <div>
              <h3 className="card-title">{selected.title}</h3>
              <p className="card-subtitle">
                {dateValue(selected.sessionDate)} · {label(selected.status)}
              </p>
            </div>
            <Users size={19} />
          </div>

          {canManage && (
            <form className="planning-form" onSubmit={updateSession}>
              <div className="planning-form-grid">
                <label className="planning-field">
                  <span>Session title / topic</span>
                  <input
                    required
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>

                <label className="planning-field">
                  <span>Session date</span>
                  <input
                    required
                    type="date"
                    value={sessionDate}
                    onChange={(event) => setSessionDate(event.target.value)}
                  />
                </label>

                <label className="planning-field">
                  <span>Start time</span>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                  />
                </label>

                <label className="planning-field">
                  <span>End time</span>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(event) => setEndTime(event.target.value)}
                  />
                </label>

                <label className="planning-field">
                  <span>Venue</span>
                  <input
                    value={venue}
                    onChange={(event) => setVenue(event.target.value)}
                  />
                </label>

                <label className="planning-field">
                  <span>Facilitator(s)</span>
                  <input
                    value={facilitator}
                    onChange={(event) => setFacilitator(event.target.value)}
                  />
                </label>
              </div>

              <label className="planning-field">
                <span>Session notes</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>

              <div className="planning-form-actions">
                <button className="button-secondary" type="submit" disabled={saving}>
                  <Save size={15} /> Save session details
                </button>

                {selected.status === "PLANNED" && (
                  <button
                    className="button-secondary"
                    type="button"
                    disabled={saving}
                    onClick={() => void changeSessionStatus("COMPLETED")}
                  >
                    <Check size={15} /> Mark completed
                  </button>
                )}

                {selected.status !== "CANCELLED" && (
                  <button
                    className="button-secondary"
                    type="button"
                    disabled={saving}
                    onClick={() => void changeSessionStatus("CANCELLED")}
                  >
                    Cancel session
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="activity-attendance-heading">
            <div>
              <h3 className="card-title">Participant register</h3>
              <p className="card-subtitle">
                Named participants and aggregate counts can be recorded together.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="planning-state">
              <LoaderCircle size={18} className="button-spinner" />
              Loading attendance...
            </div>
          ) : (
            <>
              {canManage && (
                <div className="activity-attendance-entry">
                  <div className="planning-form-grid">
                    <label className="planning-field">
                      <span>Participant name (optional)</span>
                      <input
                        value={participantName}
                        onChange={(event) => setParticipantName(event.target.value)}
                        placeholder="Leave blank for an aggregate count"
                      />
                    </label>

                    <label className="planning-field">
                      <span>Category</span>
                      <select
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                      >
                        {categories.map((item) => (
                          <option key={item} value={item}>{label(item)}</option>
                        ))}
                      </select>
                    </label>

                    <label className="planning-field">
                      <span>Affiliation</span>
                      <input
                        value={affiliation}
                        onChange={(event) => setAffiliation(event.target.value)}
                        placeholder="Community / NGO / organization"
                      />
                    </label>

                    <label className="planning-field">
                      <span>Origin locality</span>
                      <input
                        value={origin}
                        onChange={(event) => setOrigin(event.target.value)}
                      />
                    </label>

                    <label className="planning-field">
                      <span>Attendance status</span>
                      <select
                        value={attendanceStatus}
                        onChange={(event) =>
                          setAttendanceStatus(event.target.value as AttendanceRecord["status"])
                        }
                      >
                        {attendanceStatuses.map((item) => (
                          <option key={item} value={item}>{label(item)}</option>
                        ))}
                      </select>
                    </label>

                    <label className="planning-field">
                      <span>Quantity (anonymous counts)</span>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value)}
                        disabled={Boolean(participantName.trim())}
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    className="button-secondary"
                    onClick={addAttendanceRecord}
                  >
                    <Plus size={15} /> Add register entry
                  </button>
                </div>
              )}

              {attendance.length === 0 ? (
                <p className="planning-state">No attendance entries recorded.</p>
              ) : (
                <div className="activity-attendance-list">
                  {attendance.map((record, index) => (
                    <div className="activity-attendance-row" key={record.id ?? `new-${index}`}>
                      <div>
                        <strong>
                          {record.fullName || "Anonymous / aggregate entry"}
                        </strong>
                        <small>
                          {label(record.category)} · {record.affiliation || "No affiliation"}
                          {record.originLocality ? ` · ${record.originLocality}` : ""}
                        </small>
                      </div>

                      <div className="activity-attendance-controls">
                        <select
                          value={record.status}
                          disabled={!canManage}
                          onChange={(event) =>
                            setAttendance((current) =>
                              current.map((item, i) =>
                                i === index
                                  ? { ...item, status: event.target.value as AttendanceRecord["status"] }
                                  : item,
                              ),
                            )
                          }
                        >
                          {attendanceStatuses.map((item) => (
                            <option key={item} value={item}>{label(item)}</option>
                          ))}
                        </select>

                        <span>{record.quantity}</span>

                        {canManage && (
                          <button
                            type="button"
                            className="button-secondary"
                            onClick={() =>
                              setAttendance((current) =>
                                current.filter((_, i) => i !== index),
                              )
                            }
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="activity-attendance-totals">
                <span>Present: <strong>{totals.PRESENT}</strong></span>
                <span>Partial: <strong>{totals.PARTIALLY_ATTENDED}</strong></span>
                <span>Absent: <strong>{totals.ABSENT}</strong></span>
                <span>Excused: <strong>{totals.EXCUSED}</strong></span>
              </div>

              {canManage && (
                <button
                  type="button"
                  className="button-primary"
                  onClick={() => void saveAttendance()}
                  disabled={saving}
                >
                  {saving ? (
                    <LoaderCircle size={15} className="button-spinner" />
                  ) : (
                    <Save size={15} />
                  )}
                  Save attendance register
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}