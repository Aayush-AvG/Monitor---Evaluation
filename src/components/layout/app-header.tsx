
"use client";

import { useEffect, useState } from "react";
import { createAuthClient } from "better-auth/react";
import {
  Bell,
  Search,
  Menu,
  ChevronDown,
  LogOut,
} from "lucide-react";

import { ThemeToggle } from "@/components/shared/theme-toggle";

const authClient = createAuthClient();

type AppHeaderProps = {
  onMenuClick?: () => void;
};

type HeaderUser = {
  fullName: string;
  role: "ADMIN" | "MEMBER";
};

export function AppHeader({ onMenuClick }: AppHeaderProps) {
  const [user, setUser] = useState<HeaderUser>({
    fullName: "Account",
    role: "MEMBER",
  });

  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      try {
        const response = await fetch("/api/auth/auth/me", {
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();

        if (!cancelled && data.user) {
          setUser({
            fullName: data.user.fullName || "Account",
            role: data.user.role === "ADMIN" ? "ADMIN" : "MEMBER",
          });
        }
      } catch {
        // Keep the protected page guarded if profile lookup fails.
      }
    }

    void loadUser();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSignOut() {
    if (isSigningOut) return;

    setIsSigningOut(true);

    try {
      const { error } = await authClient.signOut();

      if (error) {
        console.error("Sign-out failed:", error);
        setIsSigningOut(false);
        return;
      }

      window.location.assign("/login");
    } catch (error) {
      console.error("Sign-out failed:", error);
      setIsSigningOut(false);
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="icon-button mobile-menu-button"
          onClick={onMenuClick}
          aria-label="Toggle navigation"
        >
          <Menu size={19} />
        </button>

        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search anything..."
            aria-label="Search application"
          />
          <span>/</span>
        </div>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />

        <button
          type="button"
          className="icon-button"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell size={18} />
          <span className="notification-dot" />
        </button>

        <div
          aria-hidden="true"
          style={{
            width: 1,
            height: 27,
            background: "var(--border)",
          }}
        />

        <div
          className="header-user"
          role="group"
          aria-label={`${user.fullName}, ${
            user.role === "ADMIN" ? "Organization Admin" : "Member"
          }`}
        >
          <div className="user-avatar">
            {user.fullName.trim().charAt(0).toUpperCase() || "U"}
          </div>

          <div className="header-user-details">
            <div className="user-name">{user.fullName}</div>
            <div className="user-role">
              {user.role === "ADMIN" ? "Organization Admin" : "Member"}
            </div>
          </div>

          <ChevronDown
            size={15}
            className="header-user-details"
            color="var(--text-muted)"
          />
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={handleSignOut}
          disabled={isSigningOut}
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}
