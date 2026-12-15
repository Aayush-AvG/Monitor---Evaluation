
export type OnboardingStatus =
  | "PENDING"
  | "ON_HOLD"
  | "ACCEPTED"
  | "DECLINED"
  | "APPEALED"
  | "CLOSED";

export type AppealStatus =
  | "SUBMITTED"
  | "ACCEPTED"
  | "DECLINED"
  | "CLOSED";

export type OnboardingApplicant = {
  id: string;
  fullName: string | null;
  username: string | null;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  accountStatus: string;
  emailVerified: boolean;
  createdAt: string;
};

export type OnboardingReviewer = {
  id: string;
  fullName: string;
  email?: string;
};

export type OnboardingAppeal = {
  id: string;
  applicationId: string;
  note: string;
  status: AppealStatus;
  reviewedById: string | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  submittedAt: string;
  updatedAt: string;
  reviewedBy: {
    id: string;
    fullName: string;
  } | null;
};

export type OnboardingApplication = {
  id: string;
  organizationId: string;
  userId: string;
  status: OnboardingStatus;
  applicantNote: string | null;
  decisionNote: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  holdUntil: string | null;
  appealDeadlineAt: string | null;
  submittedAt: string;
  updatedAt: string;
  applicant: OnboardingApplicant;
  reviewedBy: OnboardingReviewer | null;
  appeal: OnboardingAppeal | null;
};

export type OnboardingSummary = {
  total: number;
  pending: number;
  onHold: number;
  accepted: number;
  declined: number;
  appealed: number;
  closed: number;
};

export type OnboardingDecision =
  | {
      action: "approve";
      note?: string;
    }
  | {
      action: "decline";
      note: string;
    }
  | {
      action: "hold";
      note: string;
      holdUntil: string;
    };

export type OnboardingDecisionResponse = {
  success?: boolean;
  message: string;
  application?: OnboardingApplication;
};

export type OnboardingListResponse = {
  applications: OnboardingApplication[];
  summary: OnboardingSummary;
};
