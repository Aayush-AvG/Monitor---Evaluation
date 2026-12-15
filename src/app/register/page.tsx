
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from "lucide-react";

type Stage = "details" | "verification" | "success";

interface RegistrationForm {
  fullName: string;
  username: string;
  email: string;
  applicantNote: string;
}

interface ApiResponse {
  message?: string;
  error?: string;
  applicationStatus?: string;
}

const initialForm: RegistrationForm = {
  fullName: "",
  username: "",
  email: "",
  applicantNote: "",
};

export default function RegisterPage() {
  const [stage, setStage] = useState<Stage>("details");
  const [form, setForm] = useState<RegistrationForm>(initialForm);
  const [otp, setOtp] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (countdown <= 0) return;

    const timer = window.setInterval(() => {
      setCountdown((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [countdown]);

  function updateField(
    field: keyof RegistrationForm,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      [field]: field === "username" ? value.toLowerCase() : value,
    }));
  }

  async function readResponse(response: Response): Promise<ApiResponse> {
    return response.json().catch(() => ({}));
  }

  async function requestOTP(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (form.fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }

    if (!/^[a-z0-9_]{3,30}$/.test(form.username)) {
      setError(
        "Username must be 3–30 characters using lowercase letters, numbers or underscores.",
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          username: form.username.trim(),
          email: form.email.trim().toLowerCase(),
          applicantNote: form.applicantNote.trim() || undefined,
        }),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to request a verification code.",
        );
      }

      setStage("verification");
      setCountdown(60);
      setNotice(
        data.message ||
          "If your details are eligible, a verification code will be sent.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function verifyOTP(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the six-digit verification code.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          otp,
        }),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.error || "The verification code could not be verified.",
        );
      }

      setStage("success");
      setOtp("");
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Verification failed. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendOTP() {
    if (countdown > 0 || loading) return;

    setError("");
    setNotice("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/register/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
        }),
      });

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to resend the verification code.",
        );
      }

      setCountdown(60);
      setOtp("");
      setNotice(
        data.message || "If eligible, a new verification code will be sent.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to resend the code. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  function changeEmail() {
    setStage("details");
    setOtp("");
    setError("");
    setNotice("");
  }

  return (
    <main className="auth-page">
      <section className="auth-panel register-panel">
        <Link href="/login" className="auth-brand">
          <span className="auth-brand-mark">M</span>
          <span>MEAL</span>
        </Link>

        {stage === "details" && (
          <>
            <div className="auth-heading">
              <span className="auth-eyebrow">JOIN THE ORGANIZATION</span>
              <h1>Request an account.</h1>
              <p>
                Tell us a little about yourself. Your application will be
                reviewed by an administrator before access is granted.
              </p>
            </div>

            <form className="auth-form register-form" onSubmit={requestOTP}>
              <div className="register-field">
                <label htmlFor="fullName">Full name</label>
                <input
                  id="fullName"
                  className="register-input"
                  autoComplete="name"
                  placeholder="Your full name"
                  value={form.fullName}
                  onChange={(event) =>
                    updateField("fullName", event.target.value)
                  }
                  maxLength={100}
                  required
                />
              </div>

              <div className="register-field">
                <label htmlFor="username">Username</label>
                <input
                  id="username"
                  className="register-input"
                  autoComplete="username"
                  placeholder="Choose a username"
                  value={form.username}
                  onChange={(event) =>
                    updateField("username", event.target.value)
                  }
                  maxLength={30}
                  minLength={3}
                  required
                />
                <span className="register-hint">
                  3–30 characters. Letters, numbers and underscores.
                </span>
              </div>

              <div className="register-field">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  className="register-input"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(event) =>
                    updateField("email", event.target.value)
                  }
                  maxLength={254}
                  required
                />
              </div>

              <div className="register-field">
                <label htmlFor="applicantNote">
                  Why are you joining?{" "}
                  <span className="register-optional">Optional</span>
                </label>
                <textarea
                  id="applicantNote"
                  className="register-input register-textarea"
                  placeholder="Introduce yourself or add a short note..."
                  value={form.applicantNote}
                  onChange={(event) =>
                    updateField("applicantNote", event.target.value)
                  }
                  maxLength={1000}
                  rows={3}
                />
              </div>

              {error && <p className="auth-error">{error}</p>}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading}
              >
                {loading ? "Sending verification code..." : "Continue"}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>

            <p className="auth-footer">
              Already have an account?{" "}
              <Link href="/login">Sign in</Link>
            </p>
          </>
        )}

        {stage === "verification" && (
          <>
            <button
              type="button"
              className="register-back"
              onClick={changeEmail}
            >
              <ArrowLeft size={16} />
              Back to details
            </button>

            <div className="auth-heading">
              <span className="auth-eyebrow">EMAIL VERIFICATION</span>
              <div className="register-icon">
                <Mail size={23} />
              </div>
              <h1>Check your inbox.</h1>
              <p>
                Enter the six-digit verification code sent to{" "}
                <strong>{form.email}</strong>.
              </p>
            </div>

            <form className="auth-form" onSubmit={verifyOTP}>
              <div className="register-field">
                <label htmlFor="registrationOtp">Verification code</label>
                <input
                  id="registrationOtp"
                  className="auth-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  maxLength={6}
                  required
                  autoFocus
                />
              </div>

              {error && <p className="auth-error">{error}</p>}
              {notice && <p className="auth-message">{notice}</p>}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading || otp.length !== 6}
              >
                {loading ? "Verifying..." : "Verify email"}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>

            <div className="register-resend">
              <span>Didn't receive the code?</span>
              <button
                type="button"
                className="auth-text-button"
                onClick={resendOTP}
                disabled={loading || countdown > 0}
              >
                {countdown > 0
                  ? `Resend in ${countdown}s`
                  : "Resend code"}
              </button>
            </div>
          </>
        )}

        {stage === "success" && (
          <div className="register-success">
            <div className="register-success-icon">
              <CheckCircle2 size={34} />
            </div>

            <span className="auth-eyebrow">APPLICATION RECEIVED</span>
            <h1>You're on the list.</h1>
            <p>
              Your email has been verified and your application has been
              submitted successfully.
            </p>

            <div className="register-success-details">
              <div>
                <span>Applicant</span>
                <strong>{form.fullName}</strong>
              </div>
              <div>
                <span>Username</span>
                <strong>@{form.username}</strong>
              </div>
              <div>
                <span>Application status</span>
                <strong className="register-pending">Pending review</strong>
              </div>
            </div>

            <p className="register-next-step">
              An administrator will review your application. You'll be able
              to sign in once your account has been approved.
            </p>

            <Link href="/login" className="auth-submit register-login-link">
              Return to sign in
              <ArrowRight size={17} />
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
