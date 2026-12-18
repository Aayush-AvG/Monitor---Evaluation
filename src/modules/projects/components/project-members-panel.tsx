"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, UserPlus, UserRoundMinus, Users } from "lucide-react";

type Role = "LEAD" | "EMPLOYEE";

type Member = {
  id: string;
  role: Role;
  joinedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
  };
};

type Candidate = {
  id: string;
  fullName: string;
  email: string;
};

type Props = {
  projectId: string;
  initialMembers: Member[];
  canManage: boolean;
};

export function ProjectMembersPanel({
  projectId,
  initialMembers,
  canManage,
}: Props) {
  const [members, setMembers] = useState(initialMembers);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState<Role>("EMPLOYEE");
  const [loading, setLoading] = useState(canManage);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const endpoint = `/api/projects/${encodeURIComponent(projectId)}/members`;

  const loadMembers = useCallback(async () => {
    if (!canManage) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load Project members.");
      }

      setMembers(result.members);
      setCandidates(result.candidates);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Project members.",
      );
    } finally {
      setLoading(false);
    }
  }, [canManage, endpoint]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  async function submitMembership(
    method: "POST" | "PATCH" | "DELETE",
    payload: { userId: string; role?: Role },
  ) {
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update Project team.");
      }

      setNotice(
        method === "POST"
          ? "Member added to the Project."
          : method === "PATCH"
            ? "Project role updated."
            : "Member removed from the Project.",
      );

      await loadMembers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update Project team.",
      );
    } finally {
      setSaving(false);
    }
  }

  const leads = members.filter((member) => member.role === "LEAD");
  const employees = members.filter((member) => member.role === "EMPLOYEE");

  return (
    <article className="content-card project-detail-card">
      <div className="project-detail-card-heading">
        <div className="project-detail-icon">
          <Users size={18} />
        </div>
        <div>
          <h2 className="card-title">Project team</h2>
          <p className="card-subtitle">
            {members.length} active team member{members.length === 1 ? "" : "s"}.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            className="button-secondary"
            onClick={() => void loadMembers()}
            disabled={loading || saving}
            aria-label="Refresh Project team"
          >
            <RefreshCw size={14} />
          </button>
        )}
      </div>

      {error && (
        <div className="planning-message planning-message-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="planning-message planning-message-success" role="status">
          {notice}
        </div>
      )}

      {canManage && (
        <form
          className="project-detail-team-add"
          onSubmit={(event) => {
            event.preventDefault();
            if (!selectedUserId) return;

            void submitMembership("POST", {
              userId: selectedUserId,
              role: selectedRole,
            });
          }}
        >
          <label className="planning-field">
            <span>Add organization member</span>
            <select
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              disabled={loading || saving || candidates.length === 0}
            >
              <option value="">Select a person</option>
              {candidates.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.fullName} — {candidate.email}
                </option>
              ))}
            </select>
          </label>

          <label className="planning-field">
            <span>Project role</span>
            <select
              value={selectedRole}
              onChange={(event) =>
                setSelectedRole(event.target.value as Role)
              }
              disabled={loading || saving}
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="LEAD">Lead</option>
            </select>
          </label>

          <button
            type="submit"
            className="button-primary"
            disabled={
              loading || saving || !selectedUserId || candidates.length === 0
            }
          >
            <UserPlus size={14} />
            Add member
          </button>
        </form>
      )}

      {!loading && candidates.length === 0 && canManage && (
        <p className="project-detail-muted">
          All active organization members are already assigned to this Project.
        </p>
      )}

      {loading ? (
        <p className="project-detail-muted">Loading Project team...</p>
      ) : (
        <>
          <div className="project-detail-team-section">
            <h3>Project Leads ({leads.length})</h3>

            {leads.length > 0 ? (
              leads.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  canManage={canManage}
                  saving={saving}
                  onRoleChange={(role) =>
                    void submitMembership("PATCH", {
                      userId: member.user.id,
                      role,
                    })
                  }
                  onRemove={() =>
                    void submitMembership("DELETE", {
                      userId: member.user.id,
                    })
                  }
                />
              ))
            ) : (
              <p className="project-detail-muted">
                No Project Leads have been assigned.
              </p>
            )}
          </div>

          <div className="project-detail-team-section">
            <h3>Project Employees ({employees.length})</h3>

            {employees.length > 0 ? (
              employees.map((member) => (
                <MemberRow
                  key={member.id}
                  member={member}
                  canManage={canManage}
                  saving={saving}
                  onRoleChange={(role) =>
                    void submitMembership("PATCH", {
                      userId: member.user.id,
                      role,
                    })
                  }
                  onRemove={() =>
                    void submitMembership("DELETE", {
                      userId: member.user.id,
                    })
                  }
                />
              ))
            ) : (
              <p className="project-detail-muted">
                No Project Employees have been assigned.
              </p>
            )}
          </div>
        </>
      )}
    </article>
  );
}

function MemberRow({
  member,
  canManage,
  saving,
  onRoleChange,
  onRemove,
}: {
  member: Member;
  canManage: boolean;
  saving: boolean;
  onRoleChange: (role: Role) => void;
  onRemove: () => void;
}) {
  return (
    <div className="project-detail-person project-detail-member-row">
      <div>
        <strong>{member.user.fullName}</strong>
        <span>{member.user.email}</span>
      </div>

      {canManage && (
        <div className="project-detail-member-actions">
          <select
            aria-label={`Role for ${member.user.fullName}`}
            value={member.role}
            disabled={saving}
            onChange={(event) =>
              onRoleChange(event.target.value as Role)
            }
          >
            <option value="LEAD">Lead</option>
            <option value="EMPLOYEE">Employee</option>
          </select>

          <button
            type="button"
            className="button-secondary"
            disabled={saving}
            onClick={() => {
              if (
                window.confirm(
                  `Remove ${member.user.fullName} from this Project?`,
                )
              ) {
                onRemove();
              }
            }}
            aria-label={`Remove ${member.user.fullName}`}
            title="Remove member"
          >
            <UserRoundMinus size={14} />
          </button>
        </div>
      )}
    </div>
  );
}