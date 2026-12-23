import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
import type { CandidateEvaluation, JDRequirement } from "../types";
import type { AnonymousIdentity } from "../utils/candidateDisplay";
import {
  computeCandidateDecisionMetrics,
  getCandidateDisplayName,
} from "../utils/candidateDisplay";
import { CandidateAvatar } from "./CandidateAvatar";

interface CandidateTableProps {
  candidates: CandidateEvaluation[];
  blindMode: boolean;
  anonMap: Record<string, AnonymousIdentity>;
  requirements: JDRequirement[];
  minExperienceYears: number;
  compareIds: string[];
  onToggleCompare: (candidateId: string) => void;
  onInspect: (candidateId: string) => void;
}

export function CandidateTable({
  candidates,
  blindMode,
  anonMap,
  requirements,
  minExperienceYears,
  compareIds,
  onToggleCompare,
  onInspect,
}: CandidateTableProps) {
  return (
    <motion.div
      initial={{ opacity: 0, transform: "translateY(8px)" }}
      animate={{ opacity: 1, transform: "translateY(0px)" }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className="glass-panel rounded-3xl overflow-hidden"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
            <tr>
              <th className="px-4 py-3 font-semibold w-12">Cmp</th>
              <th className="px-3 py-3 font-semibold w-14">Rank</th>
              <th className="px-4 py-3 font-semibold">Candidate</th>
              <th className="px-3 py-3 font-semibold">Experience</th>
              <th className="px-3 py-3 font-semibold text-right">Match %</th>
              <th className="px-3 py-3 font-semibold">Mandatory</th>
              <th className="px-4 py-3 font-semibold">Matched Skills</th>
              <th className="px-4 py-3 font-semibold">Missing Skills</th>
              <th className="px-4 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {candidates.map((c, idx) => {
              const anon = anonMap[c.candidate_id];
              const name = getCandidateDisplayName(c, blindMode, anonMap);
              const metrics = computeCandidateDecisionMetrics(
                c,
                requirements,
                minExperienceYears
              );
              const matched = c.evidence_items
                .filter((i) => i.score > 0)
                .map((i) => i.requirement);
              const missing = c.evidence_items
                .filter((i) => i.score === 0)
                .map((i) => i.requirement);
              const isSelected = compareIds.includes(c.candidate_id);
              const compareDisabled = compareIds.length >= 4 && !isSelected;

              return (
                <motion.tr
                  key={c.candidate_id}
                  initial={{ opacity: 0, transform: "translateY(6px)" }}
                  animate={{ opacity: 1, transform: "translateY(0px)" }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(idx * 0.02, 0.2),
                    ease: [0.23, 1, 0.32, 1],
                  }}
                  onClick={() => onInspect(c.candidate_id)}
                  className="cursor-pointer transition-colors hover:bg-white/40 dark:hover:bg-white/5"
                >
                  <td
                    className="px-4 py-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Compare ${name}`}
                      checked={isSelected}
                      disabled={compareDisabled}
                      onChange={() => onToggleCompare(c.candidate_id)}
                      className="accent-violet-600 cursor-pointer disabled:opacity-40"
                    />
                  </td>
                  <td className="px-3 py-3 font-mono font-bold text-[var(--text-primary)]">
                    #{c.rank}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-[160px]">
                      <CandidateAvatar
                        candidateId={c.candidate_id}
                        displayName={name}
                        blindMode={blindMode}
                        anonymousShortId={anon?.shortId ?? "#--"}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text-primary)]">
                          {name}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)]">
                          Coverage {c.evidence_coverage_score.toFixed(0)}% ·{" "}
                          {c.stability_label}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {c.total_experience_years.toFixed(1)} yrs
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-bold">
                    <span
                      className={
                        c.final_score >= 80
                          ? "text-emerald-600 dark:text-emerald-400"
                          : c.final_score >= 60
                          ? "text-cyan-600 dark:text-cyan-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {c.final_score.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    {metrics.mandatoryTotal > 0 ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          metrics.mandatoryMissing === 0
                            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {metrics.mandatoryMissing === 0 ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <ShieldAlert className="h-3 w-3" />
                        )}
                        {metrics.mandatoryMissing === 0
                          ? "All Met"
                          : `${metrics.mandatoryMissing} Missing`}
                      </span>
                    ) : (
                      <span className="text-[var(--text-muted)]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[var(--text-primary)] max-w-[240px]">
                    {matched.length > 0 ? (
                      <span className="line-clamp-2">{matched.join(", ")}</span>
                    ) : (
                      <span className="text-[var(--text-muted)]">None</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-rose-700 dark:text-rose-300 max-w-[180px]">
                    {missing.length > 0 ? (
                      <span className="line-clamp-2">{missing.join(", ")}</span>
                    ) : (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        None
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspect(c.candidate_id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg glass-pill-active px-2.5 py-1 text-[11px] font-semibold"
                    >
                      Inspect
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
