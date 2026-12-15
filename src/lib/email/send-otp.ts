import "server-only";

import nodemailer from "nodemailer";

type OTPType =
  | "sign-in"
  | "email-verification"
  | "change-email"
  | "registration";

interface SendOTPEmailInput {
  email: string;
  otp: string;
  type: OTPType;
}

const emailContent: Record<
  OTPType,
  { subject: string; heading: string; description: string }
> = {
  "sign-in": {
    subject: "Your MEAL sign-in code",
    heading: "Sign in to MEAL",
    description: "Use the following code to securely access your MEAL account.",
  },
  "email-verification": {
    subject: "Verify your MEAL email",
    heading: "Verify your email",
    description: "Use this code to verify your email address.",
  },
  "change-email": {
    subject: "Verify your new MEAL email",
    heading: "Confirm your new email",
    description: "Use this code to verify your new email address.",
  },
  registration: {
    subject: "Complete your MEAL registration",
    heading: "Verify your email address",
    description:
      "Use the following code to verify your email and continue your MEAL application.",
  },
};

export async function sendOTPEmail({
  email,
  otp,
  type,
}: SendOTPEmailInput) {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM_EMAIL;

  if (!host || !user || !password || !from) {
    throw new Error(
      "Email delivery is not configured. Check SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM_EMAIL.",
    );
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass: password,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const content = emailContent[type];

  try {
    const result = await transporter.sendMail({
      from,
      to: email,
      subject: content.subject,
      html: `
        <div style="background:#f4f1ea;padding:40px 16px;font-family:Arial,sans-serif;color:#252521;">
          <div style="max-width:480px;margin:auto;background:#fcfaf6;padding:36px;border-radius:16px;border:1px solid #e7e2d8;">
            <p style="font-size:12px;letter-spacing:3px;font-weight:700;color:#77736b;">
              MEAL
            </p>

            <h1 style="font-size:25px;margin:28px 0 12px;">
              ${content.heading}
            </h1>

            <p style="font-size:14px;line-height:1.7;color:#77736b;">
              ${content.description}
            </p>

            <div style="margin:30px 0;padding:22px;background:#f4f1ea;border-radius:12px;text-align:center;">
              <span style="font-size:32px;font-weight:700;letter-spacing:9px;">
                ${otp}
              </span>
            </div>

            <p style="font-size:13px;color:#77736b;line-height:1.7;">
              This code expires in 5 minutes. Never share it with anyone.
              If you did not request this code, you can safely ignore this email.
            </p>

            <p style="margin-top:32px;font-size:12px;color:#99948a;">
              MEAL · Managementt &amp; Evaluation Network
            </p>
          </div>
        </div>
      `,
      text: `${content.heading}

${content.description}

Your verification code: ${otp}

This code expires in 5 minutes. Never share it with anyone.`,
    });

    if (result.rejected.length > 0 || result.accepted.length === 0) {
      throw new Error(
        `SMTP server did not accept the email for ${email}.`,
      );
    }

    return {
      success: true,
      messageId: result.messageId,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown SMTP error.";

    throw new Error(`MEAL email delivery failed: ${message}`);
  } finally {
    transporter.close();
  }
}
