"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Search,
  ShieldAlert,
  UserRound,
} from "lucide-react";

type Restriction = {
  id: string;
  status:
    | "SCHEDULED"
    | "ACTIVE"
    | "EXPIRED_PENDING_CONFIRMATION";
  reason: string;
  startAt: string;
  endAt: string | null;
  restorationRequestedAt: string | null;
  createdAt: string;
};

type Account = {
  id: string;
  fullName: string;
  username: string | null;
  email: string;
  accountStatus:
    | "PENDING"
    | "ACTIVE"
    | "ON_HOLD"
    | "DECLINED"
    | "SUSPENDED";
  organizationMemberships: {
    role: "ADMIN" | "MEMBER";
  }[];
  accountRestrictions: Restriction[];
};

function localDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset)
    .toISOString()
    .slice(0, 16);
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : "Indefinite";
}

function statusLabel(
  status: Account["accountStatus"] | Restriction["status"],
) {
  return status
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function AccountAccessWorkspace() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentAdminId, setCurrentAdminId] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Account | null>(null);
  const [reason, setReason] = useState("");
  const [startAt, setStartAt] = useState(
    localDateTimeValue(new Date(Date.now() + 60 * 60 * 1000)),
  );
  const [endAt, setEndAt] = useState("");

  const loadAccounts = useCallback(async (search: string) => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();

      if (search.trim()) {
        params.set("q", search.trim());
      }

      const response = await fetch(
        `/api/admin/users?${params.toString()}`,
        { cache: "no-store" },
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Unable to load accounts.");
      }

      setAccounts(data.users ?? []);
      setCurrentAdminId(data.currentAdminId ?? "");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load accounts.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts("");
  }, [loadAccounts]);

  const stats = useMemo(
    () => ({
      active: accounts.filter(
        (account) => account.accountStatus === "ACTIVE",
      ).length,
      suspended: accounts.filter(
        (account) => account.accountStatus === "SUSPENDED",
      ).length,
      scheduled: accounts.filter(
        (account) =>
          account.accountRestrictions[0]?.status === "SCHEDULED",
      ).length,
      awaitingReview: accounts.filter(
        (account) =>
          account.accountRestrictions[0]?.restorationRequestedAt,
      ).length,
    }),
    [accounts],
  );

  async function updateRestriction(
    account: Account,
    payload: Record<string, string | null | undefined>,
  ) {
    setWorking(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/users/${account.id}/suspension`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to update this account.",
        );
      }

      setNotice(data.message || "Account restriction updated.");
      setSelected(null);
      setReason("");
      setEndAt("");

      await loadAccounts(query);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update this account.",
      );
    } finally {
      setWorking(false);
    }
  }

  async function submitSchedule(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    if (!selected) return;

    if (reason.trim().length < 10) {
      setError("Enter a restriction reason of at least 10 characters.");
      return;
    }

    if (!startAt) {
      setError("Choose a restriction start date and time.");
      return;
    }

    const start = new Date(startAt);
    const end = endAt ? new Date(endAt) : null;

    if (
      Number.isNaN(start.getTime()) ||
      (end &&
        (Number.isNaN(end.getTime()) || end <= start))
    ) {
      setError("The end date must be later than the start date.");
      return;
    }

    await updateRestriction(selected, {
      action: "schedule",
      reason: reason.trim(),
      startAt: start.toISOString(),
      endAt: end?.toISOString() ?? null,
    });
  }

  function openRestrictionEditor(account: Account) {
    setSelected(account);
    setReason("");
    setStartAt(
      localDateTimeValue(new Date(Date.now() + 60 * 60 * 1000)),
    );
    setEndAt("");
    setError("");
    setNotice("");
  }

  return (
    <section className="account-access-workspace">
      <div className="account-access-heading">
        <div>
          <span className="account-access-eyebrow">
            ADMINISTRATION
          </span>
          <h1>Account access</h1>
          <p>
            Review organization accounts and manage immediate,
            scheduled, and temporary restrictions.
          </p>
        </div>

        <button
          className="account-access-refresh"
          type="button"
          onClick={() => void loadAccounts(query)}
          disabled={loading}
        >
          <Clock3 size={15} />
          Refresh
        </button>
      </div>

      <div className="account-access-stats">
        <div>
          <span><UserRound size={16} /> Active</span>
          <strong>{stats.active}</strong>
        </div>
        <div>
          <span><ShieldAlert size={16} /> Suspended</span>
          <strong>{stats.suspended}</strong>
        </div>
        <div>
          <span><CalendarClock size={16} /> Scheduled</span>
          <strong>{stats.scheduled}</strong>
        </div>
        <div>
          <span><CheckCircle2 size={16} /> Restoration requests</span>
          <strong>{stats.awaitingReview}</strong>
        </div>
      </div>

      {notice && (
        <p className="account-access-notice" role="status">
          {notice}
        </p>
      )}

      {error && (
        <p className="account-access-error" role="alert">
          {error}
        </p>
      )}

      <div className="account-access-toolbar">
        <div className="account-access-search">
          <Search size={16} />

          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                void loadAccounts(query);
              }
            }}
            placeholder="Search name, username, or email"
            aria-label="Search organization accounts"
          />

          <button
            type="button"
            onClick={() => void loadAccounts(query)}
          >
            Search
          </button>
        </div>

        <span>{accounts.length} accounts shown · maximum 200</span>
      </div>

      {selected && (
        <form
          className="account-access-editor"
          onSubmit={submitSchedule}
        >
          <div className="account-access-editor-heading">
            <div>
              <span className="account-access-eyebrow">
                NEW RESTRICTION
              </span>
              <h2>{selected.fullName}</h2>
              <p>{selected.email}</p>
            </div>

            <button
              type="button"
              className="account-access-close"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>

          <label>
            Reason for restriction
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={10}
              maxLength={2000}
              rows={3}
              required
            />
          </label>

          <div className="account-access-date-grid">
            <label>
              Start date and time
              <input
                type="datetime-local"
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                required
              />
            </label>

            <label>
              End date and time
              <span>(optional; leave blank for indefinite)</span>
              <input
                type="datetime-local"
                value={endAt}
                min={startAt}
                onChange={(event) => setEndAt(event.target.value)}
              />
            </label>
          </div>

          <div className="account-access-editor-actions">
            <button
              type="button"
              disabled={working}
              onClick={() => {
                if (reason.trim().length < 10) {
                  setError(
                    "Enter a restriction reason of at least 10 characters.",
                  );
                  return;
                }

                void updateRestriction(selected, {
                  action: "schedule",
                  reason: reason.trim(),
                  startAt: new Date().toISOString(),
                  endAt: endAt
                    ? new Date(endAt).toISOString()
                    : null,
                });
              }}
            >
              {working ? "Working..." : "Suspend now"}
            </button>

            <button type="submit" disabled={working}>
              {working ? "Saving..." : "Schedule restriction"}
            </button>
          </div>
        </form>
      )}

      <div className="account-access-list">
        {loading ? (
          <div className="account-access-empty">
            Loading accounts...
          </div>
        ) : accounts.length === 0 ? (
          <div className="account-access-empty">
            No matching organization accounts were found.
          </div>
        ) : (
          accounts.map((account) => {
            const restriction = account.accountRestrictions[0];
            const role =
              account.organizationMemberships[0]?.role ?? "MEMBER";

            return (
              <article
                className="account-access-card"
                key={account.id}
              >
                <div className="account-access-person">
                  <div className="account-access-avatar">
                    {account.fullName.slice(0, 1).toUpperCase()}
                  </div>

                  <div>
                    <h3>{account.fullName}</h3>
                    <p>
                      {account.email}
                      {account.username
                        ? ` · @${account.username}`
                        : ""}
                    </p>
                    <span className="account-access-role">
                      {role}
                    </span>
                  </div>
                </div>

                <div className="account-access-state">
                  <span
                    className={`account-access-status account-access-status--${account.accountStatus.toLowerCase()}`}
                  >
                    {statusLabel(account.accountStatus)}
                  </span>

                  {restriction && (
                    <div className="account-access-restriction">
                      <strong>
                        {statusLabel(restriction.status)}
                      </strong>
                      <span>{restriction.reason}</span>
                      <small>
                        Starts: {formatDate(restriction.startAt)}
                        {" · "}
                        Ends: {formatDate(restriction.endAt)}
                      </small>

                      {restriction.restorationRequestedAt && (
                        <small className="account-access-requested">
                          Restoration requested{" "}
                          {formatDate(
                            restriction.restorationRequestedAt,
                          )}
                        </small>
                      )}
                    </div>
                  )}
                </div>

                <div className="account-access-actions">
                  {account.id === currentAdminId ? (
                    <span className="account-access-self-label">
                      Your account
                    </span>
                  ) : account.accountStatus === "ACTIVE" &&
                    !restriction ? (
                    <button
                      type="button"
                      onClick={() => openRestrictionEditor(account)}
                    >
                      Manage restriction
                    </button>
                  ) : null}

                  {restriction?.status === "SCHEDULED" && (
                    <button
                      type="button"
                      disabled={working}
                      onClick={() =>
                        void updateRestriction(account, {
                          action: "cancel",
                          note: "Cancelled from Account Access.",
                        })
                      }
                    >
                      Cancel schedule
                    </button>
                  )}

                  {account.accountStatus === "SUSPENDED" &&
                    (restriction?.status === "ACTIVE" ||
                      restriction?.status ===
                        "EXPIRED_PENDING_CONFIRMATION") && (
                      <button
                        type="button"
                        disabled={working}
                        onClick={() =>
                          void updateRestriction(account, {
                            action: "restore",
                            note: "Restored from Account Access.",
                          })
                        }
                      >
                        Restore account
                      </button>
                    )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}