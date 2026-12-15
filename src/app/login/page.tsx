
"use client";

import { useState, type FormEvent } from "react";

type LoginStep = "identifier" | "otp";

export default function LoginPage() {
  const [step, setStep] = useState<LoginStep>("identifier");
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function requestOTP(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!identifier.trim()) {
      setError("Enter your username or email address.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          identifier: identifier.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message ?? "Unable to request a sign-in code.");
        return;
      }

      setStep("otp");
      setMessage(
        "If an account matches that identifier, a sign-in code has been sent.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyOTP(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the six-digit verification code.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          identifier: identifier.trim(),
          otp,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(
          data?.message ?? "The code is invalid or has expired. Try again.",
        );
        return;
      }

      window.location.assign("/auth/continue");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function changeIdentifier() {
    setStep("identifier");
    setOtp("");
    setError("");
    setMessage("");
  }

  async function resendOTP() {
  setError("");
  setMessage("");
  setLoading(true);

  try {
    const response = await fetch("/api/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: identifier.trim() }),
    });

    const data = await response.json();

    if (!response.ok) {
      setError(data.message ?? "Unable to resend the code.");
      return;
    }

    setMessage(data.message);
  } catch {
    setError("Something went wrong. Please try again.");
  } finally {
    setLoading(false);
  }
}

  return (
    <main className="auth-page">
      <section className="auth-panel">
        <div className="auth-brand">
          <span className="auth-brand-mark">M</span>
          <span>MEALL</span>
        </div>

        <div className="auth-heading">
          <span className="auth-eyebrow">ManagementLT & EVALUATION NETWORK</span>

          <h1>
            {step === "identifier"
              ? "Welcome back."
              : "Check your inbox."}
          </h1>

          <p>
            {step === "identifier"
              ? "Sign in to continue to your workspace."
              : "Enter the verification code sent to your registered email."}
          </p>
        </div>

        {step === "identifier" ? (
          <form className="auth-form" onSubmit={requestOTP}>
            <label htmlFor="identifier">Username or email</label>

            <input
              id="identifier"
              type="text"
              autoComplete="username"
              placeholder="Enter your username or email"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              disabled={loading}
              required
            />

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? "Sending code..." : "Continue"}
              <span aria-hidden="true">→</span>
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={verifyOTP}>
            <div className="auth-identifier-summary">
              <span>Signing in as</span>
              <strong>{identifier}</strong>
              <button type="button" onClick={changeIdentifier}>
                Change
              </button>
            </div>

            <label htmlFor="otp">Verification code</label>

            <input
              id="otp"
              className="auth-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              maxLength={6}
              value={otp}
              onChange={(event) =>
                setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              disabled={loading}
              required
            />

            <p className="auth-hint">
              Your code expires after five minutes.
            </p>

            <button
              className="auth-submit"
              type="submit"
              disabled={loading || otp.length !== 6}
            >
              {loading ? "Verifying..." : "Verify and sign in"}
              <span aria-hidden="true">→</span>
            </button>

            <button
              className="auth-text-button"
              type="button"
              disabled={loading}
              onClick={resendOTP}
            >
              Resend code
            </button>
          </form>
        )}

        {message && (
          <p className="auth-message" role="status">
            {message}
          </p>
        )}

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <div className="auth-footer">
          <span>Secure access</span>
          <span>·</span>
          <span>Passwordless authentication</span>
        </div>
      </section>
    </main>
  );
}
