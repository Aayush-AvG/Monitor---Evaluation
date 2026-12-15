"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  Plus,
  RefreshCw,
  LoaderCircle,
  Target,
  Archive,
  Pencil,
  Search,
  X,
  RotateCcw,
  ChartNoAxesCombined,
} from "lucide-react";

import "./indicators-workspace.css";

type IndicatorType = "QUANTITATIVE" | "QUALITATIVE";

type Frequency =
  | "WEEKLY"
  | "MONTHLY"
  | "QUARTERLY"
  | "SEMI_ANNUALLY"
  | "ANNUALLY"
  | "AD_HOC";

type StaffMember = {
  id: string;
  fullName: string;
  email: string;
};

type Indicator = {
  id: string;
  title: string;
  description: string | null;
  indicatorType: IndicatorType;
  unit: string;
  baselineValue: string | null;
  baselineDate: string | null;
  targetValue: string | null;
  targetDate: string | null;
  measurementFrequency: Frequency;
  dataSource: string | null;
  verificationMethod: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  output: {
    id: string;
    title: string;
    status: string;
  };
  responsibleUser: StaffMember | null;
  dataEntryUser: StaffMember | null;
  verifierUser: StaffMember | null;
};

type OutputOption = {
  id: string;
  title: string;
  priority: {
    title: string;
  };
};

type IndicatorResponse = {
  indicators: Indicator[];
  outputs: OutputOption[];
  members: StaffMember[];
  canManage: boolean;
};

type IndicatorDraft = {
  title: string;
  description: string;
  outputId: string;
  indicatorType: IndicatorType;
  unit: string;
  baselineValue: string;
  baselineDate: string;
  targetValue: string;
  targetDate: string;
  measurementFrequency: Frequency;
  dataSource: string;
  verificationMethod: string;
  responsibleUserId: string;
  dataEntryUserId: string;
  verifierUserId: string;
};

type ViewFilter = "ACTIVE" | "ARCHIVED" | "ALL";

const emptyDraft: IndicatorDraft = {
  title: "",
  description: "",
  outputId: "",
  indicatorType: "QUANTITATIVE",
  unit: "Number",
  baselineValue: "",
  baselineDate: "",
  targetValue: "",
  targetDate: "",
  measurementFrequency: "MONTHLY",
  dataSource: "",
  verificationMethod: "",
  responsibleUserId: "",
  dataEntryUserId: "",
  verifierUserId: "",
};

const frequencyLabels: Record<Frequency, string> = {
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  SEMI_ANNUALLY: "Every six months",
  ANNUALLY: "Annually",
  AD_HOC: "Ad hoc",
};

function formatDate(value: string | null) {
  if (!value) return "Not set";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function dateInputValue(value: string | null) {
  if (!value) return "";

  return new Date(value).toISOString().slice(0, 10);
}

function displayValue(value: string | null, unit: string) {
  if (value === null) return "Not set";

  return `${Number(value).toLocaleString()} ${unit}`;
}

function staffName(member: StaffMember | null) {
  return member?.fullName ?? "Unassigned";
}

export function IndicatorsWorkspace() {
  const [indicators, setIndicators] = useState<Indicator[]>([]);
  const [outputs, setOutputs] = useState<OutputOption[]>([]);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [canManage, setCanManage] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ViewFilter>("ACTIVE");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<IndicatorDraft>(emptyDraft);

  const loadIndicators = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/indicators", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load indicators.");
      }

      const result = data as IndicatorResponse;

      setIndicators(result.indicators ?? []);
      setOutputs(result.outputs ?? []);
      setMembers(result.members ?? []);
      setCanManage(result.canManage ?? false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load indicators.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIndicators();
  }, [loadIndicators]);

  function updateDraft<K extends keyof IndicatorDraft>(
    field: K,
    value: IndicatorDraft[K],
  ) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateForm() {
    setEditingId(null);
    setDraft({
      ...emptyDraft,
      outputId: outputs[0]?.id ?? "",
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function openEditForm(indicator: Indicator) {
    setEditingId(indicator.id);

    setDraft({
      title: indicator.title,
      description: indicator.description ?? "",
      outputId: indicator.output.id,
      indicatorType: indicator.indicatorType,
      unit: indicator.unit,
      baselineValue: indicator.baselineValue ?? "",
      baselineDate: dateInputValue(indicator.baselineDate),
      targetValue: indicator.targetValue ?? "",
      targetDate: dateInputValue(indicator.targetDate),
      measurementFrequency: indicator.measurementFrequency,
      dataSource: indicator.dataSource ?? "",
      verificationMethod: indicator.verificationMethod ?? "",
      responsibleUserId: indicator.responsibleUser?.id ?? "",
      dataEntryUserId: indicator.dataEntryUser?.id ?? "",
      verifierUserId: indicator.verifierUser?.id ?? "",
    });

    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setDraft(emptyDraft);
  }

  async function saveIndicator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setNotice("");

    const payload = {
      ...draft,
      description: draft.description.trim() || null,
      dataSource: draft.dataSource.trim() || null,
      verificationMethod: draft.verificationMethod.trim() || null,

      baselineValue:
        draft.baselineValue.trim() === ""
          ? null
          : Number(draft.baselineValue),

      targetValue:
        draft.targetValue.trim() === ""
          ? null
          : Number(draft.targetValue),

      baselineDate: draft.baselineDate || null,
      targetDate: draft.targetDate || null,

      responsibleUserId: draft.responsibleUserId || null,
      dataEntryUserId: draft.dataEntryUserId || null,
      verifierUserId: draft.verifierUserId || null,
    };

    try {
      const response = await fetch(
        editingId
          ? `/api/indicators/${editingId}`
          : "/api/indicators",
        {
          method: editingId ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save indicator.");
      }

      setNotice(
        editingId
          ? "Indicator updated successfully."
          : "Indicator created successfully.",
      );

      closeForm();
      await loadIndicators();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save indicator.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function setArchived(
    indicator: Indicator,
    archived: boolean,
  ) {
    const confirmed = window.confirm(
      archived
        ? `Archive "${indicator.title}"?`
        : `Restore "${indicator.title}"?`,
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/indicators/${indicator.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ archived }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to update indicator.");
      }

      setNotice(
        archived
          ? "Indicator archived."
          : "Indicator restored.",
      );

      await loadIndicators();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update indicator.",
      );
    } finally {
      setSaving(false);
    }
  }

  const activeIndicators = indicators.filter(
    (indicator) => !indicator.archivedAt,
  );

  const archivedIndicators = indicators.filter(
    (indicator) => Boolean(indicator.archivedAt),
  );

  const visibleIndicators = indicators.filter((indicator) => {
    const matchesFilter =
      filter === "ALL" ||
      (filter === "ACTIVE" && !indicator.archivedAt) ||
      (filter === "ARCHIVED" && Boolean(indicator.archivedAt));

    const query = search.trim().toLowerCase();

    const matchesSearch =
      !query ||
      indicator.title.toLowerCase().includes(query) ||
      indicator.output.title.toLowerCase().includes(query) ||
      indicator.unit.toLowerCase().includes(query);

    return matchesFilter && matchesSearch;
  });

  return (
    <div className="dashboard-content indicators-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">
            Organization / Strategy & M&E
          </div>

          <h1 className="page-title">
            Indicator Management
          </h1>

          <p className="page-description">
            Define how organizational outputs will be measured,
            monitored and verified.
          </p>
        </div>

        <div className="indicators-heading-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadIndicators()}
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
      ? "Create a priority and output before adding an indicator."
      : undefined
  }
>
  <Plus size={15} />
  New indicator
</button>
          )}
        </div>
      </section>

      <section className="indicators-summary">
        <div className="indicators-summary-card">
          <div className="indicators-summary-icon">
            <Target size={19} />
          </div>

          <div>
            <div className="indicators-summary-value">
              {indicators.length}
            </div>
            <div className="indicators-summary-label">
              Total indicators
            </div>
          </div>
        </div>

        <div className="indicators-summary-card">
          <div className="indicators-summary-icon">
            <ChartNoAxesCombined size={19} />
          </div>

          <div>
            <div className="indicators-summary-value">
              {activeIndicators.length}
            </div>
            <div className="indicators-summary-label">
              Active indicators
            </div>
          </div>
        </div>

        <div className="indicators-summary-card">
          <div className="indicators-summary-icon">
            <Archive size={19} />
          </div>

          <div>
            <div className="indicators-summary-value">
              {archivedIndicators.length}
            </div>
            <div className="indicators-summary-label">
              Archived indicators
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          className="indicators-message indicators-message-error"
          role="alert"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="indicators-message indicators-message-success"
          role="status"
        >
          {notice}
        </div>
      )}

    {canManage && outputs.length === 0 && !loading && (
  <div className="indicators-message indicators-message-info">
    <span>
      An indicator must measure an existing output. Create an
      organizational priority and output first.
    </span>

    <Link href="/strategy" className="text-link">
      Open Priorities & Outputs
    </Link>
  </div>
)}

      {formOpen && canManage && (
        <section className="content-card indicator-form-card">
          <div className="indicator-form-heading">
            <div>
              <h2 className="card-title">
                {editingId ? "Edit indicator" : "Define a new indicator"}
              </h2>

              <p className="card-subtitle">
                Set the indicator definition, baseline, target and
                assigned responsibilities.
              </p>
            </div>

            <button
              type="button"
              className="indicator-close-button"
              onClick={closeForm}
              aria-label="Close form"
            >
              <X size={18} />
            </button>
          </div>

          <form
            className="indicator-form"
            onSubmit={saveIndicator}
          >
            <div className="indicator-form-grid">
              <label className="indicator-field indicator-field-wide">
                <span>Indicator name</span>
                <input
                  value={draft.title}
                  onChange={(event) =>
                    updateDraft("title", event.target.value)
                  }
                  placeholder="e.g. Percentage of children completing primary education"
                  minLength={3}
                  maxLength={180}
                  required
                />
              </label>

              <label className="indicator-field">
                <span>Strategic output</span>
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

              <label className="indicator-field">
                <span>Indicator type</span>
                <select
                  value={draft.indicatorType}
                  onChange={(event) =>
                    updateDraft(
                      "indicatorType",
                      event.target.value as IndicatorType,
                    )
                  }
                >
                  <option value="QUANTITATIVE">Quantitative</option>
                  <option value="QUALITATIVE">Qualitative</option>
                </select>
              </label>

              <label className="indicator-field">
                <span>Measurement unit / scale</span>
                <input
                  value={draft.unit}
                  onChange={(event) =>
                    updateDraft("unit", event.target.value)
                  }
                  placeholder="e.g. %, people, schools"
                  maxLength={80}
                  required
                />
              </label>

              <label className="indicator-field">
                <span>Measurement frequency</span>
                <select
                  value={draft.measurementFrequency}
                  onChange={(event) =>
                    updateDraft(
                      "measurementFrequency",
                      event.target.value as Frequency,
                    )
                  }
                >
                  {Object.entries(frequencyLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="indicator-field indicator-field-wide">
                <span>Description</span>
                <textarea
                  value={draft.description}
                  onChange={(event) =>
                    updateDraft("description", event.target.value)
                  }
                  placeholder="Explain exactly what this indicator measures..."
                  rows={3}
                  maxLength={3000}
                />
              </label>
            </div>

            <div className="indicator-form-divider">
              <div>
                <h3>Baseline and target</h3>
                <p>
                  Record the starting point and intended result.
                </p>
              </div>
            </div>

            <div className="indicator-form-grid">
              <label className="indicator-field">
                <span>Baseline value</span>
                <input
                  type="number"
                  step="any"
                  value={draft.baselineValue}
                  onChange={(event) =>
                    updateDraft("baselineValue", event.target.value)
                  }
                  placeholder="e.g. 35"
                />
              </label>

              <label className="indicator-field">
                <span>Baseline date</span>
                <input
                  type="date"
                  value={draft.baselineDate}
                  onChange={(event) =>
                    updateDraft("baselineDate", event.target.value)
                  }
                />
              </label>

              <label className="indicator-field">
                <span>Target value</span>
                <input
                  type="number"
                  step="any"
                  value={draft.targetValue}
                  onChange={(event) =>
                    updateDraft("targetValue", event.target.value)
                  }
                  placeholder="e.g. 80"
                />
              </label>

              <label className="indicator-field">
                <span>Target date</span>
                <input
                  type="date"
                  value={draft.targetDate}
                  onChange={(event) =>
                    updateDraft("targetDate", event.target.value)
                  }
                />
              </label>
            </div>

            <div className="indicator-form-divider">
              <div>
                <h3>Data collection and verification</h3>
                <p>
                  Identify where the information comes from and how it
                  will be checked.
                </p>
              </div>
            </div>

            <div className="indicator-form-grid">
              <label className="indicator-field">
                <span>Data source</span>
                <textarea
                  value={draft.dataSource}
                  onChange={(event) =>
                    updateDraft("dataSource", event.target.value)
                  }
                  placeholder="e.g. School records, surveys..."
                  rows={3}
                  maxLength={2000}
                />
              </label>

              <label className="indicator-field">
                <span>Verification method</span>
                <textarea
                  value={draft.verificationMethod}
                  onChange={(event) =>
                    updateDraft("verificationMethod", event.target.value)
                  }
                  placeholder="e.g. Document review, field verification..."
                  rows={3}
                  maxLength={2000}
                />
              </label>
            </div>

            <div className="indicator-form-divider">
              <div>
                <h3>Assigned responsibilities</h3>
                <p>
                  All assignments must belong to this organization.
                </p>
              </div>
            </div>

            <div className="indicator-form-grid">
              <label className="indicator-field">
                <span>Responsible person</span>
                <select
                  value={draft.responsibleUserId}
                  onChange={(event) =>
                    updateDraft("responsibleUserId", event.target.value)
                  }
                >
                  <option value="">Not assigned</option>

                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="indicator-field">
                <span>Measurement recorder</span>
                <select
                  value={draft.dataEntryUserId}
                  onChange={(event) =>
                    updateDraft("dataEntryUserId", event.target.value)
                  }
                >
                  <option value="">Not assigned</option>

                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>
              </label>

              <label className="indicator-field">
                <span>Verifier</span>
                <select
                  value={draft.verifierUserId}
                  onChange={(event) =>
                    updateDraft("verifierUserId", event.target.value)
                  }
                >
                  <option value="">Not assigned</option>

                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.fullName}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="indicator-form-actions">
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
                  !draft.title.trim() ||
                  !draft.outputId ||
                  !draft.unit.trim()
                }
              >
                {saving ? (
                  <LoaderCircle
                    size={15}
                    className="button-spinner"
                  />
                ) : (
                  <Plus size={15} />
                )}

                {editingId ? "Save changes" : "Create indicator"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="indicator-list-section">
        <div className="indicator-list-toolbar">
          <div>
            <h2>Indicators</h2>
            <p>
              Manage the indicators defined for your organizational outputs.
            </p>
          </div>

          <div className="indicator-search">
            <Search size={15} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search indicators..."
              aria-label="Search indicators"
            />
          </div>
        </div>

        <div className="indicator-filter-row">
          {([
            ["ACTIVE", "Active"],
            ["ARCHIVED", "Archived"],
            ["ALL", "All"],
          ] as const).map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={`indicator-filter-button ${
                filter === value ? "active" : ""
              }`}
              onClick={() => setFilter(value)}
            >
              {label}
              <span>
                {value === "ACTIVE"
                  ? activeIndicators.length
                  : value === "ARCHIVED"
                    ? archivedIndicators.length
                    : indicators.length}
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="indicators-state">
            <LoaderCircle
              size={22}
              className="button-spinner"
            />
            <span>Loading indicators...</span>
          </div>
        ) : visibleIndicators.length === 0 ? (
          <div className="indicators-empty">
            <div className="indicators-empty-icon">
              <Target size={24} />
            </div>

            <h3>
              {search
                ? "No matching indicators"
                : filter === "ARCHIVED"
                  ? "No archived indicators"
                  : "No indicators defined yet"}
            </h3>

            <p>
              {search
                ? "Try a different search term."
                : "Create an indicator to define how an organizational output will be measured."}
            </p>

            {canManage && !search && filter !== "ARCHIVED" && (
              <button
                type="button"
                className="button-primary"
                onClick={openCreateForm}
                disabled={outputs.length === 0}
              >
                <Plus size={15} />
                Create first indicator
              </button>
            )}
          </div>
        ) : (
          <div className="indicator-list">
            {visibleIndicators.map((indicator, index) => (
              <article
                className={`indicator-card ${
                  indicator.archivedAt ? "indicator-card-archived" : ""
                }`}
                key={indicator.id}
              >
                <div className="indicator-card-top">
                  <div className="indicator-card-number">
                    {String(index + 1).padStart(2, "0")}
                  </div>

                  <div className="indicator-card-heading">
                    <div className="indicator-card-meta">
                      <span
                        className={`indicator-status ${
                          indicator.archivedAt ? "archived" : "active"
                        }`}
                      >
                        {indicator.archivedAt ? "Archived" : "Active"}
                      </span>

                      <span>
                        {indicator.indicatorType === "QUANTITATIVE"
                          ? "Quantitative"
                          : "Qualitative"}
                      </span>

                      <span>
                        {frequencyLabels[indicator.measurementFrequency]}
                      </span>
                    </div>

                    <h3>{indicator.title}</h3>

                    {indicator.description && (
                      <p className="indicator-description">
                        {indicator.description}
                      </p>
                    )}

                    <div className="indicator-output-link">
                      <span>Strategic output</span>
                      <strong>{indicator.output.title}</strong>
                    </div>
                  </div>

                  {canManage && (
                    <div className="indicator-card-actions">
                      {!indicator.archivedAt && (
                        <>
                          <button
                            type="button"
                            className="indicator-icon-action"
                            onClick={() => openEditForm(indicator)}
                            title="Edit indicator"
                            aria-label={`Edit ${indicator.title}`}
                            disabled={saving}
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            className="indicator-icon-action"
                            onClick={() =>
                              void setArchived(indicator, true)
                            }
                            title="Archive indicator"
                            aria-label={`Archive ${indicator.title}`}
                            disabled={saving}
                          >
                            <Archive size={15} />
                          </button>
                        </>
                      )}

                      {indicator.archivedAt && (
                        <button
                          type="button"
                          className="indicator-icon-action"
                          onClick={() =>
                            void setArchived(indicator, false)
                          }
                          title="Restore indicator"
                          aria-label={`Restore ${indicator.title}`}
                          disabled={saving}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="indicator-data-grid">
                  <div className="indicator-data-item">
                    <span>Measurement unit</span>
                    <strong>{indicator.unit}</strong>
                  </div>

                  <div className="indicator-data-item">
                    <span>Baseline</span>
                    <strong>
                      {displayValue(
                        indicator.baselineValue,
                        indicator.unit,
                      )}
                    </strong>
                    <small>
                      {formatDate(indicator.baselineDate)}
                    </small>
                  </div>

                  <div className="indicator-data-item">
                    <span>Target</span>
                    <strong>
                      {displayValue(
                        indicator.targetValue,
                        indicator.unit,
                      )}
                    </strong>
                    <small>
                      {formatDate(indicator.targetDate)}
                    </small>
                  </div>
                </div>

                <div className="indicator-responsibility-grid">
                  <div>
                    <span>Responsible</span>
                    <strong>
                      {staffName(indicator.responsibleUser)}
                    </strong>
                  </div>

                  <div>
                    <span>Records measurements</span>
                    <strong>
                      {staffName(indicator.dataEntryUser)}
                    </strong>
                  </div>

                  <div>
                    <span>Verifies data</span>
                    <strong>
                      {staffName(indicator.verifierUser)}
                    </strong>
                  </div>
                </div>

                {(indicator.dataSource || indicator.verificationMethod) && (
                  <div className="indicator-methods">
                    {indicator.dataSource && (
                      <div>
                        <span>Data source</span>
                        <p>{indicator.dataSource}</p>
                      </div>
                    )}

                    {indicator.verificationMethod && (
                      <div>
                        <span>Verification method</span>
                        <p>{indicator.verificationMethod}</p>
                      </div>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}