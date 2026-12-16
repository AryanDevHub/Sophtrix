import {
  AlertTriangle,
  ArrowRight,
  BookmarkCheck,
  CalendarPlus,
  PauseCircle,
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
    cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  interview_scheduled: {
    label: "Scheduled",
    cls: "border-cyan-500/40 bg-cyan-500/15 text-cyan-300",
  },
  on_hold: {
    label: "On Hold",
    cls: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  rejected: {
    label: "Rejected",
    cls: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
};

function stabilityPillClass(label: string): string {
  if (label === "Highly Stable") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
  if (label === "Moderate Variance") {
    return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  }
  return "border-rose-500/30 bg-rose-500/10 text-rose-300";
}

function coverageBadgeClass(score: number): string {
  if (score >= 70) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
  if (score >= 40) {
    return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  }
  return "border-rose-500/40 bg-rose-500/15 text-rose-300";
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
  const displayName = getCandidateDisplayName(candidate, blindMode, {
    [candidate.candidate_id]: anonIdentity,
  });

  const norm = normalizeWeights(weights);

  // Top 3 verified skills (Demonstrated >= 0.99 in Emerald, Transferable in Cyan)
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
    <div
      className={`group rounded-xl border bg-[#111827] p-4 transition ${
        isSelectedForCompare
          ? "border-cyan-500/60 ring-1 ring-cyan-500/30"
          : "border-[#1E293B] hover:border-slate-600"
      }`}
    >
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto] lg:items-center gap-4">
        {/* Left: Rank, Avatar, Identity, Experience, Top 3 Verified Skills */}
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
            <span className="inline-flex h-6 min-w-[2.25rem] items-center justify-center rounded-md border border-[#1E293B] bg-[#090D16] px-1.5 font-mono text-xs font-semibold text-slate-100">
              #{candidate.rank}
            </span>
            {rankDelta !== 0 && (
              <span
                className={`font-mono text-[10px] font-semibold ${
                  rankDelta > 0 ? "text-emerald-400" : "text-rose-400"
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

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-slate-100">
                {displayName}
              </h3>
              {candidate.parse_warnings.length > 0 && (
                <span
                  title={candidate.parse_warnings.join(" | ")}
                  className="shrink-0 text-amber-400"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
              )}
            </div>

            <div className="font-mono text-[11px] text-slate-400">
              {candidate.total_experience_years.toFixed(1)} yrs •{" "}
              {candidate.experience_confidence} confidence
              {!blindMode && (
                <span className="text-slate-500"> • {candidate.file_name}</span>
              )}
            </div>

            <p className="text-[11px] text-slate-300 leading-snug">
              {metrics.verdictLine}
            </p>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {verifiedSkills.length > 0 ? (
                verifiedSkills.map((item) => {
                  const isDemo = item.score >= 0.99;
                  return (
                    <span
                      key={item.requirement}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        isDemo
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                          : "border-cyan-500/30 bg-cyan-500/10 text-cyan-300"
                      }`}
                    >
                      {item.requirement}
                    </span>
                  );
                })
              ) : (
                <span className="text-[11px] text-slate-500">
                  No verified work/project skills
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center: Proportional Signal Bars + Coverage + Stability */}
        <div className="min-w-0 space-y-2.5 lg:px-4 lg:border-x lg:border-[#1E293B]">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Weighted Signal Contribution</span>
              <span className="font-mono text-slate-300">
                Sk {candidate.skills_score.toFixed(0)} • Sem{" "}
                {candidate.semantic_score.toFixed(0)} • Exp{" "}
                {candidate.experience_score.toFixed(0)} • Re{" "}
                {candidate.reranker_score.toFixed(0)}
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#090D16] border border-[#1E293B]">
              <div
                className="bg-emerald-500 transition-all duration-300"
                style={{ width: `${candidate.skills_score * norm.skills}%` }}
                title={`Skills contribution: ${(
                  candidate.skills_score * norm.skills
                ).toFixed(1)} pts`}
              />
              <div
                className="bg-cyan-500 transition-all duration-300"
                style={{ width: `${candidate.semantic_score * norm.semantic}%` }}
                title={`Semantic contribution: ${(
                  candidate.semantic_score * norm.semantic
                ).toFixed(1)} pts`}
              />
              <div
                className="bg-amber-400 transition-all duration-300"
                style={{
                  width: `${candidate.experience_score * norm.experience}%`,
                }}
                title={`Experience contribution: ${(
                  candidate.experience_score * norm.experience
                ).toFixed(1)} pts`}
              />
              <div
                className="bg-violet-400 transition-all duration-300"
                style={{ width: `${candidate.reranker_score * norm.reranker}%` }}
                title={`Cross-Encoder contribution: ${(
                  candidate.reranker_score * norm.reranker
                ).toFixed(1)} pts`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {metrics.mandatoryTotal > 0 && (
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  metrics.mandatoryMissing === 0
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                }`}
              >
                {metrics.mandatoryMissing === 0
                  ? "All Mandatory Met"
                  : `${metrics.mandatoryMissing} Mandatory Missing`}
              </span>
            )}

            <span
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${coverageBadgeClass(
                candidate.evidence_coverage_score
              )}`}
            >
              Claimed Coverage {candidate.evidence_coverage_score.toFixed(0)}%
              {lowCoverage ? " • Low Evidence Coverage (Verification Required)" : ""}
            </span>

            {metrics.mandatoryTotal > 0 && (
              <span className="rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-0.5 font-mono text-[11px] text-slate-300">
                JD Required {metrics.mandatoryDemonstrated}/{metrics.mandatoryTotal} Proven
              </span>
            )}

            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${stabilityPillClass(
                candidate.stability_label
              )}`}
            >
              {candidate.stability_label}
            </span>

            {STATUS_BADGE_MAP[candidate.status] && (
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  STATUS_BADGE_MAP[candidate.status]!.cls
                }`}
              >
                {STATUS_BADGE_MAP[candidate.status]!.label}
              </span>
            )}
          </div>
        </div>

        {/* Right: ScoreRing, Compare Checkbox, Quick Shortlist/Hold, Inspect Card */}
        <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
          <ScoreRing score={candidate.final_score} />

          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Shortlist Candidate"
                onClick={() =>
                  onQuickStatus(
                    candidate.candidate_id,
                    candidate.status === "shortlisted"
                      ? "unreviewed"
                      : "shortlisted"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  candidate.status === "shortlisted"
                    ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300"
                    : "border-[#1E293B] bg-[#090D16] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                }`}
              >
                <BookmarkCheck className="h-3 w-3" />
                Shortlist
              </button>
              <button
                type="button"
                title="Put On Hold"
                onClick={() =>
                  onQuickStatus(
                    candidate.candidate_id,
                    candidate.status === "on_hold" ? "unreviewed" : "on_hold"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  candidate.status === "on_hold"
                    ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                    : "border-[#1E293B] bg-[#090D16] text-slate-300 hover:border-amber-500/40 hover:text-amber-300"
                }`}
              >
                <PauseCircle className="h-3 w-3" />
                Hold
              </button>
              <label
                className={`inline-flex items-center gap-1 rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-1 text-[11px] font-medium ${
                  compareDisabled && !isSelectedForCompare
                    ? "opacity-40 cursor-not-allowed text-slate-500"
                    : "cursor-pointer text-slate-300 hover:border-cyan-500/40"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelectedForCompare}
                  disabled={compareDisabled && !isSelectedForCompare}
                  onChange={() => onToggleCompare(candidate.candidate_id)}
                  className="accent-cyan-400"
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
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 transition"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Prepare & Schedule Interview
                </button>
              )}
              <button
                type="button"
                onClick={() => onInspect(candidate.candidate_id)}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition"
              >
                Inspect Card
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
