import { useEffect, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { analyzeJD } from "../api";
import type { JDRequirement, ParsedJD } from "../types";

interface UploadJDModalProps {
  open: boolean;
  onClose: () => void;
  initialParsedJd?: ParsedJD | null;
  initialJdWarnings?: string[];
  onJDAnalyzed: (
    parsedJd: ParsedJD,
    jdWarnings: string[],
    openBatchAfter?: boolean
  ) => void;
}

export function UploadJDModal({
  open,
  onClose,
  initialParsedJd = null,
  initialJdWarnings = [],
  onJDAnalyzed,
}: UploadJDModalProps) {
  const [jdText, setJdText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jdWarnings, setJdWarnings] = useState<string[]>(initialJdWarnings);

  // Editable auto-filled fields
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [roleTitle, setRoleTitle] = useState("");
  const [minExp, setMinExp] = useState<string>("0");
  const [mandatorySkills, setMandatorySkills] = useState<string[]>([]);
  const [preferredSkills, setPreferredSkills] = useState<string[]>([]);
  const [responsibilitiesText, setResponsibilitiesText] = useState("");
  const [newMandSkill, setNewMandSkill] = useState("");
  const [newPrefSkill, setNewPrefSkill] = useState("");

  useEffect(() => {
    if (!open) return;
    if (initialParsedJd) {
      setRoleTitle(initialParsedJd.role_title || "");
      setMinExp(String(initialParsedJd.min_experience_years ?? 0));
      setMandatorySkills(initialParsedJd.required_skills || []);
      setPreferredSkills(initialParsedJd.preferred_skills || []);
      setResponsibilitiesText((initialParsedJd.responsibilities || []).join("\n"));
      setJdText(initialParsedJd.raw_text || "");
      setJdWarnings(initialJdWarnings || []);
      setHasAnalyzed(true);
    } else {
      setHasAnalyzed(false);
      setJdWarnings([]);
    }
    setError(null);
  }, [open, initialParsedJd, initialJdWarnings]);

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

  const handleAnalyze = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await analyzeJD(jdText, jdFile);
      const p = res.parsed_jd;
      setRoleTitle(p.role_title || "");
      setMinExp(String(p.min_experience_years ?? 0));
      setMandatorySkills(p.required_skills || []);
      setPreferredSkills(p.preferred_skills || []);
      setResponsibilitiesText((p.responsibilities || []).join("\n"));
      if (p.raw_text && !jdText.trim()) {
        setJdText(p.raw_text);
      }
      setJdWarnings(res.jd_warnings || []);
      setHasAnalyzed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze JD");
    } finally {
      setAnalyzing(false);
    }
  };

  const addSkill = (kind: "mandatory" | "preferred") => {
    const raw = (kind === "mandatory" ? newMandSkill : newPrefSkill).trim();
    if (!raw) return;
    if (kind === "mandatory") {
      if (!mandatorySkills.some((s) => s.toLowerCase() === raw.toLowerCase())) {
        setMandatorySkills((prev) => [...prev, raw]);
      }
      setPreferredSkills((prev) =>
        prev.filter((s) => s.toLowerCase() !== raw.toLowerCase())
      );
      setNewMandSkill("");
    } else {
      if (!preferredSkills.some((s) => s.toLowerCase() === raw.toLowerCase())) {
        setPreferredSkills((prev) => [...prev, raw]);
      }
      setMandatorySkills((prev) =>
        prev.filter((s) => s.toLowerCase() !== raw.toLowerCase())
      );
      setNewPrefSkill("");
    }
  };

  const buildEditedJD = (): ParsedJD => {
    const parsedYears = Math.max(0, Number.parseFloat(minExp) || 0);
    const responsibilities = responsibilitiesText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
      .filter(Boolean);

    const requirements: JDRequirement[] = [
      ...mandatorySkills.map((skill) => ({
        skill,
        importance: 2.0,
        weight: 2.0,
        source_text: "Edited in JD Builder",
      })),
      ...preferredSkills.map((skill) => ({
        skill,
        importance: 1.0,
        weight: 1.0,
        source_text: "Edited in JD Builder",
      })),
    ];

    const compiledRaw =
      jdText.trim() ||
      [
        roleTitle || "Untitled Role",
        `Minimum Experience: ${parsedYears} years`,
        "Responsibilities",
        ...responsibilities.map((r) => `- ${r}`),
        "Required Skills",
        mandatorySkills.join(", "),
        "Nice to Have",
        preferredSkills.join(", "),
      ].join("\n");

    return {
      role_title: roleTitle.trim() || "Untitled Role",
      min_experience_years: parsedYears,
      responsibilities,
      requirements,
      required_skills: mandatorySkills,
      preferred_skills: preferredSkills,
      raw_text: compiledRaw,
    };
  };

  const handleSave = (openBatchAfter: boolean) => {
    if (!roleTitle.trim() && mandatorySkills.length === 0 && preferredSkills.length === 0) {
      setError("Please analyze a JD or enter a role title and at least one skill.");
      return;
    }
    onJDAnalyzed(buildEditedJD(), jdWarnings, openBatchAfter);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Upload or Edit Job Description"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-fade-slide">
        <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Upload, Paste &amp; Edit Job Description
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Analyze a JD to auto-fill role, experience, skills, and responsibilities—then edit anything before matching.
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {/* Step 1: Paste or Upload Raw JD */}
          <div className="space-y-2.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              1. Paste JD Text or Upload File (.pdf / .docx / .txt)
            </label>
            <textarea
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              rows={4}
              placeholder="Paste raw job description here (Role title, years of experience, Required Skills, Nice to Have)..."
              className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed px-3.5 py-2 text-xs font-medium transition ${
                  isDragging
                    ? "border-violet-500 bg-violet-500/10"
                    : "border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] text-[var(--text-primary)] hover:border-violet-500/50"
                }`}
              >
                <FileUp className="h-3.5 w-3.5 text-violet-500" />
                <span>{jdFile ? jdFile.name : "Upload JD (.pdf, .docx, .txt)"}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  className="hidden"
                  onChange={(e) => setJdFile(e.target.files?.[0] || null)}
                />
              </label>

              <button
                type="button"
                onClick={() => void handleAnalyze()}
                disabled={analyzing || (!jdText.trim() && !jdFile)}
                className="inline-flex items-center gap-1.5 rounded-xl btn-aurora-ai px-4 py-2 text-xs font-semibold disabled:opacity-40"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Analyze &amp; Auto-Fill JD
              </button>
            </div>
          </div>

          {jdWarnings.length > 0 && (
            <div className="space-y-1.5">
              {jdWarnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500 mt-0.5 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Step 2: Editable Auto-Filled Structured Fields */}
          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                2. {hasAnalyzed ? "Auto-Filled Requirements (Editable)" : "Or Fill Requirements Manually"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-[11px] text-[var(--text-secondary)]">
                  Role Title
                </label>
                <input
                  type="text"
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder="e.g., Senior Backend & AI Engineer"
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-secondary)]">
                  Min Experience (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={minExp}
                  onChange={(e) => setMinExp(e.target.value)}
                  className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Mandatory Skills */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Mandatory Skills (2.0x weight)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {mandatorySkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() =>
                        setMandatorySkills((prev) => prev.filter((s) => s !== skill))
                      }
                      aria-label={`Remove ${skill}`}
                      className="hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMandSkill}
                  onChange={(e) => setNewMandSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill("mandatory");
                    }
                  }}
                  placeholder="Add mandatory skill (e.g., Python)"
                  className="flex-1 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-emerald-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addSkill("mandatory")}
                  className="inline-flex items-center gap-1 rounded-xl glass-subtle px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* Preferred Skills */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                Preferred / Nice-to-Have Skills (1.0x weight)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {preferredSkills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/12 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() =>
                        setPreferredSkills((prev) => prev.filter((s) => s !== skill))
                      }
                      aria-label={`Remove ${skill}`}
                      className="hover:text-rose-500"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPrefSkill}
                  onChange={(e) => setNewPrefSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill("preferred");
                    }
                  }}
                  placeholder="Add preferred skill (e.g., Redis)"
                  className="flex-1 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-sky-500/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addSkill("preferred")}
                  className="inline-flex items-center gap-1 rounded-xl glass-subtle px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500/45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* Responsibilities */}
            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--text-secondary)]">
                Responsibilities (one per line)
              </label>
              <textarea
                value={responsibilitiesText}
                onChange={(e) => setResponsibilitiesText(e.target.value)}
                rows={3}
                placeholder="Design and maintain FastAPI microservices..."
                className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--glass-border)] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            className="rounded-xl glass-subtle px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 transition"
          >
            Save JD
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-xl glass-pill-active px-4 py-2 text-xs font-semibold hover:brightness-105 transition"
          >
            Save &amp; Upload Resumes
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
