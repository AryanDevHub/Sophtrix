import { useEffect, useState } from "react";
import { AlertTriangle, FileUp, Loader2, Sparkles, X } from "lucide-react";
import { analyzeJD, screenBatch } from "../api";
import type { ParsedJD, ScoringWeights, ScreeningSessionResponse } from "../types";

interface BatchUploadModalProps {
  open: boolean;
  onClose: () => void;
  weights: ScoringWeights;
  initialParsedJd?: ParsedJD | null;
  initialJdWarnings?: string[];
  onSessionLoaded: (session: ScreeningSessionResponse) => void;
}

export function BatchUploadModal({
  open,
  onClose,
  weights,
  initialParsedJd = null,
  initialJdWarnings = [],
  onSessionLoaded,
}: BatchUploadModalProps) {
  const [jdText, setJdText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [parsedJd, setParsedJd] = useState<ParsedJD | null>(initialParsedJd);
  const [jdWarnings, setJdWarnings] = useState<string[]>(initialJdWarnings);
  const [resumeFiles, setResumeFiles] = useState<File[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [screening, setScreening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialParsedJd) {
      setParsedJd(initialParsedJd);
      setJdWarnings(initialJdWarnings);
      setJdText(initialParsedJd.raw_text || "");
    }
  }, [open, initialParsedJd, initialJdWarnings]);

  if (!open) return null;

  const handleAnalyzeJD = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await analyzeJD(jdText, jdFile);
      setParsedJd(res.parsed_jd);
      setJdWarnings(res.jd_warnings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze JD");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunBatch = async () => {
    if (!parsedJd || resumeFiles.length === 0) return;
    setError(null);
    setScreening(true);
    try {
      const session = await screenBatch(parsedJd, resumeFiles, weights);
      onSessionLoaded(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch screening failed");
    } finally {
      setScreening(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-xl border border-[#1E293B] bg-[#111827] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1E293B] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              New Screening Batch
            </h2>
            <p className="text-xs text-slate-400">
              Analyze a job description and upload .pdf or .docx resumes for local deterministic scoring.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
              1. Job Description (Paste Text or Upload .pdf / .docx)
            </label>
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={5}
              placeholder="Paste job description here (Role title, years of experience, Required Skills, Nice to Have)..."
              className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600">
                <FileUp className="h-3.5 w-3.5" />
                {jdFile ? jdFile.name : "Upload JD File (.pdf/.docx)"}
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                  onChange={(e) => setJdFile(e.target.files?.[0] || null)}
                />
              </label>

              <button
                type="button"
                onClick={handleAnalyzeJD}
                disabled={analyzing || (!jdText.trim() && !jdFile)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Analyze JD
              </button>
            </div>
          </div>

          {parsedJd && (
            <div className="rounded-lg border border-[#1E293B] bg-[#090D16] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-100">
                  {parsedJd.role_title || "Untitled Role"}
                </span>
                <span className="rounded-md bg-[#111827] px-2 py-0.5 text-xs font-mono text-slate-300 border border-[#1E293B]">
                  Min {parsedJd.min_experience_years} yrs
                </span>
              </div>
              {jdWarnings.length > 0 && (
                <div className="space-y-1">
                  {jdWarnings.map((w, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-md bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-xs text-amber-200"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400 mt-0.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {parsedJd.required_skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-xs font-medium text-emerald-300"
                  >
                    {s} (Mandatory)
                  </span>
                ))}
                {parsedJd.preferred_skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-md bg-cyan-500/10 border border-cyan-500/30 px-2 py-0.5 text-xs text-cyan-300"
                  >
                    {s} (Preferred)
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
              2. Candidate Resumes (.pdf / .docx)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#334155] bg-[#090D16] px-4 py-6 text-center hover:border-emerald-500/50 transition">
              <FileUp className="h-6 w-6 text-slate-400 mb-2" />
              <span className="text-xs font-medium text-slate-300">
                {resumeFiles.length > 0
                  ? `${resumeFiles.length} resume(s) selected`
                  : "Click to select 1–20 candidate resumes (.pdf, .docx)"}
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => setResumeFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#1E293B] bg-[#090D16] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRunBatch}
            disabled={screening || !parsedJd || resumeFiles.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
          >
            {screening && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Run Evaluation Matrix
          </button>
        </div>
      </div>
    </div>
  );
}
