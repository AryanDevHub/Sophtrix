import {
  ArrowRight,
  CheckCircle2,
  Database,
  FileUp,
  Layers,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { ParsedJD, SessionSummary } from "../types";

interface OnboardingWorkspaceProps {
  parsedJd: ParsedJD | null;
  sessions: SessionSummary[];
  loadingDemo: boolean;
  onOpenUploadJD: () => void;
  onOpenUploadBatch: () => void;
  onLoadDemo: () => void;
  onSwitchSession: (sessionId: string) => void;
}

export function OnboardingWorkspace({
  parsedJd,
  sessions,
  loadingDemo,
  onOpenUploadJD,
  onOpenUploadBatch,
  onLoadDemo,
  onSwitchSession,
}: OnboardingWorkspaceProps) {
  return (
    <div className="space-y-6 animate-fade-slide">
      {/* Hero Glass Card */}
      <div className="rounded-3xl glass-panel p-8 md:p-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5 text-[#FF8A3D]" />
              Evidence-Grounded Candidate Evaluation Matrix
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Verify candidate capability with quoted resume proof, not keyword counts.
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Sophtrix separates proven work &amp; project experience from unverified skills lists,
              evaluates stack transferability, and keeps every ranking 100% deterministic.
            </p>
          </div>

          <button
            type="button"
            onClick={onLoadDemo}
            disabled={loadingDemo}
            className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-[#FF8A3D] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-orange-500/25 hover:brightness-105 disabled:opacity-50 transition"
          >
            {loadingDemo ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            Load 15-Resume Benchmark Demo
          </button>
        </div>

        {/* 3-Step Guided Workflow */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Step 1 */}
          <div className="rounded-2xl glass-subtle p-5 space-y-3 glass-card-interactive">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                STEP 01
              </span>
              {parsedJd && (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              )}
            </div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Add Job Description
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Paste raw JD text or upload a PDF/DOCX to extract mandatory vs. preferred skills and minimum experience.
            </p>
            <button
              type="button"
              onClick={onOpenUploadJD}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition"
            >
              <Layers className="h-3.5 w-3.5" />
              {parsedJd ? "Change JD" : "Upload or Paste JD"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Step 2 */}
          <div className="rounded-2xl glass-subtle p-5 space-y-3 glass-card-interactive">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-700 dark:text-cyan-300">
                STEP 02
              </span>
            </div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Upload Candidate Resumes
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Drag and drop 1–20 PDF or DOCX resumes to run local evidence extraction and semantic matching.
            </p>
            <button
              type="button"
              onClick={onOpenUploadBatch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition"
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload Resumes
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Step 3 */}
          <div className="rounded-2xl glass-subtle p-5 space-y-3 glass-card-interactive">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                STEP 03
              </span>
            </div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Review, Compare &amp; Shortlist
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Inspect quoted evidence snippets, compare finalists side-by-side, and export confirmed .ics interview invites.
            </p>
            <span className="inline-block text-[11px] font-medium text-[var(--text-muted)]">
              Ready after Step 02 completes
            </span>
          </div>
        </div>
      </div>

      {/* Recent Hiring Sessions */}
      {sessions.length > 0 && (
        <div className="rounded-3xl glass-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Recent Hiring Sessions
            </h3>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {sessions.length} persisted
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {sessions.slice(0, 6).map((s) => (
              <button
                key={s.session_id}
                type="button"
                onClick={() => onSwitchSession(s.session_id)}
                className="text-left rounded-2xl glass-subtle p-4 hover:border-violet-400/50 transition space-y-1.5"
              >
                <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {s.role_title || "Untitled Role"}
                </div>
                <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <span>{s.candidate_count} candidates</span>
                  <span>
                    {s.created_at
                      ? new Date(s.created_at).toLocaleDateString()
                      : ""}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
