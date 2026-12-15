import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionCardProps = {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  headingClassName?: string;
};

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
  headingClassName,
}: SectionCardProps) {
  const hasHeading = title || description || action;

  return (
    <section className={cn("content-card", className)}>
      {hasHeading && (
        <div className={cn("card-heading", headingClassName)}>
          <div>
            {title && (
              <h2 className="card-title">
                {title}
              </h2>
            )}

            {description && (
              <p className="card-subtitle">
                {description}
              </p>
            )}
          </div>

          {action && (
            <div className="section-card-action">
              {action}
            </div>
          )}
        </div>
      )}

      <div className={contentClassName}>
        {children}
      </div>
    </section>
  );
}