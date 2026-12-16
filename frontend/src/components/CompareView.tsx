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
import type { CandidateEvaluation } from "../types";
import {
  type AnonymousIdentity,
  getCandidateDisplayName,
} from "../utils/candidateDisplay";
import { CandidateAvatar } from "./CandidateAvatar";
import { ScoreRing } from "./ScoreRing";

interface CompareViewProps {
  candidates: CandidateEvaluation[];
  compareIds: string[];
  blindMode: boolean;
  anonMap: Record<string, AnonymousIdentity>;
  onClearSelection: () => void;
  onInspectCandidate: (candidateId: string) => void;
}

const SERIES_COLORS = ["#10B981", "#06B6D4", "#F59E0B", "#A78BFA"];

function deriveTopAdvantage(c: CandidateEvaluation): string {
  const signals = [
    { label: "Skills Evidence", val: c.skills_score },
    { label: "Semantic Alignment", val: c.semantic_score },
    { label: "Experience Sufficiency", val: c.experience_score },
    { label: "Cross-Encoder Fit", val: c.reranker_score },
  ].sort((a, b) => b.val - a.val);

  const demoCount = c.evidence_items.filter((i) => i.score >= 0.99).length;
  const top = signals[0];
  return `Strongest in ${top.label} (${top.val.toFixed(1)}%), with ${demoCount} demonstrated requirement(s) and ${c.evidence_coverage_score.toFixed(0)}% evidence coverage.`;
}

function deriveKeyTradeOff(c: CandidateEvaluation): string {
  const missing = c.evidence_items
    .filter((i) => i.score === 0)
    .map((i) => i.requirement);
  const parts: string[] = [];

  if (c.evidence_coverage_score < 40) {
    parts.push(
      `Low Evidence Coverage (Verification Required: ${c.evidence_coverage_score.toFixed(0)}%)`
    );
  }
  if (missing.length > 0) {
    parts.push(`Missing: ${missing.slice(0, 3).join(", ")}`);
  }
  if (c.stability_label === "Config-Sensitive") {
    parts.push("Rank is Config-Sensitive across weight presets");
  }
  if (parts.length === 0) {
    const lowest = [
      { label: "Skills", val: c.skills_score },
      { label: "Semantic", val: c.semantic_score },
      { label: "Experience", val: c.experience_score },
      { label: "Cross-Encoder", val: c.reranker_score },
    ].sort((a, b) => a.val - b.val)[0];
    parts.push(`Lowest component is ${lowest.label} (${lowest.val.toFixed(1)}%)`);
  }
  return parts.join(" • ");
}

export function CompareView({
  candidates,
  compareIds,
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
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-10 text-center text-xs text-slate-400">
        Load a screening session with at least 2 candidates to use Head-to-Head Comparison.
      </div>
    );
  }

  const labelFor = (c: CandidateEvaluation) =>
    getCandidateDisplayName(c, blindMode, anonMap);

  const horizontalMetrics = [
    "Final Score",
    "Skills",
    "Semantic",
    "Experience",
    "Cross-Encoder",
    "Evidence Coverage",
  ];

  const barData = horizontalMetrics.map((metric) => {
    const row: Record<string, string | number> = { metric };
    selectedCandidates.forEach((c) => {
      const key = labelFor(c);
      if (metric === "Final Score") row[key] = Number(c.final_score.toFixed(1));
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

  const presetNames = Array.from(
    new Set(
      selectedCandidates.flatMap((c) => Object.keys(c.stability_ranks || {}))
    )
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1E293B] bg-[#111827] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Head-to-Head Candidate Comparison ({selectedCandidates.length}{" "}
            Candidates)
          </h2>
          <p className="text-xs text-slate-400">
            {isUsingDefaultTop3
              ? "Auto-comparing the Top 3 candidates. Check 2–4 cards in the Evaluation Matrix to customize."
              : "Comparing your selected candidates from the Evaluation Matrix."}
          </p>
        </div>
        {!isUsingDefaultTop3 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600"
          >
            Reset to Top 3
          </button>
        )}
      </div>

      {/* 1. Data-Grounded Decision Trade-Off Table */}
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
        <div className="border-b border-[#1E293B] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Data-Grounded Decision Trade-Offs
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#090D16] text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Candidate</th>
                <th className="px-4 py-3 font-medium">Match</th>
                <th className="px-4 py-3 font-medium">Top Advantage</th>
                <th className="px-4 py-3 font-medium">Key Trade-Off / Gap</th>
                <th className="px-4 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {selectedCandidates.map((c, idx) => {
                const name = labelFor(c);
                const anon = anonMap[c.candidate_id] ?? {
                  shortId: `#${String(c.rank).padStart(2, "0")}`,
                };
                return (
                  <tr key={c.candidate_id} className="hover:bg-[#151E2E]/60">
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
                          <div className="font-semibold text-slate-100">
                            {name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            Rank #{c.rank} • {c.total_experience_years.toFixed(1)}y
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ScoreRing score={c.final_score} size={48} strokeWidth={4} />
                    </td>
                    <td className="px-4 py-3 text-emerald-300/90 max-w-xs">
                      {deriveTopAdvantage(c)}
                    </td>
                    <td className="px-4 py-3 text-amber-300/90 max-w-xs">
                      {deriveKeyTradeOff(c)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectCandidate(c.candidate_id)}
                        className="rounded-md border border-[#1E293B] bg-[#090D16] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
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

      {/* 2 & 3. Grouped Horizontal Bar Chart + 4-Axis Radar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
            Component & Coverage Comparison (%)
          </h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={barData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="metric"
                  width={110}
                  tick={{ fill: "#CBD5E1", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090D16",
                    borderColor: "#1E293B",
                    color: "#F1F5F9",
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

        <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
            4-Axis Scoring Signal Radar
          </h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#1E293B" />
                <PolarAngleAxis
                  dataKey="axis"
                  tick={{ fill: "#CBD5E1", fontSize: 11 }}
                />
                <PolarRadiusAxis
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090D16",
                    borderColor: "#1E293B",
                    color: "#F1F5F9",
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

      {/* 4. Weight-Preset Rank Shift Matrix */}
      <div className="rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
        <div className="border-b border-[#1E293B] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Weight-Preset Rank Shift Matrix
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1E293B] bg-[#090D16] text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Candidate</th>
                {presetNames.map((preset) => (
                  <th key={preset} className="px-4 py-2.5 font-medium text-center">
                    {preset}
                  </th>
                ))}
                <th className="px-4 py-2.5 font-medium text-right">
                  Stability Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E293B]">
              {selectedCandidates.map((c) => (
                <tr key={c.candidate_id}>
                  <td className="px-4 py-2.5 font-semibold text-slate-100">
                    {labelFor(c)}
                  </td>
                  {presetNames.map((preset) => (
                    <td
                      key={preset}
                      className="px-4 py-2.5 text-center font-mono text-slate-200"
                    >
                      #{c.stability_ranks?.[preset] ?? "—"}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right font-medium text-slate-300">
                    {c.stability_label}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
