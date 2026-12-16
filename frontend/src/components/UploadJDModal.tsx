import { useEffect, useState, type DragEvent } from "react";
import { FileUp, Loader2, Sparkles, X } from "lucide-react";
import { analyzeJD } from "../api";
import type { ParsedJD } from "../types";

interface UploadJDModalProps {
  open: boolean;
  onClose: () => void;
  onJDAnalyzed: (parsedJd: ParsedJD, jdWarnings: string[]) => void;
}

export function UploadJDModal({
  open,
  onClose,
  onJDAnalyzed,
}: UploadJDModalProps) {
  const [jdText, setJdText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setJdFile(dropped);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await analyzeJD(jdText, jdFile);
      onJDAnalyzed(res.parsed_jd, res.jd_warnings);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze JD");
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Upload or Paste Job Description"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl animate-fade-slide">
        <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Upload or Paste Job Description
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Extract mandatory vs. preferred skills, minimum experience, and realism checks.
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

        <div className="p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Paste Raw Job Description Text
            </label>
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={6}
              placeholder="Paste job description here (Role title, years of experience, Required Skills, Nice to Have)..."
              className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <div className="h-px flex-1 bg-[var(--glass-border)]" />
            <span>OR</span>
            <div className="h-px flex-1 bg-[var(--glass-border)]" />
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
            <FileUp className="h-5 w-5 text-violet-500 mb-1.5" />
            <span className="text-xs font-medium text-[var(--text-primary)]">
              {jdFile
                ? `Selected: ${jdFile.name}`
                : "Drag & drop or click to select a .pdf, .docx, or .txt JD file"}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt"
              className="hidden"
              onChange={(e) => setJdFile(e.target.files?.[0] || null)}
            />
          </label>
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
            onClick={handleSubmit}
            disabled={analyzing || (!jdText.trim() && !jdFile)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40 transition"
          >
            {analyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            Analyze & Inspect JD
          </button>
        </div>
      </div>
    </div>
  );
}
