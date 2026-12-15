import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={`page-heading ${className ?? ""}`}>
      <div className="page-heading-copy">
        {eyebrow && (
          <div className="eyebrow">
            {eyebrow}
          </div>
        )}

        <h1 className="page-title">
          {title}
        </h1>

        {description && (
          <p className="page-description">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="page-heading-actions">
          {actions}
        </div>
      )}
    </header>
  );
}