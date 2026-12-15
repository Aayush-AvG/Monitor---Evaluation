"use client";
import "./appeal-submission.css";

import { useState, type FormEvent } from "react";

type AppealSubmissionFormProps = {
  deadlineAt: string;
};

export function AppealSubmissionForm({
  deadlineAt,
}: AppealSubmissionFormProps) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const deadline = new Date(deadlineAt);
  const deadlineLabel = deadline.toLocaleString(undefined, {
    dateStyle: "long",
    timeStyle: "short",
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const trimmedNote = note.trim();

    if (trimmedNote.length < 20) {
      setError("Please provide at least 20 characters explaining your appeal.");
      return;
    }

    if (trimmedNote.length > 2000) {
      setError("Your appeal note cannot exceed 2,000 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/onboarding/appeal", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ note: trimmedNote }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          result?.error ?? "We couldn't submit your appeal. Please try again.",
        );
        return;
      }

      setSubmitted(true);
    } catch {
      setError("A network error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="auth-appeal-success" role="status">
        <span className="auth-appeal-eyebrow">APPEAL SUBMITTED</span>
        <h2>Your appeal is now under review.</h2>
        <p>
          Your appeal has been received. Your account will remain restricted
          until an administrator makes a decision.
        </p>
      </div>
    );
  }

  return (
    <div className="auth-appeal">
      <div className="auth-appeal-heading">
        <span className="auth-appeal-eyebrow">ONE-TIME APPEAL</span>
        <h2>Would you like us to reconsider?</h2>
        <p>
          You may submit one appeal explaining why you believe your application
          should be reconsidered. An administrator will review your note.
        </p>
      </div>

      <div className="auth-appeal-deadline">
        <span>Appeal deadline</span>
        <strong>{deadlineLabel}</strong>
      </div>

      <form onSubmit={handleSubmit} className="auth-appeal-form">
        <label htmlFor="appeal-note">Your explanation</label>

        <textarea
          id="appeal-note"
          className="auth-appeal-textarea"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Explain why you would like your application to be reconsidered..."
          minLength={20}
          maxLength={2000}
          rows={6}
          required
          disabled={submitting}
        />

        <div className="auth-appeal-meta">
          <span>Minimum 20 characters</span>
          <span>{note.length}/2000</span>
        </div>

        {error ? (
          <p className="auth-appeal-error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          className="auth-submit"
          type="submit"
          disabled={submitting || note.trim().length < 20}
        >
          {submitting ? "Submitting appeal..." : "Submit appeal"}
          <span aria-hidden="true">→</span>
        </button>

        <p className="auth-appeal-disclaimer">
          This is a one-time submission. You cannot submit another appeal after
          this one has been received.
        </p>
      </form>
    </div>
  );
}
