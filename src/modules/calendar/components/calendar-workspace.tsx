
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  UserRound,
} from "lucide-react";

type CalendarActivity = {
  id: string;
  title: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED" | "CANCELLED";
  startDate: string | null;
  dueDate: string | null;
  assignedTo: {
    id: string;
    fullName: string;
  } | null;
  project: {
    id: string;
    name: string;
    output: {
      title: string;
      priority: {
        title: string;
      };
    };
  };
};

type CalendarResponse = {
  activities: CalendarActivity[];
  view: "personal" | "team";
  canViewTeam: boolean;
  isAdmin: boolean;
};

const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatMonth(date: Date) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDate(date: string | null) {
  if (!date) return "Not set";

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
  }).format(new Date(date));
}

function statusLabel(status: CalendarActivity["status"]) {
  return status.replaceAll("_", " ").toLowerCase();
}

export function CalendarWorkspace() {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [view, setView] = useState<"personal" | "team">("personal");
  const [activities, setActivities] = useState<CalendarActivity[]>([]);
  const [canViewTeam, setCanViewTeam] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const calendarDates = useMemo(() => {
    const firstDay = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth(),
      1,
    );
    const gridStart = new Date(
      firstDay.getFullYear(),
      firstDay.getMonth(),
      firstDay.getDate() - firstDay.getDay(),
    );

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });
  }, [visibleMonth]);

  const range = useMemo(() => {
    return {
      from: dateKey(calendarDates[0]),
      to: dateKey(calendarDates[calendarDates.length - 1]),
    };
  }, [calendarDates]);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        from: range.from,
        to: range.to,
        view,
      });

      const response = await fetch(`/api/calendar?${params.toString()}`, {
        method: "GET",
        cache: "no-store",
      });

      const result = (await response.json()) as
        | CalendarResponse
        | { error?: string };

      if (!response.ok) {
        throw new Error(
          "error" in result ? result.error : "Unable to load calendar.",
        );
      }

      const data = result as CalendarResponse;
      setActivities(data.activities);
      setCanViewTeam(data.canViewTeam);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load calendar.",
      );
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to, view]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const activitiesByDate = useMemo(() => {
    const grouped = new Map<string, CalendarActivity[]>();

    for (const activity of activities) {
      const start = activity.startDate
        ? new Date(activity.startDate)
        : activity.dueDate
          ? new Date(activity.dueDate)
          : null;

      const end = activity.dueDate
        ? new Date(activity.dueDate)
        : start;

      if (!start || !end) continue;

      const cursor = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate(),
      );
      const last = new Date(
        end.getFullYear(),
        end.getMonth(),
        end.getDate(),
      );

      while (cursor <= last) {
        const key = dateKey(cursor);
        const existing = grouped.get(key) ?? [];
        existing.push(activity);
        grouped.set(key, existing);

        cursor.setDate(cursor.getDate() + 1);
      }
    }

    return grouped;
  }, [activities]);

  function changeMonth(amount: number) {
    setVisibleMonth((current) => {
      return new Date(
        current.getFullYear(),
        current.getMonth() + amount,
        1,
      );
    });
  }

  function goToToday() {
    const now = new Date();
    setVisibleMonth(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  const todayKey = dateKey(new Date());

  return (
    <div className="planning-page calendar-page">
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">WORKSPACE / OPERATIONS</div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-description">
            Keep track of assigned work, activity dates and team schedules.
          </p>
        </div>
      </div>

      <section className="calendar-toolbar">
        <div className="calendar-month-navigation">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => changeMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>

          <h2>{formatMonth(visibleMonth)}</h2>

          <button
            type="button"
            className="button button-secondary"
            onClick={() => changeMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>

          <button
            type="button"
            className="button button-secondary"
            onClick={goToToday}
          >
            Today
          </button>
        </div>

        {canViewTeam && (
          <div className="calendar-view-switch" aria-label="Calendar view">
            <button
              type="button"
              className={view === "personal" ? "active" : ""}
              onClick={() => setView("personal")}
            >
              My Calendar
            </button>
            <button
              type="button"
              className={view === "team" ? "active" : ""}
              onClick={() => setView("team")}
            >
              Team Calendar
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="planning-message planning-message-error">
          {error}
          <button type="button" onClick={() => void loadCalendar()}>
            Try again
          </button>
        </div>
      )}

      <section className="calendar-card">
        <div className="calendar-weekdays">
          {weekdayNames.map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        {loading ? (
          <div className="planning-state">Loading calendar…</div>
        ) : (
          <div className="calendar-grid">
            {calendarDates.map((date) => {
              const key = dateKey(date);
              const dayActivities = activitiesByDate.get(key) ?? [];
              const isCurrentMonth =
                date.getMonth() === visibleMonth.getMonth();
              const isToday = key === todayKey;

              return (
                <div
                  key={key}
                  className={[
                    "calendar-day",
                    !isCurrentMonth ? "calendar-day-muted" : "",
                    isToday ? "calendar-day-today" : "",
                  ].join(" ")}
                >
                  <div className="calendar-day-number">
                    {date.getDate()}
                    {isToday && <span>Today</span>}
                  </div>

                  <div className="calendar-day-activities">
                    {dayActivities.slice(0, 3).map((activity) => (
                      <Link
                        key={`${key}-${activity.id}`}
                        href={`/activities/${activity.id}`}
                        className={`calendar-activity calendar-activity-${activity.status.toLowerCase()}`}
                        title={`${activity.title} — ${activity.project.name}`}
                      >
                        <span>{activity.title}</span>
                        {view === "team" && activity.assignedTo && (
                          <small>{activity.assignedTo.fullName}</small>
                        )}
                      </Link>
                    ))}

                    {dayActivities.length > 3 && (
                      <span className="calendar-more">
                        +{dayActivities.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="calendar-agenda">
        <div className="planning-list-heading">
          <div>
            <h2>Scheduled activities</h2>
            <p>
              {view === "team"
                ? "Activities within your authorized team scope."
                : "Activities assigned to you."}
            </p>
          </div>
          <span className="planning-count">{activities.length} activities</span>
        </div>

        {!loading && activities.length === 0 ? (
          <div className="planning-empty">
            <div className="planning-empty-icon">
              <CalendarDays size={21} />
            </div>
            <h3>No scheduled activities</h3>
            <p>
              There are no activities with dates in this calendar period.
            </p>
          </div>
        ) : (
          <div className="calendar-agenda-list">
            {activities.map((activity) => (
              <Link
                key={activity.id}
                href={`/activities/${activity.id}`}
                className="calendar-agenda-item"
              >
                <div className="calendar-agenda-date">
                  <strong>{formatDate(activity.startDate ?? activity.dueDate)}</strong>
                  <span>{activity.status.replaceAll("_", " ")}</span>
                </div>

                <div className="calendar-agenda-info">
                  <strong>{activity.title}</strong>
                  <span>{activity.project.name} · {activity.project.output.title}</span>
                </div>

                <div className="calendar-agenda-meta">
                  {view === "team" && activity.assignedTo && (
                    <span><UserRound size={13} /> {activity.assignedTo.fullName}</span>
                  )}
                  {activity.dueDate && (
                    <span><Clock3 size={13} /> Due {formatDate(activity.dueDate)}</span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
