import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CandidateEvaluation, JDRequirement } from "../types";
import {
  type AnonymousIdentity,
  computeCandidateDecisionMetrics,
  getCandidateDisplayName,
} from "../utils/candidateDisplay";
import { CandidateAvatar } from "./CandidateAvatar";
import { ScoreRing } from "./ScoreRing";

interface CompareViewProps {
  candidates: CandidateEvaluation[];
  compareIds: string[];
  requirements: JDRequirement[];
  minExperienceYears: number;
  blindMode: boolean;
  anonMap: Record<string, AnonymousIdentity>;
  onClearSelection: () => void;
  onInspectCandidate: (candidateId: string) => void;
}

const SERIES_COLORS = ["#7C3AED", "#06B6D4", "#FF8A3D", "#10B981"];

export function CompareView({
  candidates,
  compareIds,
  requirements,
  minExperienceYears,
  blindMode,
  anonMap,
  onClearSelection,
  onInspectCandidate,
}: CompareViewProps) {
  const selectedCandidates =
    compareIds.length >= 2
      ? compareIds
          .map((id) => candidates.find((c) => c.candidate_id === id))
          .filter((c): c is CandidateEvaluation => Boolean(c))
      : candidates.slice(0, 3);

  const isUsingDefaultTop3 = compareIds.length < 2;

  if (selectedCandidates.length < 2) {
    return (
      <div className="rounded-3xl glass-panel p-10 text-center text-xs text-[var(--text-muted)]">
        Load a hiring session with at least 2 candidates to compare finalists side-by-side.
      </div>
    );
  }

  const labelFor = (c: CandidateEvaluation) =>
    getCandidateDisplayName(c, blindMode, anonMap);

  const horizontalMetrics = [
    "Match Score",
    "Skills",
    "Semantic",
    "Experience",
    "Cross-Encoder",
    "Claimed Coverage",
  ];

  const barData = horizontalMetrics.map((metric) => {
    const row: Record<string, string | number> = { metric };
    selectedCandidates.forEach((c) => {
      const key = labelFor(c);
      if (metric === "Match Score") row[key] = Number(c.final_score.toFixed(1));
      else if (metric === "Skills") row[key] = Number(c.skills_score.toFixed(1));
      else if (metric === "Semantic")
        row[key] = Number(c.semantic_score.toFixed(1));
      else if (metric === "Experience")
        row[key] = Number(c.experience_score.toFixed(1));
      else if (metric === "Cross-Encoder")
        row[key] = Number(c.reranker_score.toFixed(1));
      else row[key] = Number(c.evidence_coverage_score.toFixed(1));
    });
    return row;
  });

  const radarData = [
    { axis: "Skills", key: "skills_score" as const },
    { axis: "Semantic", key: "semantic_score" as const },
    { axis: "Experience", key: "experience_score" as const },
    { axis: "Cross-Encoder", key: "reranker_score" as const },
  ].map(({ axis, key }) => {
    const row: Record<string, string | number> = { axis };
    selectedCandidates.forEach((c) => {
      row[labelFor(c)] = Number(c[key].toFixed(1));
    });
    return row;
  });

  return (
    <div className="space-y-6 animate-fade-slide">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl glass-panel px-6 py-4">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Compare Candidates ({selectedCandidates.length})
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {isUsingDefaultTop3
              ? "Auto-comparing the Top 3 candidates. Check 2–4 candidates in the Hiring Workspace to customize."
              : "Side-by-side comparison of your selected finalists. Small score differences (< 2 pts) should be verified via evidence snippets."}
          </p>
        </div>
        {!isUsingDefaultTop3 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded-xl glass-subtle px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50"
          >
            Reset to Top 3
          </button>
        )}
      </div>

      {/* Comparable Columns Matrix */}
      <div className="rounded-3xl glass-panel overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Side-by-Side Decision Matrix
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Candidate</th>
                <th className="px-4 py-3 font-semibold">Match</th>
                <th className="px-4 py-3 font-semibold">Mandatory</th>
                <th className="px-4 py-3 font-semibold">Required / Pref</th>
                <th className="px-4 py-3 font-semibold">Experience</th>
                <th className="px-4 py-3 font-semibold">Claimed Cov</th>
                <th className="px-4 py-3 font-semibold">Stability</th>
                <th className="px-4 py-3 font-semibold">Verified Strengths</th>
                <th className="px-4 py-3 font-semibold">Missing</th>
                <th className="px-4 py-3 font-semibold text-right">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {selectedCandidates.map((c, idx) => {
                const name = labelFor(c);
                const anon = anonMap[c.candidate_id] ?? {
                  shortId: `#${String(c.rank).padStart(2, "0")}`,
                };
                const metrics = computeCandidateDecisionMetrics(
                  c,
                  requirements,
                  minExperienceYears
                );
                const verified = c.evidence_items
                  .filter((i) => i.score >= 0.99)
                  .map((i) => i.requirement)
                  .slice(0, 4);
                const missing = c.evidence_items
                  .filter((i) => i.score === 0)
                  .map((i) => i.requirement);

                return (
                  <tr
                    key={c.candidate_id}
                    className="hover:bg-white/25 dark:hover:bg-white/5 transition"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor:
                              SERIES_COLORS[idx % SERIES_COLORS.length],
                          }}
                        />
                        <CandidateAvatar
                          candidateId={c.candidate_id}
                          displayName={name}
                          blindMode={blindMode}
                          anonymousShortId={anon.shortId}
                          size="sm"
                        />
                        <div>
                          <div className="font-bold text-[var(--text-primary)]">
                            {name}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            Rank #{c.rank}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ScoreRing score={c.final_score} size={46} strokeWidth={4} />
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {metrics.mandatoryMissing === 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          All Met
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400">
                          {metrics.mandatoryMissing} Missing
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {metrics.mandatoryDemonstrated}/{metrics.mandatoryTotal} •{" "}
                      {metrics.preferredDemonstrated}/{metrics.preferredTotal}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {c.total_experience_years.toFixed(1)}y
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {c.evidence_coverage_score.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {c.stability_label}
                    </td>
                    <td className="px-4 py-3 text-emerald-700 dark:text-emerald-300 max-w-[170px]">
                      {verified.join(", ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-rose-700 dark:text-rose-300 max-w-[140px]">
                      {missing.join(", ") || "None"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectCandidate(c.candidate_id)}
                        className="rounded-xl bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-violet-500 transition"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl glass-panel p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-4">
            Component &amp; Coverage Comparison (%)
          </h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 24, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="metric"
                  width={115}
                  tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--tooltip-bg)",
                    borderColor: "var(--tooltip-border)",
                    color: "var(--text-primary)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {selectedCandidates.map((c, idx) => (
                  <Bar
                    key={c.candidate_id}
                    dataKey={labelFor(c)}
                    fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                    radius={[0, 4, 4, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-3xl glass-panel p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-4">
            4-Axis Scoring Signal Radar
          </h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="var(--chart-grid)" />
                <PolarAngleAxis
                  dataKey="axis"
                  tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
                />
                <PolarRadiusAxis
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--tooltip-bg)",
                    borderColor: "var(--tooltip-border)",
                    color: "var(--text-primary)",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {selectedCandidates.map((c, idx) => {
                  const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                  return (
                    <Radar
                      key={c.candidate_id}
                      name={labelFor(c)}
                      dataKey={labelFor(c)}
                      stroke={color}
                      fill={color}
                      fillOpacity={0.14}
                    />
                  );
                })}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
