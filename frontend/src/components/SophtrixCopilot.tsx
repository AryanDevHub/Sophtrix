import { useState } from "react";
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
  "Who has demonstrated Docker & FastAPI?",
  "Flag candidates with low evidence coverage",
  "Generate interview prep for top candidate",
];

function engineBadgeMeta(mode: EngineMode) {
  if (mode === "llm_verified") {
    return {
      label: "LLM Verified",
      cls: "border-violet-500/40 bg-violet-500/15 text-violet-300",
    };
  }
  if (mode === "bge_deterministic") {
    return {
      label: "BGE Deterministic",
      cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    };
  }
  return {
    label: "Keyword Deterministic",
    cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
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
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#1E293B] bg-[#090D16] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] bg-[#111827] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Ask Sophtrix — Evidence-Grounded Copilot
              </h2>
              <p className="text-[11px] text-slate-400">
                Strict citation validation • Prompt-injection guarded • 3-tier offline fallback
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!sessionId ? (
            <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-6 text-center text-xs text-slate-400">
              Load a screening session first to ask Sophtrix about candidates, rankings, or interview prep.
            </div>
          ) : (
            <>
              {/* Starter Pills */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Starter Prompts
                </div>
                <div className="flex flex-wrap gap-2">
                  {STARTER_PILLS.map((pill) => (
                    <button
                      key={pill}
                      type="button"
                      onClick={() => void handleAsk(pill)}
                      className="rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-xs text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 transition text-left"
                    >
                      {pill}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  {error}
                </div>
              )}

              {loading && (
                <div className="flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#111827] p-5 text-xs text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                  Verifying evidence & computing deterministic facts...
                </div>
              )}

              {response && !loading && (
                <div className="space-y-5">
                  {/* Engine & Privacy Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#111827] px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          engineBadgeMeta(response.engine_mode).cls
                        }`}
                      >
                        {engineBadgeMeta(response.engine_mode).label}
                      </span>
                      <span className="rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-0.5 font-mono text-[10px] text-slate-400">
                        {response.intent}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      <span>{response.privacy_notice}</span>
                    </div>
                  </div>

                  {/* Synthesis Answer */}
                  <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      Grounded Synthesis
                    </div>
                    <p className="text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                      {response.answer}
                    </p>
                  </div>

                  {/* Score Breakdown Comparison (if ranking_explanation) */}
                  {response.score_comparisons.length > 0 && (
                    <div className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
                      <div className="border-b border-[#1E293B] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Score Breakdown Comparison
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#090D16] border-b border-[#1E293B] text-slate-400">
                            <tr>
                              <th className="px-3 py-2 font-medium">Candidate</th>
                              <th className="px-3 py-2 font-medium text-right">Final</th>
                              <th className="px-3 py-2 font-medium text-right">Skills</th>
                              <th className="px-3 py-2 font-medium text-right">Sem</th>
                              <th className="px-3 py-2 font-medium text-right">Exp</th>
                              <th className="px-3 py-2 font-medium text-right">Cov</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1E293B] font-mono">
                            {response.score_comparisons.map((sc) => (
                              <tr
                                key={sc.candidate_id}
                                onClick={() => onSelectCandidate(sc.candidate_id)}
                                className="cursor-pointer hover:bg-[#151E2E]"
                              >
                                <td className="px-3 py-2 font-sans font-semibold text-slate-100">
                                  #{sc.rank} {sc.candidate_name}
                                </td>
                                <td className="px-3 py-2 text-right text-emerald-400 font-semibold">
                                  {sc.final_score.toFixed(1)}%
                                </td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {sc.skills_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {sc.semantic_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-300">
                                  {sc.experience_score.toFixed(0)}
                                </td>
                                <td className="px-3 py-2 text-right text-cyan-300">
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
                  <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                      <Quote className="h-3.5 w-3.5" />
                      Verified Facts & Citations ({response.citations.length})
                    </div>

                    {response.verified_facts.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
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
                            className="w-full text-left rounded-lg border border-[#1E293B] bg-[#090D16] p-3 hover:border-emerald-500/40 transition space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-emerald-300">
                                {cit.candidate_name} →
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {cit.strength_label} • {cit.section}
                              </span>
                            </div>
                            <p className="text-[11px] italic text-slate-300">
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
          className="border-t border-[#1E293B] bg-[#111827] p-4 flex items-center gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={!sessionId || loading}
            placeholder="Ask about candidate evidence, rank comparisons, or interview prep..."
            className="flex-1 rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!sessionId || loading || !question.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
