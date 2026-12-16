
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  FileText,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";

type EvidenceRecord = {
  id: string;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSize: number | null;
  description: string | null;
  createdAt: string;
  uploadedBy: {
    id: string;
    fullName: string | null;
  };
};

export function ActivityEvidencePanel({
  activityId,
}: {
  activityId: string;
}) {
  const [evidence, setEvidence] = useState<EvidenceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [description, setDescription] = useState("");

  const loadEvidence = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/activities/${activityId}/evidence`,
        { cache: "no-store" },
      );
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to load evidence.");
      }

      setEvidence(payload.evidence ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load evidence.",
      );
    } finally {
      setLoading(false);
    }
  }, [activityId]);

  useEffect(() => {
    void loadEvidence();
  }, [loadEvidence]);

  async function addEvidence(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/activities/${activityId}/evidence`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName,
            fileUrl,
            description: description.trim() || null,
          }),
        },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to add evidence.");
      }

      setFileName("");
      setFileUrl("");
      setDescription("");
      setFormOpen(false);
      setNotice("Evidence record added.");
      await loadEvidence();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to add evidence.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeEvidence(evidenceId: string) {
    const confirmed = window.confirm(
      "Remove this evidence record from the activity?",
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/activities/${activityId}/evidence?evidenceId=${encodeURIComponent(evidenceId)}`,
        { method: "DELETE" },
      );

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error || "Unable to remove evidence.");
      }

      setNotice("Evidence record removed.");
      await loadEvidence();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove evidence.",
      );
    }
  }

  return (
    <section className="activity-detail-panel activity-evidence-panel">
      <div className="activity-evidence-heading">
        <div>
          <h2>Evidence</h2>
          <p>Supporting documents and records for this activity.</p>
        </div>

        <button
          type="button"
          className="activity-evidence-add"
          onClick={() => setFormOpen((current) => !current)}
        >
          <Plus size={15} />
          Add evidence
        </button>
      </div>

      {error && (
        <div className="activity-detail-message activity-detail-error">
          {error}
        </div>
      )}

      {notice && (
        <div className="activity-detail-message activity-detail-success">
          {notice}
        </div>
      )}

      {formOpen && (
        <form className="activity-detail-form" onSubmit={addEvidence}>
          <label>
            File name
            <input
              value={fileName}
              onChange={(event) => setFileName(event.target.value)}
              placeholder="e.g. Community survey report.pdf"
              maxLength={255}
              required
            />
          </label>

          <label>
            Evidence URL
            <input
              type="url"
              value={fileUrl}
              onChange={(event) => setFileUrl(event.target.value)}
              placeholder="https://..."
              required
            />
          </label>

          <label>
            Description
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Explain what this evidence demonstrates..."
            />
          </label>

          <div className="activity-evidence-form-actions">
            <button
              type="button"
              className="button-secondary"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>

            <button type="submit" disabled={saving}>
              {saving ? (
                <LoaderCircle
                  size={15}
                  className="activity-detail-spinner"
                />
              ) : (
                <Plus size={15} />
              )}
              Save evidence
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="activity-detail-loading">
          <LoaderCircle
            size={18}
            className="activity-detail-spinner"
          />
          Loading evidence...
        </div>
      ) : evidence.length === 0 ? (
        <p className="activity-evidence-empty">
          No evidence has been added to this activity yet.
        </p>
      ) : (
        <div className="activity-evidence-list">
          {evidence.map((item) => (
            <article className="activity-evidence-item" key={item.id}>
              <div className="activity-evidence-icon">
                <FileText size={19} />
              </div>

              <div className="activity-evidence-info">
                <strong>{item.fileName}</strong>

                {item.description && <p>{item.description}</p>}

                <span>
                  Added by {item.uploadedBy.fullName || "Unknown"} ·{" "}
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                  }).format(new Date(item.createdAt))}
                </span>

                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open evidence <ExternalLink size={13} />
                </a>
              </div>

              <button
                type="button"
                className="activity-evidence-remove"
                onClick={() => void removeEvidence(item.id)}
                aria-label={`Remove ${item.fileName}`}
                title="Remove evidence record"
              >
                <Trash2 size={15} />
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
