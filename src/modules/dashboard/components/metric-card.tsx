import {
  ArrowDownRight,
  ArrowUpRight,
} from "lucide-react";

import type {
  DashboardMetric,
  MetricTone,
} from "../dashboard-data";

type MetricCardProps = {
  metric: DashboardMetric;
};

const toneStyles: Record<
  MetricTone,
  { color: string; background: string }
> = {
  info: {
    color: "var(--info-text)",
    background: "var(--info-soft)",
  },
  success: {
    color: "var(--success-text)",
    background: "var(--success-soft)",
  },
  warning: {
    color: "var(--warning-text)",
    background: "var(--warning-soft)",
  },
  danger: {
    color: "var(--danger-text)",
    background: "var(--danger-soft)",
  },
};

export function MetricCard({ metric }: MetricCardProps) {
  const Icon = metric.icon;
  const TrendIcon = metric.positive
    ? ArrowUpRight
    : ArrowDownRight;

  const tone = toneStyles[metric.tone];

  return (
    <article className="stat-card">
      <div className="stat-top">
        <span>{metric.label}</span>

        <div
          className="stat-icon"
          style={{
            color: tone.color,
            background: tone.background,
          }}
          aria-hidden="true"
        >
          <Icon size={18} />
        </div>
      </div>

      <div className="stat-value">
        {metric.value}
      </div>

      <div className="stat-bottom">
        <TrendIcon
          size={13}
          className={
            metric.positive
              ? "trend-positive"
              : "trend-warning"
          }
          aria-hidden="true"
        />

        <span
          className={
            metric.positive
              ? "trend-positive"
              : "trend-warning"
          }
        >
          {metric.change}
        </span>

        <span>{metric.description}</span>
      </div>
    </article>
  );
}