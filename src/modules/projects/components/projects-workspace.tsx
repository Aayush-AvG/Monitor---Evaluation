
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import Link from "next/link";
import {
  ArrowRight,
  FolderKanban,
  LoaderCircle,
  Plus,
  RefreshCw,
} from "lucide-react";

import { ProjectLocationSelector } from "./project-location-selector";
import "@/modules/planning/components/planning-workspace.css";

type OutputOption = {
  id: string;
  title: string;
  priority: {
    id: string;
    title: string;
  };
};

type StaffOption = {
  id: string;
  fullName: string;
  email: string;
};

type ProvinceOption = {
  id: string;
  name: string;
  districts: {
    id: string;
    name: string;
  }[];
};

type ProjectDistrict = {
  district: {
    id: string;
    name: string;
    province: {
      id: string;
      name: string;
    };
  };
};

type Project = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  status: string;
  startDate: string | null;
  endDate: string | null;
  budgetAmount: string | number | null;
  budgetCurrency: string;
  createdAt: string;
  districts: ProjectDistrict[];
  output: OutputOption;
  _count: {
    activities: number;
  };
};

type ProjectsResponse = {
   projects: Project[];
  outputs: OutputOption[];
  provinces: ProvinceOption[];
  members: StaffOption[];
  canManage: boolean;
  isAdmin: boolean;

};

type ProjectDraft = {
  outputId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  budgetAmount: string;
  budgetCurrency: "NPR" | "USD" | "INR";
  provinceIds: string[];
  districtIds: string[];
    leadIds: string[];
  employeeIds: string[];
};

const emptyDraft: ProjectDraft = {
  outputId: "",
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  budgetAmount: "",
  budgetCurrency: "NPR",
  provinceIds: [],
  districtIds: [],
    leadIds: [],
  employeeIds: [],
};

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatMoney(
  amount: string | number | null,
  currency: string,
) {
  if (amount === null || amount === "") return "Not set";

  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function statusLabel(value: string) {
  return value.replaceAll("_", " ").toLowerCase();
}

function statusClass(value: string) {
  switch (value) {
    case "ACTIVE":
      return "planning-status-active";
    case "COMPLETED":
      return "planning-status-completed";
    case "ON_HOLD":
      return "planning-status-hold";
    case "CANCELLED":
      return "planning-status-cancelled";
    default:
      return "planning-status-planning";
  }
}

function previewCode(name: string) {
  const value = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);

  return value || "PROJECT";
}

export function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [outputs, setOutputs] = useState<OutputOption[]>([]);
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [canManage, setCanManage] = useState(false);
const [members, setMembers] = useState<StaffOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const [draft, setDraft] = useState<ProjectDraft>(emptyDraft);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

const loadProjects = useCallback(async () => {
  setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/projects", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load projects.");
      }

    const result = data as ProjectsResponse;

setProjects(result.projects ?? []);
setOutputs(result.outputs ?? []);
setProvinces(result.provinces ?? []);
setMembers(result.members ?? []);
setCanManage(result.canManage ?? false);

      const requestedOutputId =
        new URLSearchParams(window.location.search).get("outputId");

      const defaultOutputId =
        result.outputs.find((item) => item.id === requestedOutputId)?.id ??
        result.outputs[0]?.id ??
        "";

      setDraft((current) => ({
        ...current,
        outputId: current.outputId || defaultOutputId,
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load projects.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  function updateDraft<K extends keyof ProjectDraft>(
    field: K,
    value: ProjectDraft[K],
  ) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateForm() {
    setDraft({
      ...emptyDraft,
      outputId: outputs[0]?.id ?? "",
    });

    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function closeForm() {
    setFormOpen(false);
    setDraft(emptyDraft);
  }

  function updateProvinces(ids: string[]) {
    const validDistrictIds = new Set(
      provinces
        .filter((province) => ids.includes(province.id))
        .flatMap((province) =>
          province.districts.map((district) => district.id),
        ),
    );

    setDraft((current) => ({
      ...current,
      provinceIds: ids,
      districtIds: current.districtIds.filter((id) =>
        validDistrictIds.has(id),
      ),
    }));
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const selectedProvinceIds = new Set(draft.provinceIds);

    const validDistrictIds = new Set(
      provinces
        .filter((province) => selectedProvinceIds.has(province.id))
        .flatMap((province) =>
          province.districts.map((district) => district.id),
        ),
    );

    const districtIds = [...new Set(draft.districtIds)];

    if (draft.provinceIds.length === 0) {
      setError("Select at least one project province.");
      return;
    }

    if (districtIds.length === 0) {
      setError("Select at least one project district.");
      return;
    }

    if (districtIds.some((id) => !validDistrictIds.has(id))) {
      setError(
        "One or more selected districts do not belong to your selected provinces.",
      );
      return;
    }

    if (draft.endDate && !draft.startDate) {
      setError("Select a start date before setting an end date.");
      return;
    }

    if (
      draft.startDate &&
      draft.endDate &&
      draft.endDate < draft.startDate
    ) {
      setError("The end date cannot be before the start date.");
      return;
    }

    if (
      draft.budgetAmount.trim() &&
      (
        !Number.isFinite(Number(draft.budgetAmount)) ||
        Number(draft.budgetAmount) < 0
      )
    ) {
      setError("Enter a valid non-negative budget amount.");
      return;
    }
if (draft.leadIds.length === 0) {
  setError("Assign at least one Project Lead.");
  return;
}

if (draft.leadIds.some((id) => draft.employeeIds.includes(id))) {
  setError("A person cannot be both a Lead and an Employee on the same Project.");
  return;
}
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          outputId: draft.outputId,
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          startDate: draft.startDate || null,
          endDate: draft.endDate || null,
          budgetAmount: draft.budgetAmount.trim() || null,
          budgetCurrency: draft.budgetCurrency,
          districtIds,
          leadIds: draft.leadIds,
employeeIds: draft.employeeIds,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to create the project.",
        );
      }

      setNotice(
        `Project created successfully. Generated code: ${data.project.code}`,
      );

      setFormOpen(false);
      setDraft(emptyDraft);

      await loadProjects();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create project.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dashboard-content planning-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">Workspace / Project Delivery</div>
          <h1 className="page-title">Projects</h1>
          <p className="page-description">
            Organize implementation projects under the outputs they
            contribute to.
          </p>
        </div>

        <div className="planning-heading-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadProjects()}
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
              disabled={outputs.length === 0}
              title={
                outputs.length === 0
                  ? "You need an active Output you can lead first."
                  : undefined
              }
            >
              <Plus size={15} />
              New project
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

      {canManage && outputs.length === 0 && !loading && (
        <div className="planning-message planning-message-info">
          There are no active Outputs available for project creation. Create
          an Output or assign yourself as its Lead first.{" "}
          <Link href="/strategy" className="text-link">
            Open Priorities & Outputs <ArrowRight size={12} />
          </Link>
        </div>
      )}

      {!canManage && !loading && (
        <div className="planning-message planning-message-info">
        You can view Projects where you are assigned as a Lead or Employee.
Project creation is restricted to Admins.
        </div>
      )}

      {formOpen && canManage && (
        <section className="content-card planning-form-card">
          <div className="planning-form-heading">
            <div>
              <h2 className="card-title">Create project</h2>
              <p className="card-subtitle">
                Define its strategic connection, budget, dates and geographic
                coverage.
              </p>
            </div>
          </div>

          <form className="planning-form" onSubmit={createProject}>
            <div className="planning-form-grid">
              <label className="planning-field planning-field-wide">
                <span>Contributing Output</span>
                <select
                  value={draft.outputId}
                  onChange={(event) =>
                    updateDraft("outputId", event.target.value)
                  }
                  required
                >
                  <option value="">Select an Output</option>
                  {outputs.map((output) => (
                    <option key={output.id} value={output.id}>
                      {output.priority.title} — {output.title}
                    </option>
                  ))}
                </select>

              </label>

              <label className="planning-field">
  <span>Project Leads (required)</span>
  <select
    multiple
    size={Math.min(Math.max(members.length, 3), 6)}
    value={draft.leadIds}
    onChange={(event) => {
      const leadIds = Array.from(
        event.currentTarget.selectedOptions,
        (option) => option.value,
      );

      setDraft((current) => ({
        ...current,
        leadIds,
        employeeIds: current.employeeIds.filter(
          (id) => !leadIds.includes(id),
        ),
      }));
    }}
    required
  >
    {members.map((member) => (
      <option key={member.id} value={member.id}>
        {member.fullName} — {member.email}
      </option>
    ))}
  </select>
  <p className="planning-field-hint">
    Select one or more Leads responsible for this Project.
  </p>
</label>

<label className="planning-field">
  <span>Project Employees (optional)</span>
  <select
    multiple
    size={Math.min(Math.max(members.length, 3), 6)}
    value={draft.employeeIds}
    onChange={(event) => {
      const employeeIds = Array.from(
        event.currentTarget.selectedOptions,
        (option) => option.value,
      );

      setDraft((current) => ({
        ...current,
        employeeIds,
        leadIds: current.leadIds.filter(
          (id) => !employeeIds.includes(id),
        ),
      }));
    }}
  >
    {members
      .filter((member) => !draft.leadIds.includes(member.id))
      .map((member) => (
        <option key={member.id} value={member.id}>
          {member.fullName} — {member.email}
        </option>
      ))}
  </select>
  <p className="planning-field-hint">
    Employees can be added now or later.
  </p>
</label>

              <label className="planning-field">
                <span>Project name</span>
                <input
                  value={draft.name}
                  onChange={(event) =>
                    updateDraft("name", event.target.value)
                  }
                  placeholder="e.g. Community Learning Support"
                  minLength={3}
                  maxLength={180}
                  required
                />
              </label>

              <div className="planning-field">
                <span>Generated project code</span>
                <div className="project-code-preview">
                  {previewCode(draft.name)}
                </div>
                <p className="planning-field-hint">
                  Generated automatically when the project is saved. A
                  number is added if the code already exists.
                </p>
              </div>

              <label className="planning-field planning-field-wide">
                <span>Description</span>
                <textarea
                  value={draft.description}
                  onChange={(event) =>
                    updateDraft("description", event.target.value)
                  }
                  placeholder="Describe the project's scope and intended contribution..."
                  rows={3}
                  maxLength={3000}
                />
              </label>

              <label className="planning-field">
                <span>Budget amount</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.budgetAmount}
                  onChange={(event) =>
                    updateDraft("budgetAmount", event.target.value)
                  }
                  placeholder="e.g. 250000"
                />
              </label>

              <label className="planning-field">
                <span>Budget currency</span>
                <select
                  value={draft.budgetCurrency}
                  onChange={(event) =>
                    updateDraft(
                      "budgetCurrency",
                      event.target.value as ProjectDraft["budgetCurrency"],
                    )
                  }
                >
                  <option value="NPR">NPR — Nepalese Rupee</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="INR">INR — Indian Rupee</option>
                </select>
              </label>

              <label className="planning-field">
                <span>Start date</span>
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(event) => {
                    const startDate = event.target.value;

                    setDraft((current) => ({
                      ...current,
                      startDate,
                      endDate:
                        current.endDate && current.endDate < startDate
                          ? ""
                          : current.endDate,
                    }));
                  }}
                />
              </label>

              <label className="planning-field">
                <span>End date</span>
                <input
                  type="date"
                  value={draft.endDate}
                  min={draft.startDate || undefined}
                  disabled={!draft.startDate}
                  onChange={(event) =>
                    updateDraft("endDate", event.target.value)
                  }
                />
                {!draft.startDate && (
                  <p className="planning-field-hint">
                    Select the start date first.
                  </p>
                )}
              </label>

              <div className="planning-field planning-field-wide">
                <ProjectLocationSelector
                  provinces={provinces}
                  selectedProvinceIds={draft.provinceIds}
                  selectedDistrictIds={draft.districtIds}
                  onProvincesChange={updateProvinces}
                  onDistrictsChange={(ids) =>
                    updateDraft("districtIds", ids)
                  }
                />
              </div>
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
                  !draft.name.trim() ||
                  !draft.outputId ||
                  draft.provinceIds.length === 0 ||
                  draft.districtIds.length === 0 ||
                  draft.leadIds.length === 0 
                }
              >
                {saving ? (
                  <LoaderCircle size={15} className="button-spinner" />
                ) : (
                  <Plus size={15} />
                )}
                Create project
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="planning-list-section">
        <div className="planning-list-heading">
          <div>
            <h2>Projects</h2>
            <p>Projects connected to your accessible Outputs.</p>
          </div>
          <span className="planning-count">{projects.length} total</span>
        </div>

        {loading ? (
          <div className="planning-state">
            <LoaderCircle size={22} className="button-spinner" />
            <span>Loading projects...</span>
          </div>
        ) : projects.length === 0 ? (
          <div className="planning-empty">
            <div className="planning-empty-icon">
              <FolderKanban size={24} />
            </div>
            <h3>No projects found</h3>
            <p>
             Projects will appear here once you have been assigned to them.
            </p>

            {canManage && outputs.length > 0 && (
              <button
                type="button"
                className="button-primary"
                onClick={openCreateForm}
              >
                <Plus size={15} />
                Create first project
              </button>
            )}
          </div>
        ) : (
          <div className="planning-record-list">
            {projects.map((project) => (
              <article className="planning-record-card" key={project.id}>
                <div className="planning-record-main">
                  <div className="planning-record-meta">
                    <span
                      className={`planning-status ${statusClass(project.status)}`}
                    >
                      {statusLabel(project.status)}
                    </span>
                    <span>{project.code || "No project code"}</span>
                  </div>

                  <h3 className="planning-record-title">
                    {project.name}
                  </h3>

                  {project.description && (
                    <p className="planning-record-description">
                      {project.description}
                    </p>
                  )}

                  <div className="planning-record-details">
                    <span>
                      <strong>Output:</strong> {project.output.title}
                    </span>
                    <span>
                      <strong>Priority:</strong>{" "}
                      {project.output.priority.title}
                    </span>
                    <span>
                      <strong>Activities:</strong>{" "}
                      {project._count.activities}
                    </span>
                    <span>
                      <strong>Dates:</strong>{" "}
                      {formatDate(project.startDate)} –{" "}
                      {formatDate(project.endDate)}
                    </span>
                    <span>
                      <strong>Budget:</strong>{" "}
                      {formatMoney(
                        project.budgetAmount,
                        project.budgetCurrency,
                      )}
                    </span>
                    <span>
                      <strong>Coverage:</strong>{" "}
                      {project.districts.length > 0
                        ? project.districts
                            .map(
                              (item) =>
                                `${item.district.province.name} / ${item.district.name}`,
                            )
                            .join(", ")
                        : "No districts assigned"}
                    </span>
                  </div>
                </div>

                <div className="planning-record-actions">
                  <Link
                    href={`/projects/${encodeURIComponent(project.id)}`}
                    className="button-primary"
                  >
                    Overview <ArrowRight size={14} />
                  </Link>

                  <Link
                    href={`/activities?projectId=${encodeURIComponent(project.id)}`}
                    className="button-secondary"
                  >
                    Activities <ArrowRight size={14} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
