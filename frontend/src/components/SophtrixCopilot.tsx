import { useEffect, useState } from "react";
import {
  Bot,
  Loader2,
  Quote,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { askSophtrixCopilot } from "../api";
import type {
  CopilotAskResponse,
  EngineMode,
  ScoringWeights,
  SkillToggleMode,
} from "../types";

interface SophtrixCopilotProps {
  open: boolean;
  sessionId: string | null;
  blindMode: boolean;
  weights: ScoringWeights;
  skillOverrides: Record<string, SkillToggleMode>;
  onClose: () => void;
  onSelectCandidate: (candidateId: string) => void;
}

const STARTER_PILLS = [
  "Why is #1 ranked above #2?",
  "Which candidates meet all mandatory requirements?",
  "Who has demonstrated Docker & FastAPI?",
  "Which candidates require manual verification?",
];

function engineBadgeMeta(mode: EngineMode) {
  if (mode === "llm_verified") {
    return {
      label: "LLM Verified",
      cls: "border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300",
    };
  }
  if (mode === "bge_deterministic") {
    return {
      label: "BGE Deterministic",
      cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    };
  }
  return {
    label: "Keyword Deterministic",
    cls: "border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300",
  };
}

export function SophtrixCopilot({
  open,
  sessionId,
  blindMode,
  weights,
  skillOverrides,
  onClose,
  onSelectCandidate,
}: SophtrixCopilotProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<CopilotAskResponse | null>(null);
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

  const handleAsk = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || !sessionId) return;
    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const res = await askSophtrixCopilot(sessionId, {
        question: trimmed,
        blind_mode: blindMode,
        weights,
        skill_overrides: skillOverrides,
      });
      setResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copilot request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Ask Sophtrix AI Assistant"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong flex h-full w-full max-w-2xl flex-col border-l border-[var(--glass-border)] shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/35 bg-gradient-to-br from-violet-500/20 to-sky-500/20 text-violet-600 dark:text-violet-300 shadow-sm">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Ask Sophtrix — Evidence-Grounded Copilot
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Citation-verified • Prompt-injection guarded • Deterministic fallback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask Sophtrix"
            className="rounded-xl p-2 text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!sessionId ? (
            <div className="glass-subtle rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              Load or create a hiring session first to ask Sophtrix about candidates, rankings, or interview prep.
            </div>
          ) : (
            <>
              {/* Starter Pills */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Suggested Questions
                </div>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PILLS.map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => void handleAsk(pill)}
                      className="glass-subtle rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] hover:border-violet-500/40 hover:text-violet-600 dark:hover:text-violet-300 transition text-left"
                    >
                      {pill}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}

              {loading && (
                <div className="glass-subtle flex items-center gap-2.5 rounded-2xl p-5 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
                  Verifying resume evidence and computing grounded explanation...
                </div>
              )}

              {response && !loading && (
                <div className="space-y-4 animate-fade-slide">
                  {/* Engine & Privacy Banner */}
                  <div className="glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          engineBadgeMeta(response.engine_mode).cls
                        }`}
                      >
                        {engineBadgeMeta(response.engine_mode).label}
                      </span>
                      <span className="rounded-lg border border-[var(--glass-border)] bg-[var(--glass-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {response.intent}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>{response.privacy_notice}</span>
                    </div>
                  </div>

                  {/* AI Explanation */}
                  <div className="glass-panel rounded-2xl p-4 space-y-2 border-l-4 border-l-violet-500/70">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        Grounded Explanation
                      </div>
                      <span className="text-[10px] font-medium text-[var(--text-muted)]">
                        Advisory synthesis
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-line">
                      {response.answer}
                    </p>
                  </div>

                  {/* Score Breakdown Comparison (if ranking_explanation) */}
                  {response.score_comparisons.length > 0 && (
                    <div className="glass-panel rounded-2xl overflow-hidden">
                      <div className="border-b border-[var(--glass-border)] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Deterministic Score Comparison
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] text-[var(--text-secondary)]">
                            <tr>
                              <th className="px-3 py-2 font-medium">Candidate</th>
                              <th className="px-3 py-2 font-medium text-right">Final</th>
                              <th className="px-3 py-2 font-medium text-right">Skills</th>
                              <th className="px-3 py-2 font-medium text-right">Sem</th>
                              <th className="px-3 py-2 font-medium text-right">Exp</th>
                              <th className="px-3 py-2 font-medium text-right">Cov</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--glass-border)] font-mono">
                            {response.score_comparisons.map((sc) => (
                              <tr
                                key={sc.candidate_id}
                                onClick={() => onSelectCandidate(sc.candidate_id)}
                                className="cursor-pointer hover:bg-[var(--glass-subtle-bg)] transition"
                              >
                                <td className="px-3 py-2 font-sans font-semibold text-[var(--text-primary)]">
                                  #{sc.rank} {sc.candidate_name}
                                </td>
                                <td className="px-3 py-2 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {sc.final_score.toFixed(1)}%
                                </td>
                                <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                                  {sc.skills_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                                  {sc.semantic_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                                  {sc.experience_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-sky-600 dark:text-sky-300">
                                  {sc.evidence_coverage_score.toFixed(0)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Verified Facts & Clickable Citations */}
                  <div className="glass-panel rounded-2xl p-4 space-y-3 border-l-4 border-l-emerald-500/70">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        <Quote className="h-3.5 w-3.5" />
                        Verified Resume Evidence ({response.citations.length})
                      </div>
                      <span className="text-[10px] font-medium text-[var(--text-muted)]">
                        Direct source quotes
                      </span>
                    </div>

                    {response.verified_facts.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--text-primary)]">
                        {response.verified_facts.map((fact, idx) => (
                          <li key={idx}>{fact}</li>
                        ))}
                      </ul>
                    )}

                    {response.citations.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {response.citations.map((cit, idx) => (
                          <button
                            key={`${cit.candidate_id}-${idx}`}
                            type="button"
                            onClick={() => onSelectCandidate(cit.candidate_id)}
                            className="glass-subtle w-full text-left rounded-xl p-3 hover:border-emerald-500/45 transition space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {cit.candidate_name} →
                              </span>
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {cit.strength_label} • {cit.section}
                              </span>
                            </div>
                            <p className="text-[11px] italic text-[var(--text-secondary)]">
                              “{cit.snippet}”
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(question);
          }}
          className="border-t border-[var(--glass-border)] p-4 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={!sessionId || loading}
            placeholder="Ask about candidate evidence, rank comparisons, or interview prep..."
            className="flex-1 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500/60 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!sessionId || loading || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40 transition"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
