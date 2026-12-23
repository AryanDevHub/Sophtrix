import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  PauseCircle,
  ShieldAlert,
} from "lucide-react";
import type {
  CandidateEvaluation,
  JDRequirement,
  PipelineStatus,
  ScoringWeights,
} from "../types";
import type { AnonymousIdentity } from "../utils/candidateDisplay";
import {
  computeCandidateDecisionMetrics,
  getCandidateDisplayName,
} from "../utils/candidateDisplay";
import { normalizeWeights } from "../utils/rankingPresets";
import { CandidateAvatar } from "./CandidateAvatar";
import { ScoreRing } from "./ScoreRing";

interface CandidateCardProps {
  candidate: CandidateEvaluation;
  blindMode: boolean;
  anonIdentity: AnonymousIdentity;
  rankDelta?: number;
  weights: ScoringWeights;
  requirements: JDRequirement[];
  minExperienceYears: number;
  isSelectedForCompare: boolean;
  compareDisabled: boolean;
  onToggleCompare: (candidateId: string) => void;
  onInspect: (candidateId: string) => void;
  onQuickStatus: (candidateId: string, status: PipelineStatus) => void;
  onPrepareSchedule: (candidateId: string) => void;
}

const STATUS_BADGE_MAP: Record<
  PipelineStatus,
  { label: string; cls: string } | null
> = {
  unreviewed: null,
  shortlisted: {
    label: "Shortlisted",
    cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  interview_scheduled: {
    label: "Scheduled",
    cls: "border-cyan-500/35 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
  },
  on_hold: {
    label: "On Hold",
    cls: "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  rejected: {
    label: "Rejected",
    cls: "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
};

function stabilityPillClass(label: string): string {
  if (label === "Highly Stable") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (label === "Moderate Variance") {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300";
}

function coverageBadgeClass(score: number): string {
  if (score >= 70) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (score >= 40) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300";
}

export function CandidateCard({
  candidate,
  blindMode,
  anonIdentity,
  rankDelta = 0,
  weights,
  requirements,
  minExperienceYears,
  isSelectedForCompare,
  compareDisabled,
  onToggleCompare,
  onInspect,
  onQuickStatus,
  onPrepareSchedule,
}: CandidateCardProps) {
  const [showSignals, setShowSignals] = useState(false);

  const displayName = getCandidateDisplayName(candidate, blindMode, {
    [candidate.candidate_id]: anonIdentity,
  });

  const norm = normalizeWeights(weights);
  const verifiedSkills = candidate.evidence_items
    .filter((i) => i.score >= 0.99 || (i.transfer_note && i.score > 0))
    .slice(0, 3);

  const lowCoverage = candidate.evidence_coverage_score < 40;
  const metrics = computeCandidateDecisionMetrics(
    candidate,
    requirements,
    minExperienceYears
  );

  return (
    <motion.article
      initial={{ opacity: 0, transform: "translateY(8px)" }}
      animate={{ opacity: 1, transform: "translateY(0px)" }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className={`rounded-3xl glass-panel glass-card-interactive p-4 sm:p-5 ${
        isSelectedForCompare
          ? "ring-2 ring-violet-500/60 border-violet-400/50"
          : metrics.mandatoryMissing > 0
          ? "border-l-4 border-l-rose-500/60"
          : ""
      }`}
    >
      <div className="flex flex-col xl:grid xl:grid-cols-[minmax(0,1.4fr)_auto] xl:items-center gap-4">
        {/* Primary Evaluation Column */}
        <div className="flex items-start gap-3.5 min-w-0">
          {/* 1. Rank */}
          <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
            <span className="inline-flex h-7 min-w-[2.3rem] items-center justify-center rounded-xl glass-subtle px-2 font-mono text-xs font-bold text-[var(--text-primary)]">
              #{candidate.rank}
            </span>
            {rankDelta !== 0 && (
              <span
                className={`font-mono text-[10px] font-bold ${
                  rankDelta > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {rankDelta > 0 ? `↑${rankDelta}` : `↓${Math.abs(rankDelta)}`}
              </span>
            )}
          </div>

          <CandidateAvatar
            candidateId={candidate.candidate_id}
            displayName={displayName}
            blindMode={blindMode}
            anonymousShortId={anonIdentity.shortId}
            size="md"
          />

          <div className="min-w-0 flex-1 space-y-2">
            {/* Identity + Status + Independent Mandatory Status */}
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                {displayName}
              </h3>

              {metrics.mandatoryTotal > 0 && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                    metrics.mandatoryMissing === 0
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {metrics.mandatoryMissing === 0 ? (
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-3 w-3 shrink-0" />
                  )}
                  {metrics.mandatoryMissing === 0
                    ? "All Mandatory Met"
                    : `${metrics.mandatoryMissing} Mandatory Missing`}
                </span>
              )}

              {STATUS_BADGE_MAP[candidate.status] && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                    STATUS_BADGE_MAP[candidate.status]!.cls
                  }`}
                >
                  {STATUS_BADGE_MAP[candidate.status]!.label}
                </span>
              )}

              {candidate.parse_warnings.length > 0 && (
                <span
                  title={candidate.parse_warnings.join(" | ")}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  Date/Parse Note
                </span>
              )}
            </div>

            {/* 8. Short Plain-English Verdict */}
            <p className="text-xs font-medium text-[var(--text-secondary)] leading-snug">
              {metrics.verdictLine}
            </p>

            {/* 4, 5, 6, 7: Skill Coverage, Evidence Coverage, Experience, Stability */}
            <div className="flex flex-wrap items-center gap-1.5">
              {metrics.mandatoryTotal > 0 && (
                <span className="rounded-lg glass-subtle px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  Req {metrics.mandatoryDemonstrated}/{metrics.mandatoryTotal}
                  {metrics.preferredTotal > 0
                    ? ` · Pref ${metrics.preferredDemonstrated}/${metrics.preferredTotal}`
                    : ""}
                </span>
              )}

              <span
                className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] font-medium ${coverageBadgeClass(
                  candidate.evidence_coverage_score
                )}`}
              >
                Claimed {candidate.evidence_coverage_score.toFixed(0)}%
                {lowCoverage
                  ? " • Low Evidence Coverage (Verification Required)"
                  : ""}
              </span>

              <span className="inline-flex items-center gap-1 rounded-lg glass-subtle px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                <Clock className="h-3 w-3 text-[var(--text-muted)]" />
                {metrics.experienceStatus}
              </span>

              <span
                className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${stabilityPillClass(
                  candidate.stability_label
                )}`}
              >
                {candidate.stability_label}
              </span>
            </div>

            {/* Top Verified Skills + Secondary Collapsible Signal Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {verifiedSkills.length > 0 ? (
                  verifiedSkills.map((item) => {
                    const isDemo = item.score >= 0.99;
                    return (
                      <span
                        key={item.requirement}
                        className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                          isDemo
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                        }`}
                      >
                        {item.requirement}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">
                    No verified work/project skills
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowSignals((s) => !s)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
              >
                <span>Signal Breakdown</span>
                {showSignals ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            </div>

            {/* Secondary Collapsible Signal Breakdown */}
            <AnimatePresence initial={false}>
              {showSignals && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="glass-subtle rounded-xl p-2.5 space-y-1.5 mt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                      <span>Weighted Signal Contribution</span>
                      <span className="font-mono">
                        Skills {candidate.skills_score.toFixed(0)} · Semantic{" "}
                        {candidate.semantic_score.toFixed(0)} · Exp{" "}
                        {candidate.experience_score.toFixed(0)} · Rerank{" "}
                        {candidate.reranker_score.toFixed(0)}
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/10">
                      <div
                        className="bg-emerald-400 transition-[width] duration-200 ease-out"
                        style={{ width: `${candidate.skills_score * norm.skills}%` }}
                      />
                      <div
                        className="bg-cyan-400 transition-[width] duration-200 ease-out"
                        style={{ width: `${candidate.semantic_score * norm.semantic}%` }}
                      />
                      <div
                        className="bg-amber-400 transition-[width] duration-200 ease-out"
                        style={{
                          width: `${candidate.experience_score * norm.experience}%`,
                        }}
                      />
                      <div
                        className="bg-violet-400 transition-[width] duration-200 ease-out"
                        style={{ width: `${candidate.reranker_score * norm.reranker}%` }}
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Right: 2. Overall ScoreRing + 9. Primary Action & Quick Controls */}
        <div className="flex items-center justify-between xl:justify-end gap-4 shrink-0 xl:pl-4 xl:border-l xl:border-[var(--border-subtle)]">
          <ScoreRing score={candidate.final_score} />

          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onQuickStatus(
                    candidate.candidate_id,
                    candidate.status === "shortlisted"
                      ? "unreviewed"
                      : "shortlisted"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition ${
                  candidate.status === "shortlisted"
                    ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                    : "glass-subtle text-[var(--text-secondary)] hover:text-emerald-600 dark:hover:text-emerald-300"
                }`}
              >
                <BookmarkCheck className="h-3 w-3" />
                Shortlist
              </button>

              <button
                type="button"
                onClick={() =>
                  onQuickStatus(
                    candidate.candidate_id,
                    candidate.status === "on_hold" ? "unreviewed" : "on_hold"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition ${
                  candidate.status === "on_hold"
                    ? "border-amber-500/40 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                    : "glass-subtle text-[var(--text-secondary)] hover:text-amber-600 dark:hover:text-amber-300"
                }`}
              >
                <PauseCircle className="h-3 w-3" />
                Hold
              </button>

              <label
                className={`inline-flex items-center gap-1 rounded-xl glass-subtle px-2.5 py-1 text-[11px] font-semibold ${
                  compareDisabled && !isSelectedForCompare
                    ? "opacity-40 cursor-not-allowed text-[var(--text-muted)]"
                    : "cursor-pointer text-[var(--text-secondary)] hover:border-violet-400/50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelectedForCompare}
                  disabled={compareDisabled && !isSelectedForCompare}
                  onChange={() => onToggleCompare(candidate.candidate_id)}
                  className="accent-violet-600"
                />
                Compare
              </label>
            </div>

            <div className="flex items-center gap-1.5 w-full">
              {(candidate.status === "shortlisted" ||
                candidate.status === "interview_scheduled") && (
                <button
                  type="button"
                  onClick={() => onPrepareSchedule(candidate.candidate_id)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 transition"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Schedule
                </button>
              )}
              <button
                type="button"
                onClick={() => onInspect(candidate.candidate_id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl glass-pill-active px-3.5 py-2 text-xs font-semibold hover:brightness-110 transition"
              >
                Inspect Candidate
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
