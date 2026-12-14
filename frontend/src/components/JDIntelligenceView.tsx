import { AlertTriangle, CheckCircle2, Layers } from "lucide-react";
import type { ParsedJD } from "../types";

interface JDIntelligenceViewProps {
  parsedJd: ParsedJD | null;
  jdWarnings: string[];
  onOpenUpload: () => void;
}

export function JDIntelligenceView({
  parsedJd,
  jdWarnings,
  onOpenUpload,
}: JDIntelligenceViewProps) {
  if (!parsedJd) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
        <Layers className="h-8 w-8 text-slate-400 mx-auto" />
        <h3 className="text-sm font-semibold text-slate-900">
          No Job Description Loaded
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Load the 15-resume benchmark demo or upload a custom Job Description to inspect extracted requirements and realism warnings.
        </p>
        <button
          onClick={onOpenUpload}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          Analyze New JD
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Parsed Role Specification
            </div>
            <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
              {parsedJd.role_title || "Untitled Role"}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Min Experience
              </div>
              <div className="font-mono text-sm font-semibold text-slate-900">
                {parsedJd.min_experience_years} yrs
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Total Requirements
              </div>
              <div className="font-mono text-sm font-semibold text-slate-900">
                {parsedJd.requirements.length}
              </div>
            </div>
          </div>
        </div>

        {jdWarnings.length > 0 && (
          <div className="space-y-2">
            {jdWarnings.map((w, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mandatory Requirements (Weight 2.0x)
            </h3>
            <div className="flex flex-wrap gap-2">
              {parsedJd.required_skills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Preferred / Nice-to-Have (Weight 1.0x)
            </h3>
            <div className="flex flex-wrap gap-2">
              {parsedJd.preferred_skills.length > 0 ? (
                parsedJd.preferred_skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">None specified</span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-100">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Extracted Responsibilities (Used for Semantic & Cross-Encoder Matching)
          </h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700">
            {parsedJd.responsibilities.map((resp, idx) => (
              <li key={idx}>{resp}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
