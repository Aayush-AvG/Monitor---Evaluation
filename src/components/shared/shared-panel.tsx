import {
  AlertCircle,
  Inbox,
  LoaderCircle,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { ActionButton } from "./action-button";

type EmptyStateProps = {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  title = "Nothing here yet",
  description = "There is currently no information to display.",
  icon: Icon = Inbox,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={`state-panel ${className ?? ""}`}
      role="status"
    >
      <div className="state-panel-icon">
        <Icon size={23} aria-hidden="true" />
      </div>

      <h3 className="state-panel-title">
        {title}
      </h3>

      <p className="state-panel-description">
        {description}
      </p>

      {action && (
        <div className="state-panel-action">
          {action}
        </div>
      )}
    </div>
  );
}

type LoadingStateProps = {
  label?: string;
  description?: string;
  className?: string;
};

export function LoadingState({
  label = "Loading",
  description,
  className,
}: LoadingStateProps) {
  return (
    <div
      className={`state-panel state-panel-loading ${className ?? ""}`}
      role="status"
      aria-live="polite"
    >
      <LoaderCircle
        className="state-panel-loader"
        size={25}
        aria-hidden="true"
      />

      <h3 className="state-panel-title">
        {label}
      </h3>

      {description && (
        <p className="state-panel-description">
          {description}
        </p>
      )}
    </div>
  );
}

type ErrorStateProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
};

export function ErrorState({
  title = "Something went wrong",
  description = "We couldn't load this information. Please try again.",
  onRetry,
  retryLabel = "Try again",
  className,
}: ErrorStateProps) {
  return (
    <div
      className={`state-panel state-panel-error ${className ?? ""}`}
      role="alert"
    >
      <div className="state-panel-icon state-panel-icon-error">
        <AlertCircle size={23} aria-hidden="true" />
      </div>

      <h3 className="state-panel-title">
        {title}
      </h3>

      <p className="state-panel-description">
        {description}
      </p>

      {onRetry && (
        <div className="state-panel-action">
          <ActionButton
            variant="secondary"
            size="sm"
            leadingIcon={RefreshCw}
            onClick={onRetry}
          >
            {retryLabel}
          </ActionButton>
        </div>
      )}
    </div>
  );
}