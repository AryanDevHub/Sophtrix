import { AlertTriangle, ArrowRight, CheckCircle2, FileUp, Layers } from "lucide-react";
import type { ParsedJD, SkillToggleMode } from "../types";

interface JDIntelligenceViewProps {
  parsedJd: ParsedJD | null;
  jdWarnings: string[];
  skillOverrides: Record<string, SkillToggleMode>;
  onSkillToggle: (skill: string, mode: SkillToggleMode) => void;
  onOpenUploadJD: () => void;
  onOpenUploadResumes: () => void;
}

export function JDIntelligenceView({
  parsedJd,
  jdWarnings,
  skillOverrides,
  onSkillToggle,
  onOpenUploadJD,
  onOpenUploadResumes,
}: JDIntelligenceViewProps) {
  if (!parsedJd) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
        <Layers className="h-8 w-8 text-[var(--text-muted)] mx-auto" />
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          No Job Description Loaded
        </h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          Load the 15-resume benchmark demo or upload a custom Job Description to inspect extracted requirements and realism warnings.
        </p>
        <button
          type="button"
          onClick={onOpenUploadJD}
          className="rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition"
        >
          Upload or Analyze JD
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-border)] pb-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Parsed Role Specification
            </div>
            <h2 className="text-xl font-semibold text-[var(--text-primary)] mt-0.5">
              {parsedJd.role_title || "Untitled Role"}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="glass-subtle rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Min Experience
              </div>
              <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                {parsedJd.min_experience_years} yrs
              </div>
            </div>
            <div className="glass-subtle rounded-xl px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Total Requirements
              </div>
              <div className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                {parsedJd.requirements.length}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenUploadResumes}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition"
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload Resumes for This JD
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {jdWarnings.length > 0 && (
          <div className="space-y-2">
            {jdWarnings.map((w, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Synchronized Requirement Controls */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Interactive Requirement Weights (Synced with Hiring Workspace)
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Mandatory = 2.0x • Preferred = 1.0x • Off = 0.0x
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {parsedJd.requirements.map((req) => {
              const defaultMode: SkillToggleMode =
                req.weight >= 2 ? "mandatory" : "preferred";
              const currentMode = skillOverrides[req.skill] ?? defaultMode;
              return (
                <div
                  key={req.skill}
                  className="glass-subtle flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        currentMode === "mandatory"
                          ? "text-emerald-500"
                          : currentMode === "preferred"
                          ? "text-sky-500"
                          : "text-[var(--text-muted)]"
                      }`}
                    />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {req.skill}
                    </span>
                  </div>
                  <div className="inline-flex rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] p-0.5 text-[10px]">
                    {(
                      [
                        ["mandatory", "Mand"],
                        ["preferred", "Pref"],
                        ["ignored", "Off"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSkillToggle(req.skill, mode)}
                        className={`rounded-md px-2 py-0.5 font-medium transition ${
                          currentMode === mode
                            ? "bg-violet-600 text-white font-semibold"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 pt-3 border-t border-[var(--glass-border)]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Extracted Responsibilities (Used for Semantic & Cross-Encoder Matching)
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-[var(--text-secondary)]">
            {parsedJd.responsibilities.map((resp, idx) => (
              <li key={idx}>{resp}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
