import { useState } from "react";
import {
  Bot,
  Briefcase,
  Database,
  FileUp,
  FlaskConical,
  GitCompare,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react";

export type PrimarySection =
  | "workspace"
  | "compare"
  | "analytics"
  | "settings";

interface GlassSidebarProps {
  activeSection: PrimarySection;
  onSelectSection: (section: PrimarySection) => void;
  compareCount: number;
  onOpenCopilot: () => void;
  onOpenUploadJD: () => void;
  onOpenUploadBatch: () => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

export function GlassSidebar({
  activeSection,
  onSelectSection,
  compareCount,
  onOpenCopilot,
  onOpenUploadJD,
  onOpenUploadBatch,
  onLoadDemo,
  loadingDemo,
}: GlassSidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const navItems: {
    id: PrimarySection;
    label: string;
    icon: typeof Briefcase;
    badge?: string;
    group: "primary" | "secondary";
  }[] = [
    {
      id: "workspace",
      label: "Hiring Workspace",
      icon: Briefcase,
      group: "primary",
    },
    {
      id: "compare",
      label: "Compare Candidates",
      icon: GitCompare,
      badge: compareCount > 0 ? `${compareCount}/4` : undefined,
      group: "primary",
    },
    {
      id: "analytics",
      label: "Advanced Analytics",
      icon: FlaskConical,
      group: "secondary",
    },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      group: "secondary",
    },
  ];

  return (
    <>
      {/* Desktop Floating Vertical Glass Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 sticky top-4 h-[calc(100vh-2rem)] rounded-3xl glass-panel p-3.5 justify-between transition-[width] duration-200 ease-out ${
          collapsed ? "lg:w-[76px]" : "lg:w-60"
        }`}
      >
        <div className="space-y-5">
          {/* Brand + Collapse Toggle */}
          <div
            className={`flex items-center ${
              collapsed ? "justify-center flex-col gap-2" : "justify-between px-1.5"
            } pt-0.5`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/sophtrix-logo.png"
                alt="Sophtrix"
                className="h-9 w-9 rounded-2xl object-cover shadow-md ring-1 ring-white/50 dark:ring-white/15 shrink-0"
              />
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                    Sophtrix
                  </div>
                  <div className="text-[10px] font-medium text-[var(--text-muted)] truncate">
                    Aurora Intelligence
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-white/40 dark:hover:bg-white/10 hover:text-[var(--text-primary)] transition"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Primary Navigation" className="space-y-1.5">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Recruiter Flow
              </div>
            )}

            {navItems
              .filter((i) => i.group === "primary")
              .map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed ? item.label : undefined}
                    onClick={() => onSelectSection(item.id)}
                    className={`w-full flex items-center ${
                      collapsed ? "justify-center px-2" : "justify-between px-3"
                    } rounded-2xl py-2.5 text-xs font-semibold transition-all duration-200 ${
                      active
                        ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25"
                        : "text-[var(--text-secondary)] hover:bg-white/45 dark:hover:bg-white/5 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!collapsed && item.badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] shrink-0 ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-violet-500/15 text-violet-600 dark:text-violet-300"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

            {/* Ask Sophtrix Dedicated Entry */}
            <button
              type="button"
              title={collapsed ? "Ask Sophtrix AI" : undefined}
              onClick={onOpenCopilot}
              className={`w-full flex items-center ${
                collapsed ? "justify-center px-2" : "justify-between px-3"
              } rounded-2xl py-2.5 text-xs font-semibold border border-cyan-400/40 bg-gradient-to-r from-violet-500/10 to-cyan-500/15 text-violet-700 dark:text-cyan-300 hover:from-violet-500/20 hover:to-cyan-500/25 transition-all duration-200`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bot className="h-4 w-4 text-cyan-500 dark:text-cyan-400 shrink-0" />
                {!collapsed && <span className="truncate">Ask Sophtrix</span>}
              </span>
              {!collapsed && (
                <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-mono">
                  AI
                </span>
              )}
            </button>

            {!collapsed ? (
              <div className="px-2.5 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Intelligence &amp; System
              </div>
            ) : (
              <div className="my-2 border-t border-[var(--border-subtle)]" />
            )}

            {navItems
              .filter((i) => i.group === "secondary")
              .map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed ? item.label : undefined}
                    onClick={() => onSelectSection(item.id)}
                    className={`w-full flex items-center ${
                      collapsed ? "justify-center px-2" : "gap-2.5 px-3"
                    } rounded-2xl py-2.5 text-xs font-semibold transition-all duration-200 ${
                      active
                        ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25"
                        : "text-[var(--text-secondary)] hover:bg-white/45 dark:hover:bg-white/5 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
          </nav>
        </div>

        {/* Quick Session Actions */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
          {!collapsed ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenUploadJD}
                  className="flex items-center justify-center gap-1.5 rounded-xl glass-subtle px-2 py-2 text-[11px] font-semibold text-[var(--text-primary)] hover:border-violet-400/50 transition"
                >
                  <Layers className="h-3.5 w-3.5 text-violet-500" />
                  New JD
                </button>
                <button
                  type="button"
                  onClick={onOpenUploadBatch}
                  className="flex items-center justify-center gap-1.5 rounded-xl glass-subtle px-2 py-2 text-[11px] font-semibold text-[var(--text-primary)] hover:border-cyan-400/50 transition"
                >
                  <FileUp className="h-3.5 w-3.5 text-cyan-500" />
                  Upload
                </button>
              </div>
              <button
                type="button"
                onClick={onLoadDemo}
                disabled={loadingDemo}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#FF8A3D] px-3 py-2 text-xs font-semibold text-white shadow-md shadow-orange-500/25 hover:brightness-105 disabled:opacity-50 transition"
              >
                <Database className="h-3.5 w-3.5 shrink-0" />
                {loadingDemo ? "Loading Demo..." : "Load 15-Resume Demo"}
              </button>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                title="New Job Description"
                onClick={onOpenUploadJD}
                className="rounded-xl glass-subtle p-2 text-violet-500 hover:border-violet-400/50 transition"
              >
                <Layers className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Upload Resumes"
                onClick={onOpenUploadBatch}
                className="rounded-xl glass-subtle p-2 text-cyan-500 hover:border-cyan-400/50 transition"
              >
                <FileUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Load 15-Resume Demo"
                onClick={onLoadDemo}
                disabled={loadingDemo}
                className="rounded-xl bg-[#FF8A3D] p-2 text-white shadow-md shadow-orange-500/25 hover:brightness-105 disabled:opacity-50 transition"
              >
                <Database className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile / Tablet Compact Navigation */}
      <div className="lg:hidden flex items-center justify-between gap-2 rounded-2xl glass-panel px-3 py-2 overflow-x-auto w-full">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`inline-flex whitespace-nowrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-violet-600 text-white shadow"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>
    </>
  );
}
