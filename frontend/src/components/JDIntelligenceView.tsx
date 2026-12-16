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
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-10 text-center space-y-3">
        <Layers className="h-8 w-8 text-slate-500 mx-auto" />
        <h3 className="text-sm font-semibold text-slate-100">
          No Job Description Loaded
        </h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Load the 15-resume benchmark demo or upload a custom Job Description to inspect extracted requirements and realism warnings.
        </p>
        <button
          type="button"
          onClick={onOpenUploadJD}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition"
        >
          Upload or Analyze JD
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Parsed Role Specification
            </div>
            <h2 className="text-xl font-semibold text-slate-100 mt-0.5">
              {parsedJd.role_title || "Untitled Role"}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Min Experience
              </div>
              <div className="font-mono text-sm font-semibold text-slate-100">
                {parsedJd.min_experience_years} yrs
              </div>
            </div>
            <div className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Total Requirements
              </div>
              <div className="font-mono text-sm font-semibold text-slate-100">
                {parsedJd.requirements.length}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenUploadResumes}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition"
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
                className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
              >
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Synchronized Requirement Controls */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Interactive Requirement Weights (Synced with Evaluation Matrix)
            </h3>
            <span className="text-[11px] text-slate-500">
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
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        currentMode === "mandatory"
                          ? "text-emerald-400"
                          : currentMode === "preferred"
                          ? "text-cyan-400"
                          : "text-slate-600"
                      }`}
                    />
                    <span className="truncate font-medium text-slate-100">
                      {req.skill}
                    </span>
                  </div>
                  <div className="inline-flex rounded-md border border-[#1E293B] bg-[#111827] p-0.5 text-[10px]">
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
                        className={`rounded px-1.5 py-0.5 font-medium transition ${
                          currentMode === mode
                            ? "bg-emerald-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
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

        <div className="space-y-2 pt-3 border-t border-[#1E293B]">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Extracted Responsibilities (Used for Semantic & Cross-Encoder Matching)
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
            {parsedJd.responsibilities.map((resp, idx) => (
              <li key={idx}>{resp}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
