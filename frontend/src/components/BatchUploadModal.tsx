import { useEffect, useMemo, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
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

type FileUploadStatus = "ready" | "processing" | "success" | "error";

interface TrackedFile {
  file: File;
  status: FileUploadStatus;
  note?: string;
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
  const [trackedFiles, setTrackedFiles] = useState<TrackedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [screening, setScreening] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialParsedJd) {
      setParsedJd(initialParsedJd);
      setJdWarnings(initialJdWarnings);
      setJdText(initialParsedJd.raw_text || "");
    }
  }, [open, initialParsedJd, initialJdWarnings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const duplicateNames = useMemo(() => {
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const item of trackedFiles) {
      const key = item.file.name.toLowerCase();
      if (seen.has(key)) dupes.add(item.file.name);
      seen.add(key);
    }
    return Array.from(dupes);
  }, [trackedFiles]);

  if (!open) return null;

  const addFiles = (files: File[]) => {
    const valid = files.filter((f) => {
      const lower = f.name.toLowerCase();
      return lower.endsWith(".pdf") || lower.endsWith(".docx");
    });
    if (valid.length < files.length) {
      setError("Some files were skipped. Only .pdf and .docx resumes are supported.");
    } else {
      setError(null);
    }
    setTrackedFiles((prev) => [
      ...prev,
      ...valid.map((file) => ({ file, status: "ready" as const })),
    ]);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleRemoveFile = (index: number) => {
    setTrackedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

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
    if (!parsedJd || trackedFiles.length === 0) return;
    setError(null);
    setScreening(true);
    setProgressPct(25);
    setTrackedFiles((prev) =>
      prev.map((item) => ({ ...item, status: "processing", note: "Parsing & scoring..." }))
    );

    const timer = window.setInterval(() => {
      setProgressPct((p) => (p < 85 ? p + 10 : p));
    }, 350);

    try {
      const session = await screenBatch(
        parsedJd,
        trackedFiles.map((t) => t.file),
        weights
      );
      window.clearInterval(timer);
      setProgressPct(100);
      setTrackedFiles((prev) =>
        prev.map((item) => {
          const matched = session.candidates.find(
            (c) => c.file_name === item.file.name
          );
          return {
            ...item,
            status: "success",
            note: matched
              ? `${matched.candidate_name} · ${matched.final_score.toFixed(1)}%`
              : "Parsed & scored",
          };
        })
      );
      onSessionLoaded(session);
      onClose();
    } catch (err) {
      window.clearInterval(timer);
      setProgressPct(0);
      const msg = err instanceof Error ? err.message : "Batch screening failed";
      setError(msg);
      setTrackedFiles((prev) =>
        prev.map((item) => ({ ...item, status: "error", note: msg }))
      );
    } finally {
      setScreening(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="New Screening Batch"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl animate-fade-slide">
        <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              New Screening Batch
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Analyze a job description and upload .pdf or .docx resumes for deterministic scoring.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              <span>{error}</span>
              {parsedJd && trackedFiles.length > 0 && !screening && (
                <button
                  type="button"
                  onClick={handleRunBatch}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/35 px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-500/15"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
            </div>
          )}

          {duplicateNames.length > 0 && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
              <span>
                Duplicate filename detected: {duplicateNames.join(", ")}. Remove duplicates if unintended.
              </span>
            </div>
          )}

          {/* Step 1: JD */}
          <div className="space-y-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              1. Job Description (Paste Text or Upload .pdf / .docx)
            </label>
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={4}
              placeholder="Paste job description here (Role title, years of experience, Required Skills, Nice to Have)..."
              className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="glass-subtle inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-violet-500/40 transition">
                <FileUp className="h-3.5 w-3.5 text-violet-500" />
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3.5 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 transition"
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
            <div className="glass-subtle rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {parsedJd.role_title || "Untitled Role"}
                </span>
                <span className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2.5 py-0.5 text-xs font-mono text-[var(--text-secondary)]">
                  Min {parsedJd.min_experience_years} yrs
                </span>
              </div>
              {jdWarnings.length > 0 && (
                <div className="space-y-1">
                  {jdWarnings.map((w, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-xs text-amber-800 dark:text-amber-200"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {parsedJd.required_skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg bg-emerald-500/12 border border-emerald-500/30 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    {s} (Mandatory)
                  </span>
                ))}
                {parsedJd.preferred_skills.map((s) => (
                  <span
                    key={s}
                    className="rounded-lg bg-sky-500/12 border border-sky-500/30 px-2 py-0.5 text-xs text-sky-700 dark:text-sky-300"
                  >
                    {s} (Preferred)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: Resumes */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                2. Candidate Resumes (.pdf / .docx)
              </label>
              {trackedFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTrackedFiles([])}
                  className="text-[11px] font-medium text-[var(--text-muted)] hover:text-rose-500 transition"
                >
                  Clear all ({trackedFiles.length})
                </button>
              )}
            </div>

            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-6 text-center transition ${
                isDragging
                  ? "border-violet-500 bg-violet-500/10 scale-[1.01]"
                  : "border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] hover:border-violet-500/50"
              }`}
            >
              <FileUp className="h-6 w-6 text-violet-500 mb-2" />
              <span className="text-xs font-medium text-[var(--text-primary)]">
                Drag &amp; drop or click to select resumes (no limit per batch)
              </span>
              <span className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Supports unlimited .pdf and .docx resumes in one batch
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    addFiles(Array.from(e.target.files));
                  }
                }}
              />
            </label>

            {screening && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                  <span>Parsing & evaluating {trackedFiles.length} resumes...</span>
                  <span className="font-mono">{progressPct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--glass-subtle-bg)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-sky-400 transition-[width] duration-200 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {trackedFiles.length > 0 && (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {trackedFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="glass-subtle flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {item.file.name}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                        {(item.file.size / 1024).toFixed(0)} KB
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === "processing" && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-500" />
                      )}
                      {item.status === "success" && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                      {item.status === "error" && (
                        <XCircle className="h-3.5 w-3.5 text-rose-500" />
                      )}
                      {item.note && (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {item.note}
                        </span>
                      )}
                      {!screening && (
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          aria-label={`Remove ${item.file.name}`}
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:text-rose-500 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--glass-border)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleRunBatch}
            disabled={screening || !parsedJd || trackedFiles.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40 transition"
          >
            {screening && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Run Evaluation Matrix ({trackedFiles.length})
          </button>
        </div>
      </div>
    </div>
  );
}
