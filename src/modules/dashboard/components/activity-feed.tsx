import { Clock3, Activity } from "lucide-react";

import type { ActivityItem } from "../dashboard-data";

type ActivityFeedProps = {
  items: ActivityItem[];
};

export function ActivityFeed({
  items,
}: ActivityFeedProps) {
  return (
    <section className="content-card">
      <div className="card-heading">
        <div>
          <h2 className="card-title">
            Recent Activity
          </h2>

          <p className="card-subtitle">
            Latest updates across your organization
          </p>
        </div>

        <Activity
          size={18}
          color="var(--text-muted)"
          aria-hidden="true"
        />
      </div>

      <ul className="activity-list">
        {items.map((item) => (
          <li
            className="activity-item"
            key={item.id}
          >
            <div
              className="activity-marker"
              aria-hidden="true"
            />

            <div>
              <div className="activity-description">
                {item.text}
              </div>

              <div className="activity-time">
                <Clock3
                  size={11}
                  aria-hidden="true"
                />

                <span>{item.time}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}