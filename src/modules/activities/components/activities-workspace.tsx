
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";

import {
  ArrowRight,
  ClipboardList,
  LoaderCircle,
  Plus,
  RefreshCw,
} from "lucide-react";

import "@/modules/planning/components/planning-workspace.css";

type ProjectOption = {
  id: string;
  name: string;
  outputId: string;
  output: {
    title: string;
    priority: {
      title: string;
    };
  };
};

type StaffMember = {
  id: string;
  fullName: string;
  outputId: string;
};

type ActivityRecord = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  startDate: string | null;
  dueDate: string | null;
  estimatedMinutes: number | null;
  createdAt: string;
  project: {
    id: string;
    name: string;
    outputId: string;
    output: {
      title: string;
      priority: {
        title: string;
      };
    };
  };
  assignedTo: {
    id: string;
    fullName: string;
  } | null;
};

type ActivitiesResponse = {
  activities: ActivityRecord[];
  projects: ProjectOption[];
  members: StaffMember[];
  canManage: boolean;
  isAdmin: boolean;
  canView: boolean;
};

type ActivityDraft = {
  projectId: string;
  title: string;
  description: string;
  assignedToId: string;
  startDate: string;
  dueDate: string;
  estimatedMinutes: string;
};

const emptyDraft: ActivityDraft = {
  projectId: "",
  title: "",
  description: "",
  assignedToId: "",
  startDate: "",
  dueDate: "",
  estimatedMinutes: "",
};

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

export function ActivitiesWorkspace() {
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [members, setMembers] = useState<StaffMember[]>([]);

  const [canManage, setCanManage] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [canView, setCanView] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const [draft, setDraft] = useState<ActivityDraft>(emptyDraft);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === draft.projectId),
    [projects, draft.projectId],
  );

  const eligibleMembers = useMemo(
    () =>
      selectedProject
        ? members.filter(
            (member) => member.outputId === selectedProject.outputId,
          )
        : [],
    [members, selectedProject],
  );

  const loadActivities = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/activities", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load activities.");
      }

      const result = data as ActivitiesResponse;

      const nextProjects = result.projects ?? [];

      setActivities(result.activities ?? []);
      setProjects(nextProjects);
      setMembers(result.members ?? []);
      setCanManage(result.canManage ?? false);
      setIsAdmin(result.isAdmin ?? false);
      setCanView(result.canView ?? false);

      const requestedProjectId =
        new URLSearchParams(window.location.search).get("projectId");

      const defaultProjectId =
        nextProjects.find(
          (project) => project.id === requestedProjectId,
        )?.id ??
        nextProjects[0]?.id ??
        "";

      setDraft((current) => ({
        ...current,
        projectId: defaultProjectId,
        assignedToId: "",
      }));

      if (requestedProjectId && result.canManage) {
        const requestedProjectExists = nextProjects.some(
          (project) => project.id === requestedProjectId,
        );

        if (requestedProjectExists) {
          setFormOpen(true);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load activities.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  function updateDraft<K extends keyof ActivityDraft>(
    field: K,
    value: ActivityDraft[K],
  ) {
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === "projectId" ? { assignedToId: "" } : {}),
    }));
  }

  function openCreateForm() {
    setDraft({
      ...emptyDraft,
      projectId: projects[0]?.id ?? "",
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function closeForm() {
    setFormOpen(false);
    setDraft(emptyDraft);
  }

  async function createActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          projectId: draft.projectId,
          title: draft.title,
          description: draft.description.trim() || null,
          assignedToId: draft.assignedToId || null,
          startDate: draft.startDate || null,
          dueDate: draft.dueDate || null,
          estimatedMinutes:
            draft.estimatedMinutes.trim() === ""
              ? null
              : Number(draft.estimatedMinutes),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create activity.");
      }

      setNotice("Activity created successfully.");
      setFormOpen(false);
      setDraft(emptyDraft);

      await loadActivities();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create activity.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dashboard-content planning-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">
            Workspace / Project Delivery
          </div>

          <h1 className="page-title">Activities</h1>

          <p className="page-description">
            Organize project work, assign responsibility, and track
            planned dates and expected effort.
          </p>
        </div>

        <div className="planning-heading-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadActivities()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            Refresh
          </button>

          {canManage && (
            <button
              type="button"
              className="button-primary"
              onClick={openCreateForm}
              disabled={projects.length === 0}
              title={
                projects.length === 0
                  ? "No manageable projects are available."
                  : undefined
              }
            >
              <Plus size={15} />
              New activity
            </button>
          )}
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

      {canManage && projects.length === 0 && !loading && (
        <div className="planning-message planning-message-info">
          No manageable projects are available. An activity must belong
          to a project under an Output you administer or lead.{" "}
          <Link href="/projects" className="text-link">
            Open Projects
            <ArrowRight size={12} />
          </Link>
        </div>
      )}

      {!canManage && canView && !loading && (
        <div className="planning-message planning-message-info">
          You are viewing activities assigned to you within your active
          Output assignments. Activity creation is reserved for
          Administrators and Leads.
        </div>
      )}

      {!canView && !loading && (
        <div className="planning-message planning-message-info">
          You do not currently have an active Output assignment that
          grants access to activities.
        </div>
      )}

      {formOpen && canManage && (
        <section className="content-card planning-form-card">
          <div className="planning-form-heading">
            <div>
              <h2 className="card-title">Create activity</h2>
              <p className="card-subtitle">
                Add work to a project under an Output you manage.
              </p>
            </div>
          </div>

          <form className="planning-form" onSubmit={createActivity}>
            <div className="planning-form-grid">
              <label className="planning-field planning-field-wide">
                <span>Project</span>
                <select
                  value={draft.projectId}
                  onChange={(event) =>
                    updateDraft("projectId", event.target.value)
                  }
                  required
                >
                  <option value="">Select a project</option>

                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name} — {project.output.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="planning-field planning-field-wide">
                <span>Activity title</span>
                <input
                  value={draft.title}
                  onChange={(event) =>
                    updateDraft("title", event.target.value)
                  }
                  placeholder="e.g. Conduct community baseline survey"
                  minLength={3}
                  maxLength={180}
                  required
                />
              </label>

              <label className="planning-field planning-field-wide">
                <span>Description / expected result</span>
                <textarea
                  value={draft.description}
                  onChange={(event) =>
                    updateDraft("description", event.target.value)
                  }
                  placeholder="Describe the work and what should be delivered..."
                  rows={3}
                  maxLength={3000}
                />
              </label>

              <label className="planning-field">
                <span>Assigned employee</span>
                <select
                  value={draft.assignedToId}
                  onChange={(event) =>
                    updateDraft("assignedToId", event.target.value)
                  }
                  disabled={!selectedProject || eligibleMembers.length === 0}
                >
                  <option value="">Unassigned</option>

                  {eligibleMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>

                {selectedProject && eligibleMembers.length === 0 && (
                  <small>
                    No active Employee assignments exist for this Output.
                  </small>
                )}
              </label>

              <label className="planning-field">
                <span>Estimated duration (minutes)</span>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={draft.estimatedMinutes}
                  onChange={(event) =>
                    updateDraft("estimatedMinutes", event.target.value)
                  }
                  placeholder="e.g. 240"
                />
              </label>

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
                  min={draft.startDate || undefined}
                  onChange={(event) =>
                    updateDraft("dueDate", event.target.value)
                  }
                />
              </label>
            </div>

            <div className="planning-form-actions">
              <button
                type="button"
                className="button-secondary"
                onClick={closeForm}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="button-primary"
                disabled={
                  saving ||
                  !draft.projectId ||
                  !draft.title.trim()
                }
              >
                {saving ? (
                  <LoaderCircle size={15} className="button-spinner" />
                ) : (
                  <Plus size={15} />
                )}
                Create activity
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="planning-list-section">
        <div className="planning-list-heading">
          <div>
            <h2>
              {isAdmin
                ? "Organization activities"
                : canManage
                  ? "Activities under your Outputs"
                  : "My assigned activities"}
            </h2>
            <p>
              {isAdmin
                ? "Activities across the organization."
                : canManage
                  ? "Activities within the Outputs where you have Lead authority."
                  : "Work assigned to you within your active Output assignments."}
            </p>
          </div>

          <span className="planning-count">
            {activities.length} total
          </span>
        </div>

        {loading ? (
          <div className="planning-state">
            <LoaderCircle size={22} className="button-spinner" />
            <span>Loading activities...</span>
          </div>
        ) : activities.length === 0 ? (
          <div className="planning-empty">
            <div className="planning-empty-icon">
              <ClipboardList size={24} />
            </div>

            <h3>No activities found</h3>

            <p>
              {canManage
                ? "Create an activity under one of your manageable projects to begin organizing implementation."
                : canView
                  ? "No activities have been assigned to you yet."
                  : "Activities will appear here when you receive an active Output assignment."}
            </p>

            {canManage && projects.length > 0 && (
              <button
                type="button"
                className="button-primary"
                onClick={openCreateForm}
              >
                <Plus size={15} />
                Create first activity
              </button>
            )}

            {projects.length === 0 && !canManage && (
              <Link href="/projects" className="button-secondary">
                Open projects
                <ArrowRight size={14} />
              </Link>
            )}
          </div>
        ) : (
          <div className="planning-record-list">
            {activities.map((activity) => (
              <article className="planning-record-card" key={activity.id}>
                <div className="planning-record-main">
                  <div className="planning-record-meta">
                    <span
                      className={`planning-status ${statusClass(activity.status)}`}
                    >
                      {statusLabel(activity.status)}
                    </span>

                    <span>{activity.project.name}</span>
                  </div>

                 <h3 className="planning-record-title">
  <Link href={`/activities/${activity.id}`}>
    {activity.title}
  </Link>
</h3>

                  {activity.description && (
                    <p className="planning-record-description">
                      {activity.description}
                    </p>
                  )}

                  <div className="planning-record-details">
                    <span>
                      <strong>Output:</strong> {activity.project.output.title}
                    </span>

                    <span>
                      <strong>Priority:</strong>{" "}
                      {activity.project.output.priority.title}
                    </span>

                    <span>
                      <strong>Assigned to:</strong>{" "}
                      {activity.assignedTo?.fullName ?? "Unassigned"}
                    </span>

                    <span>
                      <strong>Dates:</strong>{" "}
                      {formatDate(activity.startDate)} –{" "}
                      {formatDate(activity.dueDate)}
                    </span>

                    {activity.estimatedMinutes !== null && (
                      <span>
                        <strong>Estimated effort:</strong>{" "}
                        {activity.estimatedMinutes} minutes
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
