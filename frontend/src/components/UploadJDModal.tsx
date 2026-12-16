import { useState, type DragEvent } from "react";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-xl border border-[#1E293B] bg-[#111827] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1E293B] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Upload or Paste Job Description
            </h2>
            <p className="text-xs text-slate-400">
              Extract mandatory vs. preferred skills, minimum experience, and realism checks.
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

        <div className="p-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium uppercase tracking-wider text-slate-400">
              Paste Raw Job Description Text
            </label>
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={6}
              placeholder="Paste job description here (Role title, years of experience, Required Skills, Nice to Have)..."
              className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <div className="h-px flex-1 bg-[#1E293B]" />
            <span>OR</span>
            <div className="h-px flex-1 bg-[#1E293B]" />
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition ${
              isDragging
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-[#334155] bg-[#090D16] hover:border-emerald-500/50"
            }`}
          >
            <FileUp className="h-5 w-5 text-slate-400 mb-1.5" />
            <span className="text-xs font-medium text-slate-200">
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
            onClick={handleSubmit}
            disabled={analyzing || (!jdText.trim() && !jdFile)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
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
