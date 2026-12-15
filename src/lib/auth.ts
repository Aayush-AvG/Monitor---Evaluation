import { createHmac } from "node:crypto";
import { after } from "next/server";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";

import { prisma } from "@/lib/prisma";
import { sendOTPEmail } from "@/lib/email/send-otp";

const authSecret = process.env.AUTH_SECRET;
const appUrl = process.env.NEXT_PUBLIC_APP_URL;

if (!authSecret) {
  throw new Error("AUTH_SECRET is missing from the environment.");
}

if (!appUrl) {
  throw new Error("NEXT_PUBLIC_APP_URL is missing from the environment.");
}

const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

const googleEnabled = Boolean(googleClientId && googleClientSecret);

export const auth = betterAuth({
  appName: "MEAL",

  baseURL: appUrl,
  secret: authSecret,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  user: {
    fields: {
      name: "fullName",
      image: "avatarUrl",
    },
  },

  session: {
    // One-year rolling session instead of the previous seven days.
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
  },

  socialProviders: googleEnabled
    ? {
        google: {
          clientId: googleClientId!,
          clientSecret: googleClientSecret!,
          prompt: "select_account",
          requireEmailVerification: true,
        },
      }
    : {},

  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,

      disableSignUp: true,

      storeOTP: {
        hash: async (otp) =>
          createHmac("sha256", authSecret)
            .update(otp)
            .digest("hex"),
      },

      async sendVerificationOTP({ email, otp, type }) {
        // MEN does not send password-recovery codes.
        if (type === "forget-password") {
          return;
        }

        after(async () => {
          try {
            await sendOTPEmail({
              email,
              otp,
              type,
            });
          } catch (error) {
            console.error("[MEAL Auth] OTP delivery failed:", error);
          }
        });
      },
    }),
  ],

  rateLimit: {
    enabled: true,

    customRules: {
      "/email-otp/send-verification-otp": {
        window: 60,
        max: 3,
      },

      "/sign-in/email-otp": {
        window: 60,
        max: 5,
      },
    },
  },
});