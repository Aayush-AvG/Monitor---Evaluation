
"use client";

import { useState } from "react";

import { AppSidebar } from "./app-sidebar";
import { AppHeader } from "./app-header";

type AppShellProps = {
  children: React.ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  function closeSidebar() {
    setSidebarOpen(false);
  }

  return (
    <div className="app-shell">
      <AppSidebar
        isOpen={sidebarOpen}
        onNavigate={closeSidebar}
      />

      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={closeSidebar}
        />
      )}

      <div className="main-area">
        <AppHeader
          onMenuClick={() => setSidebarOpen((open) => !open)}
        />

        <main>{children}</main>
      </div>
    </div>
  );
}
