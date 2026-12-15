import { cn } from "@/lib/utils";

export type StatusVariant =
  | "active"
  | "completed"
  | "pending"
  | "review"
  | "delayed"
  | "inactive"
  | "draft"
  | "rejected";

type StatusBadgeProps = {
  status: StatusVariant;
  label?: string;
  className?: string;
};

const statusLabels: Record<StatusVariant, string> = {
  active: "Active",
  completed: "Completed",
  pending: "Pending",
  review: "Under Review",
  delayed: "Delayed",
  inactive: "Inactive",
  draft: "Draft",
  rejected: "Rejected",
};

export function StatusBadge({
  status,
  label,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "status-badge",
        `status-${status}`,
        className,
      )}
    >
      {label ?? statusLabels[status]}
    </span>
  );
}