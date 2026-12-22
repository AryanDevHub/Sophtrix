import { Bot, Eye, EyeOff, LogOut, Moon, Search, Sun } from "lucide-react";
import type { AuthUser, SessionSummary } from "../types";
import type { ThemeMode } from "../hooks/useTheme";

interface TopHeaderProps {
  roleTitle: string;
  sessionId: string | null;
  sessions: SessionSummary[];
  loadingSessionSwitch: boolean;
  onSwitchSession: (sessionId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  blindMode: boolean;
  onToggleBlindMode: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCopilot: () => void;
  user?: AuthUser | null;
  onSignOut?: () => void;
}

export function TopHeader({
  roleTitle,
  sessionId,
  sessions,
  loadingSessionSwitch,
  onSwitchSession,
  searchQuery,
  onSearchChange,
  blindMode,
  onToggleBlindMode,
  theme,
  onToggleTheme,
  onOpenCopilot,
  user,
  onSignOut,
}: TopHeaderProps) {
  return (
    <header className="rounded-3xl glass-panel px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Active Session Context */}
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Active Hiring Session
          </div>
          <div className="text-sm font-bold text-[var(--text-primary)] truncate">
            {roleTitle || "Ready to Screen"}
          </div>
        </div>

        {sessions.length > 0 && (
          <select
            aria-label="Switch hiring session"
            value={sessionId ?? ""}
            onChange={(e) => onSwitchSession(e.target.value)}
            disabled={loadingSessionSwitch}
            className="max-w-[230px] rounded-xl glass-subtle px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          >
            {sessions.map((s) => {
              const dateLabel = s.created_at
                ? new Date(s.created_at).toLocaleDateString()
                : "";
              return (
                <option
                  key={s.session_id}
                  value={s.session_id}
                  className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                >
                  {(s.role_title || s.session_id).slice(0, 26)} ({s.candidate_count}) •{" "}
                  {dateLabel}
                </option>
              );
            })}
          </select>
        )}
      </div>

      {/* Right: Search, Ask Sophtrix, Blind Toggle, Theme Toggle */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative hidden sm:block">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search candidates or skills..."
            className="w-52 rounded-xl glass-subtle pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
          />
        </div>

        <button
          type="button"
          onClick={onOpenCopilot}
          className="inline-flex items-center gap-1.5 rounded-xl btn-aurora-ai px-3.5 py-1.5 text-xs font-semibold"
        >
          <Bot className="h-3.5 w-3.5" />
          Ask Sophtrix
        </button>

        <button
          type="button"
          onClick={onToggleBlindMode}
          aria-pressed={blindMode}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
            blindMode
              ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40"
              : "glass-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {blindMode ? (
            <EyeOff className="h-3.5 w-3.5" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          {blindMode ? "Blind: ON" : "Blind: OFF"}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            theme === "dark" ? "Switch to Aurora Light Theme" : "Switch to Eclipse Dark Theme"
          }
          title={
            theme === "dark" ? "Switch to Aurora Light Theme" : "Switch to Eclipse Dark Theme"
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-xl glass-subtle text-[var(--text-primary)] hover:border-violet-400/50 transition"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-violet-600" />
          )}
        </button>

        {user && onSignOut && (
          <div className="inline-flex items-center gap-1.5 rounded-xl glass-subtle pl-2.5 pr-1 py-1">
            <span className="max-w-[110px] truncate text-[11px] font-semibold text-[var(--text-primary)]">
              {user.is_guest ? "Guest" : user.name.split(" ")[0]}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-rose-500/15 hover:text-rose-500 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
