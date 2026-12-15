"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  ArrowDownUp,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  LoaderCircle,
  Mail,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from "lucide-react";

import type {
  OnboardingApplication,
  OnboardingDecision,
  OnboardingDecisionResponse,
  OnboardingListResponse,
  OnboardingStatus,
  OnboardingSummary,
} from "@/modules/admin-onboarding/types";

const FILTERS: { label: string; value: "ALL" | OnboardingStatus }[] = [
  { label: "All applications", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "On hold", value: "ON_HOLD" },
  { label: "Appealed", value: "APPEALED" },
  { label: "Accepted", value: "ACCEPTED" },
  { label: "Declined", value: "DECLINED" },
  { label: "Closed", value: "CLOSED" },
];

const EMPTY_SUMMARY: OnboardingSummary = {
  total: 0,
  pending: 0,
  onHold: 0,
  accepted: 0,
  declined: 0,
  appealed: 0,
  closed: 0,
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getInitials(name: string | null | undefined, email: string) {
  const value = name?.trim();

  if (value) {
    return value
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  return email.slice(0, 2).toUpperCase();
}

function getStatusLabel(status: OnboardingStatus) {
  const labels: Record<OnboardingStatus, string> = {
    PENDING: "Pending review",
    ON_HOLD: "On hold",
    ACCEPTED: "Accepted",
    DECLINED: "Declined",
    APPEALED: "Appealed",
    CLOSED: "Closed",
  };

  return labels[status];
}

function getStatusClass(status: OnboardingStatus) {
  return `onboarding-status onboarding-status--${status.toLowerCase()}`;
}

function toDateTimeLocal(value: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone = "neutral",
}: {
  label: string;
  value: number;
  icon: typeof FileText;
  tone?: "neutral" | "amber" | "green" | "red";
}) {
  return (
    <div className="onboarding-stat-card">
      <div className={`onboarding-stat-icon onboarding-stat-icon--${tone}`}>
        <Icon size={18} strokeWidth={1.8} />
      </div>

      <div className="onboarding-stat-copy">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function ApplicantAvatar({
  name,
  email,
}: {
  name: string | null;
  email: string;
}) {
  return (
    <div className="onboarding-avatar" aria-hidden="true">
      {getInitials(name, email)}
    </div>
  );
}

function EmptyQueue({ searching }: { searching: boolean }) {
  return (
    <div className="onboarding-empty">
      <div className="onboarding-empty-icon">
        <FileText size={22} />
      </div>
      <h3>{searching ? "No matching applications" : "No applications here"}</h3>
      <p>
        {searching
          ? "Try a different name, email address or status filter."
          : "New registration applications will appear here when submitted."}
      </p>
    </div>
  );
}

export function OnboardingWorkspace() {
  const [applications, setApplications] = useState<OnboardingApplication[]>([]);
  const [summary, setSummary] = useState<OnboardingSummary>(EMPTY_SUMMARY);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedApplication, setSelectedApplication] =
    useState<OnboardingApplication | null>(null);

  const [filter, setFilter] = useState<"ALL" | OnboardingStatus>("ALL");
  const [search, setSearch] = useState("");

  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [decisionLoading, setDecisionLoading] = useState(false);

  const [listError, setListError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const [decisionNote, setDecisionNote] = useState("");
  const [holdUntil, setHoldUntil] = useState("");

  const loadApplications = useCallback(async () => {
    setListLoading(true);
    setListError("");

    try {
      const params = new URLSearchParams({ limit: "100" });

      if (filter !== "ALL") params.set("status", filter);
      if (search.trim()) params.set("q", search.trim());

      const response = await fetch(
        `/api/admin/onboarding?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const data = (await response.json()) as
        | OnboardingListResponse
        | { error?: string; message?: string };

      if (!response.ok) {
        throw new Error(
          "message" in data
            ? data.message || "Unable to load applications."
            : "Unable to load applications.",
        );
      }

      const result = data as OnboardingListResponse;

      setApplications(result.applications ?? []);
      setSummary(result.summary ?? EMPTY_SUMMARY);
    } catch (error) {
      setListError(
        error instanceof Error
          ? error.message
          : "Something went wrong while loading applications.",
      );
    } finally {
      setListLoading(false);
    }
  }, [filter, search]);

  const loadApplicationDetail = useCallback(async (applicationId: string) => {
    setDetailLoading(true);
    setDetailError("");
    setSelectedApplication(null);
    setActionError("");
    setNotice("");
    setDecisionNote("");
    setHoldUntil("");

    try {
      const response = await fetch(
        `/api/admin/onboarding/${encodeURIComponent(applicationId)}`,
        {
          method: "GET",
          cache: "no-store",
        },
      );

      const data = (await response.json()) as {
        application?: OnboardingApplication;
        message?: string;
        error?: string;
      };

      if (!response.ok || !data.application) {
        throw new Error(
          data.message || data.error || "Unable to load this application.",
        );
      }

      setSelectedApplication(data.application);
    } catch (error) {
      setDetailError(
        error instanceof Error
          ? error.message
          : "Unable to load application details.",
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadApplications();
    }, search ? 300 : 0);

    return () => window.clearTimeout(timeout);
  }, [loadApplications, search]);

  useEffect(() => {
    if (!selectedId) {
      setSelectedApplication(null);
      return;
    }

    void loadApplicationDetail(selectedId);
  }, [selectedId, loadApplicationDetail]);

  const visibleCount = applications.length;

  const selectedIsActionable =
    selectedApplication?.status === "PENDING" ||
    selectedApplication?.status === "ON_HOLD";

  const selectedAppeal = selectedApplication?.appeal;

  const selectedHasPendingAppeal =
    selectedApplication?.status === "APPEALED" &&
    selectedAppeal?.status === "SUBMITTED";

  const queueDescription = useMemo(() => {
    if (filter === "ALL") {
      return `${summary.total} application${summary.total === 1 ? "" : "s"} received`;
    }

    return `${visibleCount} result${visibleCount === 1 ? "" : "s"} in ${getStatusLabel(filter).toLowerCase()}`;
  }, [filter, summary.total, visibleCount]);

  async function submitDecision(
    event: FormEvent<HTMLFormElement>,
    action: OnboardingDecision["action"],
  ) {
    event.preventDefault();

    if (!selectedApplication) return;

    const note = decisionNote.trim();

    if (action === "decline" && !note) {
      setActionError("A decision note is required when declining an application.");
      return;
    }

    if (action === "hold") {
      if (!note) {
        setActionError("Please provide a reason for placing this application on hold.");
        return;
      }

      if (!holdUntil) {
        setActionError("Choose when this hold should end.");
        return;
      }

      if (new Date(holdUntil).getTime() <= Date.now()) {
        setActionError("The hold expiry must be a future date and time.");
        return;
      }
    }

    const payload: OnboardingDecision =
      action === "hold"
        ? {
            action,
            note,
            holdUntil: new Date(holdUntil).toISOString(),
          }
        : action === "decline"
          ? { action, note }
          : { action, ...(note ? { note } : {}) };

    setDecisionLoading(true);
    setActionError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/onboarding/${encodeURIComponent(selectedApplication.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );

      const data = (await response.json()) as
        | OnboardingDecisionResponse
        | { message?: string; error?: string };

      if (!response.ok) {
        throw new Error(
          "message" in data
            ? data.message || "The decision could not be saved."
            : "The decision could not be saved.",
        );
      }

      const result = data as OnboardingDecisionResponse;

      setNotice(result.message || "Application updated successfully.");

      await Promise.all([
        loadApplications(),
        loadApplicationDetail(selectedApplication.id),
      ]);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving the decision.",
      );
    } finally {
      setDecisionLoading(false);
    }
  }

    async function submitAppealDecision(action: "accept" | "decline") {
    if (!selectedApplication || !selectedAppeal) return;

    const note = decisionNote.trim();

    setDecisionLoading(true);
    setActionError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/admin/onboarding/${encodeURIComponent(selectedApplication.id)}/appeal`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            ...(note ? { note } : {}),
          }),
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.error || "The appeal decision could not be saved.",
        );
      }

      await Promise.all([
        loadApplications(),
        loadApplicationDetail(selectedApplication.id),
      ]);

      setNotice(data.message || "Appeal decision saved successfully.");
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Something went wrong while reviewing this appeal.",
      );
    } finally {
      setDecisionLoading(false);
    }
  }

  return (
    <div className="onboarding-workspace">
      <section className="onboarding-heading page-heading">
        <div className="page-heading-copy">
          <div className="eyebrow">Workspace / Administration</div>
          <h1 className="page-title">Onboarding applications</h1>
          <p className="page-description">
            Review registration requests and manage access to your organization.
          </p>
        </div>

        <div className="onboarding-heading-actions">
          <button
            type="button"
            className="onboarding-button onboarding-button--secondary"
            onClick={() => void loadApplications()}
            disabled={listLoading}
          >
            <RefreshCw
              size={15}
              className={listLoading ? "onboarding-spin" : ""}
            />
            Refresh
          </button>
        </div>
      </section>

      <section className="onboarding-stats" aria-label="Application summary">
        <StatCard
          label="Total applications"
          value={summary.total}
          icon={FileText}
        />
        <StatCard
          label="Awaiting review"
          value={summary.pending}
          icon={Clock3}
          tone="amber"
        />
        <StatCard
          label="On hold"
          value={summary.onHold}
          icon={CalendarClock}
          tone="neutral"
        />
        <StatCard
          label="Accepted"
          value={summary.accepted}
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Declined"
          value={summary.declined}
          icon={XCircle}
          tone="red"
        />
      </section>

      <section className="onboarding-panel">
        <div className="onboarding-panel-heading">
          <div>
            <div className="onboarding-panel-title-row">
              <h2>Application queue</h2>
              <span className="onboarding-count">{summary.total}</span>
            </div>
            <p>{queueDescription}</p>
          </div>

          <div className="onboarding-search">
            <Search size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or email..."
              aria-label="Search applications"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="onboarding-filters" aria-label="Filter applications">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.value}
              className={
                filter === item.value
                  ? "onboarding-filter is-active"
                  : "onboarding-filter"
              }
              onClick={() => setFilter(item.value)}
            >
              {item.label}
              {item.value === "PENDING" && summary.pending > 0 && (
                <span>{summary.pending}</span>
              )}
            </button>
          ))}
        </div>

        {listError ? (
          <div className="onboarding-message onboarding-message--error">
            <AlertCircle size={18} />
            <div>
              <strong>Could not load applications</strong>
              <p>{listError}</p>
            </div>
            <button
              type="button"
              className="onboarding-button onboarding-button--secondary"
              onClick={() => void loadApplications()}
            >
              Try again
            </button>
          </div>
        ) : listLoading && applications.length === 0 ? (
          <div className="onboarding-loading">
            <LoaderCircle size={22} className="onboarding-spin" />
            <span>Loading applications...</span>
          </div>
        ) : applications.length === 0 ? (
          <EmptyQueue searching={Boolean(search.trim()) || filter !== "ALL"} />
        ) : (
          <div className="onboarding-table-wrap">
            <table className="onboarding-table">
              <thead>
                <tr>
                  <th>Applicant</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Appeal</th>
                  <th aria-label="Open application" />
                </tr>
              </thead>

              <tbody>
                {applications.map((application) => (
                  <tr
                    key={application.id}
                    className={
                      selectedId === application.id ? "is-selected" : ""
                    }
                    onClick={() => setSelectedId(application.id)}
                  >
                    <td>
                      <div className="onboarding-applicant-cell">
                        <ApplicantAvatar
                          name={application.applicant.fullName}
                          email={application.applicant.email}
                        />
                        <div className="onboarding-applicant-copy">
                          <strong>
                            {application.applicant.fullName || "Unnamed applicant"}
                          </strong>
                          <span>{application.applicant.email}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="onboarding-date">
                        {formatDate(application.submittedAt)}
                      </span>
                    </td>

                    <td>
                      <span className={getStatusClass(application.status)}>
                        <span className="onboarding-status-dot" />
                        {getStatusLabel(application.status)}
                      </span>
                    </td>

                    <td>
                      {application.appeal ? (
                        <span className="onboarding-appeal-indicator">
                          <MessageSquareText size={14} />
                          {application.appeal.status.toLowerCase()}
                        </span>
                      ) : (
                        <span className="onboarding-muted">—</span>
                      )}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="onboarding-open-button"
                        aria-label={`Review ${application.applicant.fullName || application.applicant.email}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedId(application.id);
                        }}
                      >
                        <ArrowDownUp size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="onboarding-table-footer">
              <span>
                Showing {visibleCount} of{" "}
                {filter === "ALL" ? summary.total : visibleCount} applications
              </span>
              <span className="onboarding-footer-note">
                Select an application to review
              </span>
            </div>
          </div>
        )}
      </section>

      {selectedId && (
        <div
          className="onboarding-drawer-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedId(null);
          }}
        >
          <aside
            className="onboarding-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Application details"
          >
            <div className="onboarding-drawer-header">
              <div>
                <span className="onboarding-drawer-eyebrow">
                  Application review
                </span>
                <h2>Applicant details</h2>
              </div>

              <button
                type="button"
                className="onboarding-icon-button"
                onClick={() => setSelectedId(null)}
                aria-label="Close application details"
              >
                <X size={19} />
              </button>
            </div>

            {detailLoading ? (
              <div className="onboarding-drawer-loading">
                <LoaderCircle size={23} className="onboarding-spin" />
                <span>Loading applicant details...</span>
              </div>
            ) : detailError ? (
              <div className="onboarding-drawer-error">
                <AlertCircle size={20} />
                <p>{detailError}</p>
                <button
                  type="button"
                  className="onboarding-button onboarding-button--secondary"
                  onClick={() => void loadApplicationDetail(selectedId)}
                >
                  Retry
                </button>
              </div>
            ) : selectedApplication ? (
              <div className="onboarding-drawer-body">
                <section className="onboarding-profile">
                  <ApplicantAvatar
                    name={selectedApplication.applicant.fullName}
                    email={selectedApplication.applicant.email}
                  />

                  <div className="onboarding-profile-copy">
                    <h3>
                      {selectedApplication.applicant.fullName ||
                        "Unnamed applicant"}
                    </h3>
                    {selectedApplication.applicant.username && (
                      <span>
                        @{selectedApplication.applicant.username}
                      </span>
                    )}
                    <span className={getStatusClass(selectedApplication.status)}>
                      <span className="onboarding-status-dot" />
                      {getStatusLabel(selectedApplication.status)}
                    </span>
                  </div>
                </section>

                <section className="onboarding-detail-section">
                  <h3>Contact information</h3>

                  <div className="onboarding-detail-row">
                    <Mail size={16} />
                    <div>
                      <span>Email address</span>
                      <strong>{selectedApplication.applicant.email}</strong>
                    </div>
                  </div>

                  <div className="onboarding-detail-row">
                    <UserRound size={16} />
                    <div>
                      <span>Phone number</span>
                      <strong>
                        {selectedApplication.applicant.phone || "Not provided"}
                      </strong>
                    </div>
                  </div>

                  <div className="onboarding-detail-row">
                    <ShieldCheck size={16} />
                    <div>
                      <span>Email verification</span>
                      <strong>
                        {selectedApplication.applicant.emailVerified
                          ? "Verified"
                          : "Not verified"}
                      </strong>
                    </div>
                  </div>
                </section>

                <section className="onboarding-detail-section">
                  <h3>Application information</h3>

                  <div className="onboarding-info-grid">
                    <div>
                      <span>Submitted</span>
                      <strong>
                        {formatDateTime(selectedApplication.submittedAt)}
                      </strong>
                    </div>
                    <div>
                      <span>Account created</span>
                      <strong>
                        {formatDateTime(selectedApplication.applicant.createdAt)}
                      </strong>
                    </div>
                    <div>
                      <span>Last reviewed</span>
                      <strong>
                        {formatDateTime(selectedApplication.reviewedAt)}
                      </strong>
                    </div>
                    <div>
                      <span>Reviewed by</span>
                      <strong>
                        {selectedApplication.reviewedBy?.fullName || "Not reviewed"}
                      </strong>
                    </div>
                  </div>

                  {selectedApplication.holdUntil && (
                    <div className="onboarding-hold-notice">
                      <CalendarClock size={16} />
                      <span>
                        On hold until{" "}
                        <strong>
                          {formatDateTime(selectedApplication.holdUntil)}
                        </strong>
                      </span>
                    </div>
                  )}
                </section>

                <section className="onboarding-detail-section">
                  <h3>Applicant's note</h3>
                  <div className="onboarding-note">
                    {selectedApplication.applicantNote?.trim() || (
                      <span className="onboarding-muted">
                        No note was provided with this application.
                      </span>
                    )}
                  </div>
                </section>

                {selectedApplication.decisionNote && (
                  <section className="onboarding-detail-section">
                    <h3>Previous decision note</h3>
                    <div className="onboarding-note">
                      {selectedApplication.decisionNote}
                    </div>
                  </section>
                )}

                {selectedAppeal && (
                  <section className="onboarding-detail-section onboarding-appeal-card">
                    <div className="onboarding-appeal-heading">
                      <div>
                        <h3>Appeal submitted</h3>
                        <span>
                          {formatDateTime(selectedAppeal.submittedAt)}
                        </span>
                      </div>
                      <span className="onboarding-status onboarding-status--appealed">
                        {selectedAppeal.status}
                      </span>
                    </div>

                   <div className="onboarding-note">
  {selectedAppeal.note}
</div>

                    {selectedAppeal.decisionNote && (
                      <p className="onboarding-appeal-decision">
                        {selectedAppeal.decisionNote}
                      </p>
                    )}
                  </section>
                )}

                <section className="onboarding-decision-section">
                  <div className="onboarding-decision-heading">
                    <div>
                      <span className="onboarding-drawer-eyebrow">
                        Administrative action
                      </span>
                      <h3>Review application</h3>
                    </div>
                  </div>

                  {notice && (
                    <div className="onboarding-inline-message onboarding-inline-message--success">
                      <CheckCircle2 size={16} />
                      {notice}
                    </div>
                  )}

                  {actionError && (
                    <div className="onboarding-inline-message onboarding-inline-message--error">
                      <AlertCircle size={16} />
                      {actionError}
                    </div>
                  )}

                  {selectedIsActionable && (
                    <form
                      className="onboarding-decision-form"
                      onSubmit={(event) => event.preventDefault()}
                    >
                      <label htmlFor="decision-note">
                        Decision note
                        <span className="onboarding-label-optional">
                          {selectedApplication.status === "PENDING"
                            ? "Optional for approval"
                            : "Required for decline or hold"}
                        </span>
                      </label>

                      <textarea
                        id="decision-note"
                        value={decisionNote}
                        onChange={(event) => setDecisionNote(event.target.value)}
                        placeholder="Add context for this decision..."
                        rows={3}
                      />

                      <label htmlFor="hold-until">
                        Hold expiry
                        <span className="onboarding-label-optional">
                          Only needed when placing on hold
                        </span>
                      </label>

                      <input
                        id="hold-until"
                        type="datetime-local"
                        value={holdUntil}
                        min={toDateTimeLocal(new Date().toISOString())}
                        onChange={(event) => setHoldUntil(event.target.value)}
                      />

                      <div className="onboarding-decision-actions">
                        <button
                          type="button"
                          className="onboarding-button onboarding-button--success"
                          disabled={decisionLoading}
                          onClick={(event) => {
                            const form = event.currentTarget.closest("form");
                            if (form) {
                              void submitDecision(
                                { preventDefault: () => undefined } as FormEvent<HTMLFormElement>,
                                "approve",
                              );
                            }
                          }}
                        >
                          {decisionLoading ? (
                            <LoaderCircle size={15} className="onboarding-spin" />
                          ) : (
                            <Check size={15} />
                          )}
                          Approve
                        </button>

                        <button
                          type="button"
                          className="onboarding-button onboarding-button--warning"
                          disabled={decisionLoading}
                          onClick={() => {
                            const form = document.getElementById(
                              "decision-note",
                            )?.closest("form");

                            if (form) {
                              void submitDecision(
                                { preventDefault: () => undefined } as FormEvent<HTMLFormElement>,
                                "hold",
                              );
                            }
                          }}
                        >
                          <CalendarClock size={15} />
                          Place on hold
                        </button>

                        <button
                          type="button"
                          className="onboarding-button onboarding-button--danger"
                          disabled={decisionLoading}
                          onClick={() => {
                            void submitDecision(
                              { preventDefault: () => undefined } as FormEvent<HTMLFormElement>,
                              "decline",
                            );
                          }}
                        >
                          <XCircle size={15} />
                          Decline
                        </button>
                      </div>
                    </form>
                  )}

                                   {selectedHasPendingAppeal && (
                    <div className="onboarding-reopen">
                      <div className="onboarding-decision-heading">
                        <div>
                          <span className="onboarding-drawer-eyebrow">
                            Appeal review
                          </span>
                          <h3>Reconsider this application</h3>
                        </div>
                      </div>

                      <p>
                        Review the applicant's explanation above. Accepting
                        the appeal returns the application to the pending
                        review queue. Declining it permanently closes this
                        application.
                      </p>

                      <label htmlFor="appeal-decision-note">
                        Decision note
                        <span className="onboarding-label-optional">
                          Optional
                        </span>
                      </label>

                      <textarea
                        id="appeal-decision-note"
                        value={decisionNote}
                        onChange={(event) =>
                          setDecisionNote(event.target.value)
                        }
                        placeholder="Add an internal note about this appeal decision..."
                        rows={3}
                        disabled={decisionLoading}
                      />

                      <div className="onboarding-decision-actions">
                        <button
                          type="button"
                          className="onboarding-button onboarding-button--success"
                          disabled={decisionLoading}
                          onClick={() => void submitAppealDecision("accept")}
                        >
                          {decisionLoading ? (
                            <LoaderCircle
                              size={15}
                              className="onboarding-spin"
                            />
                          ) : (
                            <Check size={15} />
                          )}
                          Accept appeal
                        </button>

                        <button
                          type="button"
                          className="onboarding-button onboarding-button--danger"
                          disabled={decisionLoading}
                          onClick={() => void submitAppealDecision("decline")}
                        >
                          {decisionLoading ? (
                            <LoaderCircle
                              size={15}
                              className="onboarding-spin"
                            />
                          ) : (
                            <XCircle size={15} />
                          )}
                          Decline appeal
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}