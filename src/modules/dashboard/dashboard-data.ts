import {
  Activity,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";

export type MetricTone = "info" | "success" | "warning" | "danger";

export type DashboardMetric = {
  label: string;
  value: string;
  change: string;
  description: string;
  positive: boolean;
  tone: MetricTone;
  icon: LucideIcon;
};

export type PerformanceItem = {
  name: string;
  value: number;
};

export type ApprovalItem = {
  title: string;
  detail: string;
  count: number;
  icon: LucideIcon;
};

export type ProjectStatus = "Active" | "Under Review" | "Delayed";

export type DashboardProject = {
  name: string;
  code: string;
  lead: string;
  progress: number;
  status: ProjectStatus;
  due: string;
};

export type ActivityItem = {
  id: string;
  text: string;
  time: string;
};

export const statistics: DashboardMetric[] = [
  {
    label: "Active Projects",
    value: "24",
    change: "+12%",
    description: "Compared to last month",
    positive: true,
    tone: "info",
    icon: FolderKanban,
  },
  {
    label: "Team Members",
    value: "186",
    change: "+8.4%",
    description: "Across all projects",
    positive: true,
    tone: "success",
    icon: Users,
  },
  {
    label: "Indicators Tracked",
    value: "68",
    change: "+4",
    description: "Compared to last month",
    positive: true,
    tone: "warning",
    icon: Target,
  },
  {
    label: "Pending Approvals",
    value: "12",
    change: "3 urgent",
    description: "Require your attention",
    positive: false,
    tone: "danger",
    icon: ClipboardCheck,
  },
];

export const performance: PerformanceItem[] = [
  { name: "Education Access", value: 82 },
  { name: "Health & Nutrition", value: 67 },
  { name: "Community Development", value: 91 },
  { name: "Livelihood Support", value: 54 },
  { name: "Governance", value: 76 },
];

export const approvals: ApprovalItem[] = [
  {
    title: "Monthly Work Log",
    detail: "Submitted by Project Team",
    count: 5,
    icon: FileText,
  },
  {
    title: "Indicator Measurement",
    detail: "Awaiting technical verification",
    count: 3,
    icon: Target,
  },
  {
    title: "Activity Completion",
    detail: "Pending lead review",
    count: 4,
    icon: ClipboardCheck,
  },
];

export const projects: DashboardProject[] = [
  {
    name: "Community Education Initiative",
    code: "PRJ-2026-001",
    lead: "Sarah Johnson",
    progress: 78,
    status: "Active",
    due: "Dec 28, 2026",
  },
  {
    name: "Rural Health Improvement",
    code: "PRJ-2026-002",
    lead: "Michael Chen",
    progress: 62,
    status: "Active",
    due: "Jan 15, 2027",
  },
  {
    name: "Youth Livelihood Program",
    code: "PRJ-2026-003",
    lead: "David Wilson",
    progress: 41,
    status: "Under Review",
    due: "Jan 30, 2027",
  },
  {
    name: "Agriculture Resilience",
    code: "PRJ-2026-004",
    lead: "Emma Davis",
    progress: 28,
    status: "Delayed",
    due: "Feb 12, 2027",
  },
];

export const activities: ActivityItem[] = [
  {
    id: "activity-001",
    text: "A new indicator measurement was submitted for Education Access.",
    time: "12 minutes ago",
  },
  {
    id: "activity-002",
    text: "Sarah Johnson updated the Community Education project.",
    time: "45 minutes ago",
  },
  {
    id: "activity-003",
    text: "Monthly work log submitted for review.",
    time: "2 hours ago",
  },
  {
    id: "activity-004",
    text: "A new activity was assigned to the Health project team.",
    time: "Yesterday",
  },
];

export const dashboardSummary = {
  title: "Organization Dashboard",
  description:
    "Monitor organizational performance, projects and results.",
  activityIcon: Activity,
};