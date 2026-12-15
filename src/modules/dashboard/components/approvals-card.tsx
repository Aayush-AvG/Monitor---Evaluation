import Link from "next/link";

import type { ApprovalItem } from "../dashboard-data";

type ApprovalsCardProps = {
  items: ApprovalItem[];
};

export function ApprovalsCard({
  items,
}: ApprovalsCardProps) {
  return (
    <article className="content-card">
      <div className="card-heading">
        <div>
          <h2 className="card-title">
            Pending Approvals
          </h2>

          <p className="card-subtitle">
            Items requiring your attention
          </p>
        </div>

        <Link href="/approvals" className="text-link">
          View all
        </Link>
      </div>

      <ul className="approval-list">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <li
              className="approval-item"
              key={item.title}
            >
              <div
                className="approval-icon"
                aria-hidden="true"
              >
                <Icon size={17} />
              </div>

              <div>
                <div className="approval-title">
                  {item.title}
                </div>

                <div className="approval-meta">
                  {item.detail}
                </div>
              </div>

              <span
                className="approval-count"
                aria-label={`${item.count} pending items`}
              >
                {item.count}
              </span>
            </li>
          );
        })}
      </ul>
    </article>
  );
}