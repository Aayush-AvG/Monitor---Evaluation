
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppealSubmissionForm } from "@/modules/auth/components/appeal-submission-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const accountMessages = {
  PENDING: {
    title: "Your application is under review.",
    description:
      "Your account has been created, but an administrator must approve your application before you can access the workspace.",
  },
  ON_HOLD: {
    title: "Your application is temporarily on hold.",
    description:
      "Your application is paused. Please wait for an administrator to review its status.",
  },
  DECLINED: {
    title: "Your application was not approved.",
    description:
      "Your application has been declined. You can review your appeal eligibility below.",
  },
  SUSPENDED: {
    title: "Your account is temporarily restricted.",
    description:
      "Access to your workspace has been restricted. Please contact your administrator if you need assistance.",
  },
} as const;

export default async function ContinuePage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: session.user.id,
    },
    select: {
      accountStatus: true,
      onboardingApplication: {
        select: {
          status: true,
          appealDeadlineAt: true,
          appeal: {
            select: {
              status: true,
              submittedAt: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    redirect("/login");
  }

  if (user.accountStatus === "ACTIVE") {
    redirect("/");
  }

  const status =
    accountMessages[
      user.accountStatus as keyof typeof accountMessages
    ];

  if (!status) {
    redirect("/login");
  }

  const application = user.onboardingApplication;
  const appeal = application?.appeal;

  const canSubmitAppeal =
    user.accountStatus === "DECLINED" &&
    application?.status === "DECLINED" &&
    !appeal &&
    !!application.appealDeadlineAt &&
    application.appealDeadlineAt.getTime() > Date.now();

  const appealWindowExpired =
    user.accountStatus === "DECLINED" &&
    application?.status === "DECLINED" &&
    !appeal &&
    !!application.appealDeadlineAt &&
    application.appealDeadlineAt.getTime() <= Date.now();

  return (
    <main className="auth-page">
      <section className="auth-panel auth-status-panel">
        <div className="auth-brand">
          <span className="auth-brand-mark">M</span>
          <span>MEALL</span>
        </div>

        <div className="auth-heading">
          <span className="auth-eyebrow">ACCOUNT STATUS</span>
          <h1>{status.title}</h1>
          <p>{status.description}</p>
        </div>

        {user.accountStatus === "DECLINED" && (
          <div className="auth-appeal-section">
            {canSubmitAppeal && application?.appealDeadlineAt ? (
              <AppealSubmissionForm
                deadlineAt={application.appealDeadlineAt.toISOString()}
              />
            ) : appeal?.status === "SUBMITTED" ? (
              <div className="auth-appeal-success">
                <span className="auth-appeal-eyebrow">
                  APPEAL UNDER REVIEW
                </span>
                <h2>Your appeal has been received.</h2>
                <p>
                  An administrator will review your appeal. Your account
                  remains restricted while the review is pending.
                </p>
              </div>
            ) : appeal?.status === "ACCEPTED" ? (
              <div className="auth-appeal-success">
                <span className="auth-appeal-eyebrow">APPEAL ACCEPTED</span>
                <h2>Your application is back under review.</h2>
                <p>
                  Your application has returned to the administrator's pending
                  review queue. You do not have workspace access yet.
                </p>
              </div>
            ) : appeal?.status === "DECLINED" ||
              appeal?.status === "CLOSED" ||
              application?.status === "CLOSED" ? (
              <div className="auth-appeal-closed">
                <span className="auth-appeal-eyebrow">REVIEW CLOSED</span>
                <h2>The appeal process has concluded.</h2>
                <p>
                  No further appeal can be submitted for this application.
                </p>
              </div>
            ) : appealWindowExpired ? (
              <div className="auth-appeal-closed">
                <span className="auth-appeal-eyebrow">APPEAL WINDOW CLOSED</span>
                <h2>The appeal deadline has passed.</h2>
                <p>
                  The seven-day period for submitting an appeal has expired.
                </p>
              </div>
            ) : (
              <div className="auth-appeal-closed">
                <span className="auth-appeal-eyebrow">APPEAL UNAVAILABLE</span>
                <h2>No appeal can be submitted.</h2>
                <p>
                  Please contact your administrator if you believe this is an
                  error.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="auth-status-note">
          <span>Signed in as</span>
          <strong>{session.user.name}</strong>
        </div>

        <form action="/api/auth/sign-out" method="post">
          <button className="auth-submit" type="submit">
            Sign out
            <span aria-hidden="true">→</span>
          </button>
        </form>

        <div className="auth-footer">
          <span>MEALL Account Services</span>
        </div>
      </section>
    </main>
  );
}
