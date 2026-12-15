import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type {
  DashboardProject,
  ProjectStatus,
} from "../dashboard-data";

type ProjectsTableProps = {
  projects: DashboardProject[];
};

const statusClasses: Record<ProjectStatus, string> = {
  Active: "status-active",
  "Under Review": "status-review",
  Delayed: "status-delayed",
};

export function ProjectsTable({
  projects,
}: ProjectsTableProps) {
  return (
    <section className="content-card projects-card">
      <div className="card-heading">
        <div>
          <h2 className="card-title">
            Project Overview
          </h2>

          <p className="card-subtitle">
            Current status of organizational projects
          </p>
        </div>

        <Link href="/projects" className="text-link">
          All projects <ArrowRight size={12} />
        </Link>
      </div>

      <div className="table-wrapper">
        <table className="data-table">
          <caption className="sr-only">
            Overview of current projects, project leads,
            progress, status and due dates.
          </caption>

          <thead>
            <tr>
              <th scope="col">PROJECT</th>
              <th scope="col">PROJECT LEAD</th>
              <th scope="col">PROGRESS</th>
              <th scope="col">STATUS</th>
              <th scope="col">DUE DATE</th>
            </tr>
          </thead>

          <tbody>
            {projects.map((project) => (
              <tr key={project.code}>
                <td>
                  <div className="project-name">
                    {project.name}
                  </div>

                  <div className="project-code">
                    {project.code}
                  </div>
                </td>

                <td>{project.lead}</td>

                <td>
                  <div className="project-progress">
                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-label={`${project.name} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={project.progress}
                    >
                      <div
                        className="progress-fill"
                        style={{
                          width: `${project.progress}%`,
                        }}
                      />
                    </div>

                    <span>{project.progress}%</span>
                  </div>
                </td>

                <td>
                  <span
                    className={`status-badge ${statusClasses[project.status]}`}
                  >
                    {project.status}
                  </span>
                </td>

                <td>{project.due}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}