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
  Target,
  Layers3,
  LoaderCircle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  FolderKanban,
} from "lucide-react";
import { OutputAssignmentManager } from "./output-assignment-manager";
import "./strategy-workspace.css";

type StrategyOutput = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
};

type StrategyPriority = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  createdAt: string;
  outputs: StrategyOutput[];
};

type StrategyResponse = {
  priorities: StrategyPriority[];
  canManage: boolean;
};

type OutputDraft = {
  title: string;
  description: string;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase();
}

export function StrategyWorkspace() {
  const [priorities, setPriorities] = useState<StrategyPriority[]>([]);
  const [canManage, setCanManage] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [priorityTitle, setPriorityTitle] = useState("");
  const [priorityDescription, setPriorityDescription] = useState("");

  const [outputDrafts, setOutputDrafts] = useState<
    Record<string, OutputDraft>
  >({});

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const loadStrategy = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/strategy/priorities", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load strategy.");
      }

      const result = data as StrategyResponse;

      setPriorities(result.priorities ?? []);
      setCanManage(result.canManage ?? false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load strategy.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStrategy();
  }, [loadStrategy]);

  async function createPriority(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/strategy/priorities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: priorityTitle,
          description: priorityDescription,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create priority.");
      }

      setPriorityTitle("");
      setPriorityDescription("");
      setNotice("Organizational priority created.");

      await loadStrategy();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create priority.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function createOutput(
    event: FormEvent<HTMLFormElement>,
    priorityId: string,
  ) {
    event.preventDefault();

    const draft = outputDrafts[priorityId];

    if (!draft?.title.trim()) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/strategy/priorities/${priorityId}/outputs`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: draft.title,
            description: draft.description,
          }),
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create output.");
      }

      setOutputDrafts((current) => ({
        ...current,
        [priorityId]: {
          title: "",
          description: "",
        },
      }));

      setNotice("Output added to the priority.");

      await loadStrategy();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create output.",
      );
    } finally {
      setSaving(false);
    }
  }

  function updateOutputDraft(
    priorityId: string,
    field: keyof OutputDraft,
    value: string,
  ) {
    setOutputDrafts((current) => ({
      ...current,
      [priorityId]: {
        title: current[priorityId]?.title ?? "",
        description: current[priorityId]?.description ?? "",
        [field]: value,
      },
    }));
  }

  function toggleExpanded(priorityId: string) {
    setExpanded((current) => ({
      ...current,
      [priorityId]: !(current[priorityId] ?? true),
    }));
  }

  return (
    <div className="dashboard-content strategy-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">
            Organization / Strategy & M&E
          </div>

          <h1 className="page-title">
            Priorities & Outputs
          </h1>

          <p className="page-description">
            Define organizational priorities and the outputs that
            contribute to achieving them.
          </p>
        </div>

        <button
          type="button"
          className="button-secondary"
          onClick={() => void loadStrategy()}
          disabled={loading}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </section>

      <section className="strategy-summary">
        <div className="strategy-summary-card">
          <div className="strategy-summary-icon">
            <Target size={19} />
          </div>

          <div>
            <div className="strategy-summary-value">
              {priorities.length}
            </div>
            <div className="strategy-summary-label">
              Organizational priorities
            </div>
          </div>
        </div>

        <div className="strategy-summary-card">
          <div className="strategy-summary-icon">
            <Layers3 size={19} />
          </div>

          <div>
            <div className="strategy-summary-value">
              {priorities.reduce(
                (total, priority) => total + priority.outputs.length,
                0,
              )}
            </div>
            <div className="strategy-summary-label">
              Defined outputs
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="strategy-message strategy-message-error">
          {error}
        </div>
      )}

      {notice && (
        <div className="strategy-message strategy-message-success">
          {notice}
        </div>
      )}

      {canManage && (
        <section id="priority-create" className="content-card strategy-create-card">
          <div className="card-heading">
            <div>
              <h2 className="card-title">
                Create organizational priority
              </h2>

              <p className="card-subtitle">
                Establish a high-level direction for the organization.
              </p>
            </div>
          </div>

          <form
            className="strategy-form"
            onSubmit={createPriority}
          >
            <label className="strategy-field">
              <span>Priority title</span>
              <input
                value={priorityTitle}
                onChange={(event) =>
                  setPriorityTitle(event.target.value)
                }
                placeholder="e.g. Improve access to quality education"
                minLength={3}
                maxLength={180}
                required
              />
            </label>

            <label className="strategy-field">
              <span>Description</span>
              <textarea
                value={priorityDescription}
                onChange={(event) =>
                  setPriorityDescription(event.target.value)
                }
                placeholder="Describe the intended organizational change..."
                rows={3}
                maxLength={3000}
              />
            </label>

            <div className="strategy-form-actions">
              <button
                type="submit"
                className="button-primary"
                disabled={saving || !priorityTitle.trim()}
              >
                {saving ? (
                  <LoaderCircle
                    size={15}
                    className="button-spinner"
                  />
                ) : (
                  <Plus size={15} />
                )}
                Create priority
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="strategy-priority-list">
        <div className="strategy-list-heading">
          <div>
            <h2>Organizational priorities</h2>
            <p>
              Each priority can contain multiple measurable outputs.
            </p>
          </div>

          <span className="strategy-count">
            {priorities.length} total
          </span>
        </div>

        {loading ? (
          <div className="strategy-state">
            <LoaderCircle
              size={22}
              className="button-spinner"
            />
            <span>Loading organizational strategy...</span>
          </div>
        ) : priorities.length === 0 ? (
          <div className="strategy-empty">
            <div className="strategy-empty-icon">
              <Target size={24} />
            </div>

            <h3>No priorities created yet</h3>

            <p>
              Start by defining the organization's first strategic
              priority.
            </p>
          </div>
        ) : (
          <div className="strategy-priority-items">
            {priorities.map((priority, index) => {
              const isExpanded = expanded[priority.id] ?? true;
              const draft = outputDrafts[priority.id] ?? {
                title: "",
                description: "",
              };

              return (
                <article
                  className="strategy-priority-card"
                  key={priority.id}
                >
                  <div className="strategy-priority-top">
                    <div className="strategy-priority-number">
                      {String(index + 1).padStart(2, "0")}
                    </div>

                    <div className="strategy-priority-copy">
                      <div className="strategy-priority-meta">
                        <span className="strategy-status">
                          {statusLabel(priority.status)}
                        </span>

                        <span>
                          Created {formatDate(priority.createdAt)}
                        </span>
                      </div>

                      <h3>{priority.title}</h3>

                      {priority.description && (
                        <p>{priority.description}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="strategy-expand-button"
                      onClick={() => toggleExpanded(priority.id)}
                      aria-label={
                        isExpanded
                          ? "Collapse priority"
                          : "Expand priority"
                      }
                    >
                      {isExpanded ? (
                        <ChevronUp size={18} />
                      ) : (
                        <ChevronDown size={18} />
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="strategy-output-section">
                      <div className="strategy-output-heading">
                        <div>
                          <h4>Outputs</h4>
                          <span>
                            {priority.outputs.length} defined
                          </span>
                        </div>
                      </div>

                    

{priority.outputs.length > 0 ? (
  <div className="strategy-output-list">
    {priority.outputs.map((output, outputIndex) => (
      <div key={output.id}>
        <div className="strategy-output-item">
          <div className="strategy-output-index">
            {String(outputIndex + 1).padStart(2, "0")}
          </div>

          <div className="strategy-output-copy">
            <strong>{output.title}</strong>

            {output.description && (
              <p>{output.description}</p>
            )}
          </div>

          <span className="strategy-output-status">
            {statusLabel(output.status)}
          </span>

          {canManage && (
            <Link
              href={`/projects?outputId=${encodeURIComponent(output.id)}`}
              className="strategy-output-project-link"
            >
              <FolderKanban size={13} />
              Create project
            </Link>
          )}
        </div>

        {canManage && (
          <OutputAssignmentManager outputId={output.id} />
        )}
      </div>
    ))}
  </div>
) : (
  <div className="strategy-no-outputs">
    No outputs have been defined for this priority.
  </div>
)}





                      {canManage && (
                        
                        <form
                          className="strategy-output-form"
                          onSubmit={(event) =>
                            createOutput(event, priority.id)
                          }
                        >
                          <label className="strategy-field">
                            <span>New output</span>
                            <input
                              value={draft.title}
                              onChange={(event) =>
                                updateOutputDraft(
                                  priority.id,
                                  "title",
                                  event.target.value,
                                )
                              }
                              placeholder="e.g. Increased school attendance"
                              minLength={3}
                              maxLength={180}
                              required
                            />
                          </label>

                          <label className="strategy-field">
                            <span>Description</span>
                            <textarea
                              value={draft.description}
                              onChange={(event) =>
                                updateOutputDraft(
                                  priority.id,
                                  "description",
                                  event.target.value,
                                )
                              }
                              placeholder="Describe the expected output..."
                              rows={2}
                              maxLength={3000}
                            />
                          </label>

                          <div className="strategy-form-actions">
                            <button
                              type="submit"
                              className="button-secondary"
                              disabled={
                                saving || !draft.title.trim()
                              }
                            >
                              <Plus size={14} />
                              Add output
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}