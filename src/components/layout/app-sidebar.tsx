"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { LucideIcon } from "lucide-react";

import {
  LayoutDashboard,
  FolderKanban,
  Target,
  ChartNoAxesCombined,
  ClipboardList,
  Users,
  Clock3,
  CalendarDays,
  FileCheck2,
  ShieldCheck,
  Settings,
  CircleHelp,
  BriefcaseBusiness,
  ChevronDown,
  UserRoundCheck,
} from "lucide-react";

type NavigationItem = {
  name: string;
  href: string;
  icon: LucideIcon;
  count?: number;
};

type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

const navigation: NavigationGroup[] = [
  {
    label: "WORKSPACE",
    items: [
      { name: "Dashboard", href: "/", icon: LayoutDashboard },
      { name: "Projects", href: "/projects", icon: FolderKanban },
      { name: "Activities", href: "/activities", icon: ClipboardList },
      { name: "My Team", href: "/team", icon: Users },
    ],
  },
  {
    label: "STRATEGY & M&E",
    items: [
      { name: "Priorities & Outputs", href: "/strategy", icon: Target },
      { name: "Indicators", href: "/indicators", icon: ChartNoAxesCombined },
      { name: "Measurements", href: "/measurements", icon: FileCheck2 },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { name: "Attendance", href: "/attendance", icon: Clock3 },
      { name: "Work Logs", href: "/work-logs", icon: BriefcaseBusiness },
      { name: "Calendar", href: "/calendar", icon: CalendarDays },
      { name: "Approvals", href: "/approvals", icon: ShieldCheck, count: 8 },
    ],
  },
];

const systemNavigation: NavigationItem[] = [
  { name: "Settings", href: "/settings", icon: Settings },
  { name: "Help & Support", href: "/help", icon: CircleHelp },
];

type AppSidebarProps = {
  isOpen?: boolean;
  onNavigate?: () => void;
};

function isRouteActive(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({
  isOpen = false,
  onNavigate,
}: AppSidebarProps) {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function checkAdminAccess() {
      try {
        const response = await fetch("/api/admin/access", {
          method: "GET",
          cache: "no-store",
        });

        if (!cancelled) {
          setIsAdmin(response.ok);
        }
      } catch {
        if (!cancelled) {
          setIsAdmin(false);
        }
      }
    }

    void checkAdminAccess();

    return () => {
      cancelled = true;
    };
  }, []);

  const adminNavigation: NavigationItem[] = isAdmin
    ? [
        {
          name: "Onboarding",
          href: "/admin/onboarding",
          icon: UserRoundCheck,
        },
        {
          name: "Account access",
          href: "/admin/accounts",
          icon: ShieldCheck,
        },
      ]
    : [];

  const visibleSystemNavigation = [
    ...adminNavigation,
    ...systemNavigation,
  ];

  return (
    <aside
      className={`sidebar ${isOpen ? "sidebar-open" : ""}`}
      aria-label="Main navigation"
    >
      <div className="sidebar-brand">
        <div className="brand-icon">
          <ChartNoAxesCombined size={22} />
        </div>

        <div>
          <div className="brand-name">MEAL</div>
          <div className="brand-subtitle">
            ManagementT NETWORK
          </div>
        </div>
      </div>

      <nav className="sidebar-content">
        {navigation.map((group) => (
          <div className="nav-group" key={group.label}>
            <div className="nav-label">{group.label}</div>

            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item.href);

              return (
                <Link
                  href={item.href}
                  key={item.href}
                  onClick={onNavigate}
                  className={`nav-link ${active ? "active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{item.name}</span>

                  {item.count !== undefined && (
                    <span className="nav-count">
                      {item.count}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}

        <div className="nav-group">
          <div className="nav-label">SYSTEM</div>

          {visibleSystemNavigation.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);

            return (
              <Link
                href={item.href}
                key={item.href}
                onClick={onNavigate}
                className={`nav-link ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="sidebar-footer">
        <button
          className="organization-card"
          type="button"
          aria-label="Organization workspace"
        >
          <div className="organization-avatar">M</div>

          <div style={{ flex: 1, textAlign: "left" }}>
            <div className="organization-name">
              My Organization
            </div>

            <div className="organization-type">
              Organization workspace
            </div>
          </div>

          <ChevronDown size={15} />
        </button>
      </div>
    </aside>
  );
}