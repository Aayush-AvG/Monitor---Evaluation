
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
  FolderKanban,
  LoaderCircle,
  Plus,
  RefreshCw,
  X,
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

type DistrictOption = {
  id: string;
  name: string;
};

type ProvinceOption = {
  id: string;
  name: string;
  districts: DistrictOption[];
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
  budgetAmount?: string | number | null;
  budgetCurrency?: string | null;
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

type ProjectLocation = {
  provinceId: string;
  districtId: string;
};

type ProjectDraft = {
  outputId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  budgetAmount: string;
  budgetCurrency: string;
  locations: ProjectLocation[];
};

const PROVINCE_ORDER = [
  "Koshi",
  "Madhesh",
  "Bagmati",
  "Gandaki",
  "Lumbini",
  "Karnali",
  "Sudurpashchim",
];

const emptyLocation: ProjectLocation = {
  provinceId: "",
  districtId: "",
};

const emptyDraft: ProjectDraft = {
  outputId: "",
  name: "",
  description: "",
  startDate: "",
  endDate: "",
  budgetAmount: "",
  budgetCurrency: "NPR",
  locations: [{ ...emptyLocation }],
};

function provinceNumber(name: string) {
  return PROVINCE_ORDER.indexOf(name) + 1;
}

function provinceDisplayName(name: string) {
  return `${name} Pradesh`;
}

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatBudget(
  amount: string | number | null | undefined,
  currency: string | null | undefined,
) {
  if (amount === null || amount === undefined || amount === "") {
    return "Not set";
  }

  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) return "Not set";

  return `${currency || "NPR"} ${new Intl.NumberFormat("en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numericAmount)}`;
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

function ProvinceCombobox({
  provinces,
  value,
  onChange,
  index,
}: {
  provinces: ProvinceOption[];
  value: string;
  onChange: (id: string) => void;
  index: number;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selected = provinces.find((item) => item.id === value);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const numeric = /^\d+$/.test(normalized)
      ? Number(normalized)
      : null;

    return [...provinces]
      .sort(
        (a, b) =>
          provinceNumber(a.name) - provinceNumber(b.name),
      )
      .filter((province) => {
        const number = provinceNumber(province.name);

        if (numeric !== null) {
          return number === numeric;
        }

        if (!normalized) return true;

        return (
          province.name.toLowerCase().includes(normalized) ||
          provinceDisplayName(province.name)
            .toLowerCase()
            .includes(normalized)
        );
      });
  }, [provinces, query]);

  return (
    <div className="province-combobox">
      <label className="planning-field">
        <span>Province {index + 1}</span>

        <input
          type="text"
          value={
            open
              ? query
              : selected
                ? provinceDisplayName(selected.name)
                : query
          }
          placeholder="Type province name or number..."
          autoComplete="off"
          onFocus={() => {
            setQuery("");
            setOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 150);
          }}
          aria-expanded={open}
          aria-autocomplete="list"
        />
      </label>

      {open && (
        <div className="province-suggestions" role="listbox">
          {filtered.length > 0 ? (
            filtered.map((province) => (
              <button
                type="button"
                key={province.id}
                role="option"
                aria-selected={province.id === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(province.id);
                  setQuery("");
                  setOpen(false);
                }}
              >
                <span className="province-suggestion-number">
                  {provinceNumber(province.name)}
                </span>
                <span>{provinceDisplayName(province.name)}</span>
              </button>
            ))
          ) : (
            <p className="province-no-results">
              No matching province found.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ProjectsWorkspace() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [outputs, setOutputs] = useState<OutputOption[]>([]);
  const [provinces, setProvinces] = useState<ProvinceOption[]>([]);
  const [canManage, setCanManage] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const [draft, setDraft] = useState<ProjectDraft>({
    ...emptyDraft,
    locations: [{ ...emptyLocation }],
  });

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
        result.outputs.find(
          (output) => output.id === requestedOutputId,
        )?.id ??
        result.outputs[0]?.id ??
        "";

      setDraft((current) => ({
        ...current,
        outputId: defaultOutputId,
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

  function updateLocation(
    index: number,
    field: keyof ProjectLocation,
    value: string,
  ) {
    setDraft((current) => ({
      ...current,
      locations: current.locations.map((location, locationIndex) => {
        if (locationIndex !== index) return location;

        if (field === "provinceId") {
          return {
            provinceId: value,
            districtId: "",
          };
        }

        return {
          ...location,
          districtId: value,
        };
      }),
    }));
  }

  function addLocation() {
    setDraft((current) => ({
      ...current,
      locations: [
        ...current.locations,
        { ...emptyLocation },
      ],
    }));
  }

  function removeLocation(index: number) {
    setDraft((current) => ({
      ...current,
      locations:
        current.locations.length === 1
          ? [{ ...emptyLocation }]
          : current.locations.filter(
              (_, locationIndex) => locationIndex !== index,
            ),
    }));
  }

  function openCreateForm() {
    setDraft({
      ...emptyDraft,
      outputId: outputs[0]?.id ?? "",
      locations: [{ ...emptyLocation }],
    });

    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function closeForm() {
    setFormOpen(false);
    setDraft({
      ...emptyDraft,
      locations: [{ ...emptyLocation }],
    });
  }

  const selectedDistrictIds = draft.locations
    .map((location) => location.districtId)
    .filter(Boolean);

  const locationsValid =
    draft.locations.length > 0 &&
    draft.locations.every(
      (location) =>
        location.provinceId !== "" &&
        location.districtId !== "",
    ) &&
    new Set(selectedDistrictIds).size === selectedDistrictIds.length;

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!draft.startDate && draft.endDate) {
      setError("Choose a start date before selecting an end date.");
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

    if (!locationsValid) {
      setError("Select a province and district for every location row.");
      return;
    }

    if (
      draft.budgetAmount.trim() !== "" &&
      (!Number.isFinite(Number(draft.budgetAmount)) ||
        Number(draft.budgetAmount) < 0)
    ) {
      setError("Enter a valid non-negative project budget.");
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
          budgetAmount:
            draft.budgetAmount.trim() === ""
              ? null
              : draft.budgetAmount.trim(),
          budgetCurrency: draft.budgetCurrency,
          districtIds: selectedDistrictIds,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create project.");
      }

      setNotice("Project created successfully.");
      setFormOpen(false);

      setDraft({
        ...emptyDraft,
        locations: [{ ...emptyLocation }],
      });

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

      {provinces.length === 0 && !loading && (
        <div className="planning-message planning-message-info">
          Province and district reference data is not available yet.
          Run the geography seed script and refresh this page.
        </div>
      )}

      {canManage && outputs.length === 0 && !loading && (
        <div className="planning-message planning-message-info">
          A project must contribute to an output. Create an organizational
          priority and at least one output first.{" "}
          <Link href="/strategy" className="text-link">
            Open Priorities & Outputs <ArrowRight size={12} />
          </Link>
        </div>
      )}

      {!canManage && !loading && (
        <div className="planning-message planning-message-info">
          Project creation is currently restricted to organization
          administrators. Output-level Lead permissions still need to be
          enabled in the project API.
        </div>
      )}

      {formOpen && canManage && (
        <section className="content-card planning-form-card">
          <div className="planning-form-heading">
            <div>
              <h2 className="card-title">Create project</h2>
              <p className="card-subtitle">
                Connect this project to its contributing output and
                operating locations.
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

              <label className="planning-field planning-field-wide">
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
                <small className="planning-field-hint">
                  The project code will be generated automatically from
                  this name.
                </small>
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

              <label className="planning-field">
                <span>Project budget</span>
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
                <span>Currency</span>
                <select
                  value={draft.budgetCurrency}
                  onChange={(event) =>
                    updateDraft("budgetCurrency", event.target.value)
                  }
                >
                  <option value="NPR">NPR — Nepalese Rupee</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="INR">INR — Indian Rupee</option>
                </select>
              </label>

              <div className="planning-field planning-field-wide project-locations-section">
                <div className="project-location-heading">
                  <div>
                    <span>Project locations</span>
                    <p className="planning-field-hint">
                      Select the provinces and districts where this
                      project will operate.
                    </p>
                  </div>
                </div>

                <div className="project-location-list">
                  {draft.locations.map((location, index) => {
                    const province = provinces.find(
                      (item) => item.id === location.provinceId,
                    );

                    return (
                      <div
                        className="project-location-row"
                        key={`location-${index}`}
                      >
                        <ProvinceCombobox
                          provinces={provinces}
                          value={location.provinceId}
                          index={index}
                          onChange={(provinceId) =>
                            updateLocation(index, "provinceId", provinceId)
                          }
                        />

                        <label className="planning-field">
                          <span>District</span>
                          <select
                            value={location.districtId}
                            onChange={(event) =>
                              updateLocation(
                                index,
                                "districtId",
                                event.target.value,
                              )
                            }
                            disabled={!province}
                            required
                          >
                            <option value="">
                              {province
                                ? "Select a district"
                                : "Select a province first"}
                            </option>
                            {province?.districts.map((district) => (
                              <option
                                key={district.id}
                                value={district.id}
                              >
                                {district.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <button
                          type="button"
                          className="project-remove-location"
                          onClick={() => removeLocation(index)}
                          disabled={
                            draft.locations.length === 1 && !location.provinceId && !location.districtId
                          }
                          aria-label={`Remove location ${index + 1}`}
                          title="Remove location"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  className="project-add-location"
                  onClick={addLocation}
                >
                  <Plus size={16} />
                  Add another location
                </button>

                {selectedDistrictIds.length > 0 && (
                  <p className="project-location-selection-count">
                    {selectedDistrictIds.length} district
                    {selectedDistrictIds.length === 1 ? "" : "s"} selected
                  </p>
                )}
              </div>

              <label className="planning-field">
                <span>Start date</span>
                <input
                  type="date"
                  value={draft.startDate}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDraft((current) => ({
                      ...current,
                      startDate: value,
                      endDate:
                        current.endDate && value && current.endDate < value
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
                  <small className="planning-field-hint">
                    Select a start date first.
                  </small>
                )}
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
                  !locationsValid ||
                  provinces.length === 0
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
                      <strong>Budget:</strong>{" "}
                      {formatBudget(
                        project.budgetAmount,
                        project.budgetCurrency,
                      )}
                    </span>
                    <span>
                      <strong>Dates:</strong>{" "}
                      {formatDate(project.startDate)} –{" "}
                      {formatDate(project.endDate)}
                    </span>
                    <span>
                      <strong>Coverage:</strong>{" "}
                      {project.districts.length > 0
                        ? project.districts
                            .map(
                              (item) =>
                                `${item.district.province.name} — ${item.district.name}`,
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
