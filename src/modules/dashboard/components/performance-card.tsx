import type { PerformanceItem } from "../dashboard-data";

type PerformanceCardProps = {
  items: PerformanceItem[];
};

export function PerformanceCard({
  items,
}: PerformanceCardProps) {
  return (
    <article className="content-card">
      <div className="card-heading">
        <div>
          <h2 className="card-title">
            Strategic Performance
          </h2>

          <p className="card-subtitle">
            Progress across organizational priorities
          </p>
        </div>

        <span className="button-secondary">
          This Year
        </span>
      </div>

      <div className="performance-list">
        {items.map((item) => (
          <div
            className="performance-row"
            key={item.name}
          >
            <div className="performance-name">
              {item.name}
            </div>

            <div
              className="progress-track"
              role="progressbar"
              aria-label={`${item.name} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.value}
            >
              <div
                className="progress-fill"
                style={{
                  width: `${item.value}%`,
                }}
              />
            </div>

            <div className="performance-value">
              {item.value}%
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}