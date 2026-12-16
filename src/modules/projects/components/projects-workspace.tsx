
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

import "@/modules/planning/components/planning-workspace.css";

type OutputOption = {
  id: string;
  title: string;
  priority: {
    id: string;
    title: string;
  };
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
  canManage: boolean;
};

type ProjectDraft = {
   outputId: string;
  name: string;
  code: string;
  description: string;
  startDate: string;
  endDate: string;
  districtIds: string[];
};

const emptyDraft: ProjectDraft = {
  outputId: "",
  name: "",
  code: "",
  description: "",
  startDate: "",
  endDate: "",
  districtIds: []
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

export function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [outputs, setOutputs] = useState<OutputOption[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
const [districtSearch, setDistrictSearch] = useState("");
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
      setCanManage(result.canManage ?? false);

      const requestedOutputId =
        new URLSearchParams(window.location.search).get("outputId");

      const defaultOutputId =
        result.outputs.find((output) => output.id === requestedOutputId)?.id ??
        result.outputs[0]?.id ??
        "";

      setDraft((current) => ({
        ...current,
        outputId: defaultOutputId,
      }));

      if (requestedOutputId) {
        setFormOpen(true);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load projects.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  function toggleDistrict(districtId: string) {
  setDraft((current) => ({
    ...current,
    districtIds: current.districtIds.includes(districtId)
      ? current.districtIds.filter((id) => id !== districtId)
      : [...current.districtIds, districtId],
  }));
}

function selectProvinceDistricts(province: ProvinceOption) {
  const provinceDistrictIds = province.districts
    .filter((district) =>
      district.name.toLowerCase().includes(districtSearch.toLowerCase()),
    )
    .map((district) => district.id);

  setDraft((current) => {
    const allSelected = provinceDistrictIds.every((id) =>
      current.districtIds.includes(id),
    );

    return {
      ...current,
      districtIds: allSelected
        ? current.districtIds.filter(
            (id) => !provinceDistrictIds.includes(id),
          )
        : [
            ...new Set([
              ...current.districtIds,
              ...provinceDistrictIds,
            ]),
          ],
    };
  });
}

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

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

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
  ...draft,
  code: draft.code.trim() || null,
  description: draft.description.trim() || null,
  startDate: draft.startDate || null,
  endDate: draft.endDate || null,
}),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create project.");
      }

      setNotice("Project created successfully.");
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
          <div className="eyebrow">
            Workspace / Project Delivery
          </div>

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
                  ? "Create an output before creating a project."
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
          A project must contribute to an output. Create an organizational
          priority and at least one output first.{" "}
          <Link href="/strategy" className="text-link">
            Open Priorities & Outputs
            <ArrowRight size={12} />
          </Link>
        </div>
      )}

      {!canManage && !loading && (
        <div className="planning-message planning-message-info">
          Project creation is currently restricted to organization
          administrators. Output-level lead permissions are part of the
          upcoming access-control batch.
        </div>
      )}

      {formOpen && canManage && (
        <section className="content-card planning-form-card">
          <div className="planning-form-heading">
            <div>
              <h2 className="card-title">Create project</h2>
              <p className="card-subtitle">
                Connect this project to the output it will help deliver.
              </p>
            </div>
          </div>

          <form className="planning-form" onSubmit={createProject}>
            <div className="planning-form-grid">
              <label className="planning-field planning-field-wide">
                <span>Contributing output</span>
                <select
                  value={draft.outputId}
                  onChange={(event) =>
                    updateDraft("outputId", event.target.value)
                  }
                  required
                >
                  <option value="">Select an output</option>

                  {outputs.map((output) => (
                    <option key={output.id} value={output.id}>
                      {output.priority.title} — {output.title}
                    </option>
                  ))}
                </select>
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

              <label className="planning-field">
                <span>Project code (optional)</span>
                <input
                  value={draft.code}
                  onChange={(event) =>
                    updateDraft("code", event.target.value)
                  }
                  placeholder="e.g. PRJ-2027-001"
                  maxLength={50}
                />
              </label>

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

              <div className="planning-field planning-field-wide">
  <span>Project coverage districts</span>

  <p className="planning-field-hint">
    Select every district where this project will operate.
  </p>

  <input
    type="search"
    value={districtSearch}
    onChange={(event) => setDistrictSearch(event.target.value)}
    placeholder="Search districts..."
    aria-label="Search districts"
  />

  <div className="project-district-summary">
    <strong>{draft.districtIds.length} selected</strong>

    {draft.districtIds.length > 0 && (
      <button
        type="button"
        className="text-link"
        onClick={() =>
          setDraft((current) => ({
            ...current,
            districtIds: [],
          }))
        }
      >
        Clear selection
      </button>
    )}
  </div>

  <div className="project-district-list">
    {provinces.map((province) => {
      const visibleDistricts = province.districts.filter((district) =>
        district.name
          .toLowerCase()
          .includes(districtSearch.trim().toLowerCase()),
      );

      if (visibleDistricts.length === 0) return null;

      const allSelected = visibleDistricts.every((district) =>
        draft.districtIds.includes(district.id),
      );

      return (
        <section
          className="project-district-province"
          key={province.id}
        >
          <div className="project-district-province-heading">
            <strong>{province.name}</strong>

            <button
              type="button"
              className="text-link"
              onClick={() => selectProvinceDistricts(province)}
            >
              {allSelected ? "Deselect visible" : "Select visible"}
            </button>
          </div>

          <div className="project-district-options">
            {visibleDistricts.map((district) => (
              <label
                className="project-district-option"
                key={district.id}
              >
                <input
                  type="checkbox"
                  checked={draft.districtIds.includes(district.id)}
                  onChange={() => toggleDistrict(district.id)}
                />

                <span>{district.name}</span>
              </label>
            ))}
          </div>
        </section>
      );
    })}

    {provinces.every((province) =>
      province.districts.every(
        (district) =>
          !district.name
            .toLowerCase()
            .includes(districtSearch.trim().toLowerCase()),
      ),
    ) && (
      <p className="planning-field-hint">
        No matching districts found.
      </p>
    )}
  </div>
</div>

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
                <span>End date</span>
                <input
                  type="date"
                  value={draft.endDate}
                  onChange={(event) =>
                    updateDraft("endDate", event.target.value)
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
  !draft.name.trim() ||
  !draft.outputId ||
  draft.districtIds.length === 0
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
            <h2>Organization projects</h2>
            <p>Each project is connected to one strategic output.</p>
          </div>

          <span className="planning-count">
            {projects.length} total
          </span>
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

            <h3>No projects created yet</h3>

            <p>
              Start by defining a project that contributes to an
              organizational output.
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
                    <span className={`planning-status ${statusClass(project.status)}`}>
                      {statusLabel(project.status)}
                    </span>

                    <span>
                      {project.code || "No project code"}
                    </span>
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
    <strong>Priority:</strong> {project.output.priority.title}
  </span>
  <span>
    <strong>Activities:</strong> {project._count.activities}
  </span>
  <span>
    <strong>Dates:</strong> {formatDate(project.startDate)} –{" "}
    {formatDate(project.endDate)}
  </span>
<span>
  <strong>Coverage:</strong>{" "}
  {project.districts.length > 0
    ? project.districts
        .map((item) => item.district.name)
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
    Overview
    <ArrowRight size={14} />
  </Link>

  <Link
    href={`/activities?projectId=${encodeURIComponent(project.id)}`}
    className="button-secondary"
  >
    Activities
    <ArrowRight size={14} />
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
