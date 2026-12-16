import { Eye, EyeOff, FolderOpen, Moon, ShieldCheck, Sun } from "lucide-react";
import type { SessionSummary } from "../types";

interface SettingsViewProps {
  theme: "light" | "dark";
  onSetTheme: (t: "light" | "dark") => void;
  blindMode: boolean;
  onToggleBlindMode: () => void;
  sessions: SessionSummary[];
  activeSessionId: string | null;
  loadingSessionSwitch: boolean;
  onSwitchSession: (sessionId: string) => void;
}

export function SettingsView({
  theme,
  onSetTheme,
  blindMode,
  onToggleBlindMode,
  sessions,
  activeSessionId,
  loadingSessionSwitch,
  onSwitchSession,
}: SettingsViewProps) {
  return (
    <div className="space-y-6 animate-fade-slide max-w-4xl">
      {/* Appearance */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Workspace Theme
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Switch between Aurora Glass (Light) and Eclipse Glass (Dark). Your preference is persisted locally.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSetTheme("light")}
            className={`glass-subtle flex items-center gap-3 rounded-2xl p-4 text-left transition ${
              theme === "light"
                ? "border-violet-500/60 ring-2 ring-violet-500/20"
                : "hover:border-violet-500/35"
            }`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/25 via-sky-400/25 to-violet-400/25 text-amber-500">
              <Sun className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Aurora Glass (Light)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Pastel mint, lavender & frosted white surfaces
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSetTheme("dark")}
            className={`glass-subtle flex items-center gap-3 rounded-2xl p-4 text-left transition ${
              theme === "dark"
                ? "border-violet-500/60 ring-2 ring-violet-500/20"
                : "hover:border-violet-500/35"
            }`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 via-sky-500/20 to-fuchsia-500/20 text-violet-400">
              <Moon className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Eclipse Glass (Dark)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Deep midnight navy with subtle violet & cyan glow
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Blind Screening & Privacy */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Blind Screening & Bias Mitigation
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-xl">
              Masks candidate names, filenames, emails, and profile links across the Hiring Workspace, Compare View, and Ask Sophtrix prompts.
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleBlindMode}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              blindMode
                ? "border-violet-500/50 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                : "glass-subtle text-[var(--text-primary)] hover:border-violet-500/35"
            }`}
          >
            {blindMode ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            {blindMode ? "Blind Mode Active" : "Enable Blind Mode"}
          </button>
        </div>

        <div className="glass-subtle rounded-xl p-4 flex items-start gap-3 text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
          <div>
            <strong className="text-[var(--text-primary)]">
              Deterministic Local Scoring & Advisory AI:
            </strong>{" "}
            All numeric candidate scores, evidence multipliers, and stability ranks are computed 100% deterministically on your backend. External LLM synthesis in Ask Sophtrix never modifies scores and automatically strips personal identifiers when Blind Screening is active.
          </div>
        </div>
      </div>

      {/* Saved Hiring Sessions */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Hiring Sessions
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Switch between persisted screening sessions stored in your database.
            </p>
          </div>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {sessions.length} saved
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="glass-subtle rounded-xl p-6 text-center text-xs text-[var(--text-secondary)]">
            No saved sessions found yet.
          </div>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const isActive = s.session_id === activeSessionId;
              return (
                <button
                  key={s.session_id}
                  type="button"
                  disabled={loadingSessionSwitch}
                  onClick={() => onSwitchSession(s.session_id)}
                  className={`glass-subtle w-full flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-left transition ${
                    isActive
                      ? "border-violet-500/50 ring-1 ring-violet-500/20"
                      : "hover:border-violet-500/35"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FolderOpen className="h-4 w-4 text-violet-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {s.role_title || "Untitled Role"}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">
                        {s.candidate_count} candidates ·{" "}
                        {s.created_at
                          ? new Date(s.created_at).toLocaleString()
                          : "Saved session"}
                      </div>
                    </div>
                  </div>
                  {isActive && (
                    <span className="rounded-lg bg-violet-500/15 border border-violet-500/35 px-2.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300 shrink-0">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
