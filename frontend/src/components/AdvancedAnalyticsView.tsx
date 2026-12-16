import { useState } from "react";
import { FlaskConical, Layers, ShieldAlert } from "lucide-react";
import type { CandidateEvaluation, ParsedJD, ScoringWeights, SkillToggleMode } from "../types";
import { EvalLabView } from "./EvalLabView";
import { JDIntelligenceView } from "./JDIntelligenceView";
import { buildAnonymousMap, getCandidateDisplayName } from "../utils/candidateDisplay";

interface AdvancedAnalyticsViewProps {
  parsedJd: ParsedJD | null;
  jdWarnings: string[];
  skillOverrides: Record<string, SkillToggleMode>;
  candidates: CandidateEvaluation[];
  weights: ScoringWeights;
  blindMode: boolean;
  onSkillToggle: (skill: string, mode: SkillToggleMode) => void;
  onOpenUploadJD: () => void;
  onOpenUploadResumes: () => void;
  onInspectCandidate: (c: CandidateEvaluation) => void;
}

type AnalyticsTab = "eval_lab" | "jd_intelligence" | "stability";

export function AdvancedAnalyticsView({
  parsedJd,
  jdWarnings,
  skillOverrides,
  candidates,
  weights,
  blindMode,
  onSkillToggle,
  onOpenUploadJD,
  onOpenUploadResumes,
  onInspectCandidate,
}: AdvancedAnalyticsViewProps) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>("eval_lab");
  const anonMap = buildAnonymousMap(candidates);

  const stabilityCounts = {
    highlyStable: candidates.filter((c) => c.stability_label === "Highly Stable").length,
    moderate: candidates.filter((c) => c.stability_label === "Moderate Variance").length,
    sensitive: candidates.filter((c) => c.stability_label === "Config-Sensitive").length,
  };

  return (
    <div className="space-y-5 animate-fade-slide">
      {/* Sub-navigation */}
      <div className="glass-panel rounded-2xl p-2 flex flex-wrap items-center gap-2">
        {(
          [
            ["eval_lab", "Algorithm Evaluation Lab", FlaskConical],
            ["jd_intelligence", "JD Intelligence & Requirements", Layers],
            ["stability", "Session Stability Diagnostics", ShieldAlert],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === id
                ? "bg-gradient-to-r from-violet-600 to-sky-500 text-white shadow-sm"
                : "text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === "eval_lab" && <EvalLabView />}

      {activeTab === "jd_intelligence" && (
        <JDIntelligenceView
          parsedJd={parsedJd}
          jdWarnings={jdWarnings}
          skillOverrides={skillOverrides}
          onSkillToggle={onSkillToggle}
          onOpenUploadJD={onOpenUploadJD}
          onOpenUploadResumes={onOpenUploadResumes}
        />
      )}

      {activeTab === "stability" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Highly Stable Candidates
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {stabilityCounts.highlyStable}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Rank spread ≤ 1 across all 4 presets
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Moderate Variance
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                {stabilityCounts.moderate}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Rank shifts 2–3 positions under alternate weights
              </p>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Config-Sensitive
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                {stabilityCounts.sensitive}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Rank shifts &gt; 3 positions depending on hiring mode
              </p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Active Session Signal Matrix ({candidates.length} candidates)
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Weights: Sk {(weights.skills * 100).toFixed(0)}% · Sem{" "}
                {(weights.semantic * 100).toFixed(0)}% · Exp{" "}
                {(weights.experience * 100).toFixed(0)}% · Re{" "}
                {(weights.reranker * 100).toFixed(0)}%
              </span>
            </div>

            {candidates.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                No active screening session loaded. Load or create a session to inspect ranking stability.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--glass-border)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Candidate</th>
                      <th className="px-3 py-2 font-medium text-right">Final</th>
                      <th className="px-3 py-2 font-medium text-right">Skills</th>
                      <th className="px-3 py-2 font-medium text-right">Semantic</th>
                      <th className="px-3 py-2 font-medium text-right">Exp</th>
                      <th className="px-3 py-2 font-medium text-right">Rerank</th>
                      <th className="px-3 py-2 font-medium text-right">Stability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)] font-mono">
                    {candidates.map((c) => {
                      const name = getCandidateDisplayName(c, blindMode, anonMap);
                      return (
                        <tr
                          key={c.candidate_id}
                          onClick={() => onInspectCandidate(c)}
                          className="cursor-pointer hover:bg-[var(--glass-subtle-bg)] transition"
                        >
                          <td className="px-3 py-2 font-sans font-semibold text-[var(--text-primary)]">
                            #{c.rank} {name}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                            {c.final_score.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                            {c.skills_score.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                            {c.semantic_score.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                            {c.experience_score.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right text-[var(--text-secondary)]">
                            {c.reranker_score.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-right font-sans text-[11px] text-[var(--text-secondary)]">
                            {c.stability_label}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
