import {
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type {
  ButtonHTMLAttributes,
  ReactNode,
} from "react";

import { cn } from "@/lib/utils";

type ActionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  leadingIcon?: LucideIcon;
  trailingIcon?: LucideIcon;
  loading?: boolean;
  children: ReactNode;
};

const variantClasses = {
  primary: "button-primary",
  secondary: "button-secondary",
  danger: "button-danger",
  ghost: "button-ghost",
};

const sizeClasses = {
  sm: "button-size-sm",
  md: "button-size-md",
  lg: "button-size-lg",
};

export function ActionButton({
  variant = "primary",
  size = "md",
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ActionButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
    >
      {loading ? (
        <LoaderCircle
          size={15}
          className="button-spinner"
          aria-hidden="true"
        />
      ) : LeadingIcon ? (
        <LeadingIcon size={15} aria-hidden="true" />
      ) : null}

      <span>{children}</span>

      {!loading && TrailingIcon && (
        <TrailingIcon size={15} aria-hidden="true" />
      )}
    </button>
  );
}