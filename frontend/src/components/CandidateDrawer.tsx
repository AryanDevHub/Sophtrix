import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { CandidateEvaluation, ResumeEvidenceItem } from "../types";

interface CandidateDrawerProps {
  candidate: CandidateEvaluation | null;
  blindMode: boolean;
  onClose: () => void;
  onRecalculateExperience: (candidateId: string, newYears: number) => Promise<void>;
}

type DrawerTab = "overview" | "evidence" | "skills" | "stability" | "interview";

function strengthMeta(item: ResumeEvidenceItem) {
  if (item.score >= 0.99) {
    return {
      label: "Demonstrated (1.0x)",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (item.transfer_note) {
    return {
      label: `Transferable (${item.score.toFixed(2)}x)`,
      cls: "bg-amber-50 text-amber-700 border-amber-200",
    };
  }
  if (item.score >= 0.59) {
    return {
      label: "Skills-Only (0.6x)",
      cls: "bg-sky-50 text-sky-700 border-sky-200",
    };
  }
  return {
    label: "Missing (0.0x)",
    cls: "bg-rose-50 text-rose-700 border-rose-200",
  };
}

export function CandidateDrawer({
  candidate,
  blindMode,
  onClose,
  onRecalculateExperience,
}: CandidateDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("overview");
  const [editedYears, setEditedYears] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (candidate) {
      setEditedYears(String(candidate.total_experience_years));
    }
  }, [candidate]);

  if (!candidate) return null;

  const displayName = blindMode
    ? `Candidate #${String(candidate.rank).padStart(2, "0")}`
    : candidate.candidate_name || candidate.file_name;

  const radarData = [
    { metric: "Skills", value: candidate.skills_score },
    { metric: "Semantic", value: candidate.semantic_score },
    { metric: "Experience", value: candidate.experience_score },
    { metric: "Reranker", value: candidate.reranker_score },
    { metric: "Coverage", value: candidate.evidence_coverage_score },
  ];

  const demonstrated = candidate.evidence_items.filter((i) => i.score >= 0.99);
  const transferable = candidate.evidence_items.filter(
    (i) => i.transfer_note && i.score > 0 && i.score < 0.99
  );
  const skillsOnly = candidate.evidence_items.filter(
    (i) => !i.transfer_note && i.score >= 0.59 && i.score < 0.99
  );
  const missing = candidate.evidence_items.filter((i) => i.score === 0);

  const handleRecalc = async () => {
    const parsed = parseFloat(editedYears);
    if (Number.isNaN(parsed) || parsed < 0) return;
    setSaving(true);
    try {
      await onRecalculateExperience(candidate.candidate_id, parsed);
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: DrawerTab; label: string }[] = [
    { id: "overview", label: "Overview & Edit" },
    { id: "evidence", label: "Evidence Graph" },
    { id: "skills", label: "Skills & Transfer" },
    { id: "stability", label: "Stability & What-If" },
    { id: "interview", label: "Interview Guide" },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-6 items-center rounded-md bg-slate-900 px-2 font-mono text-xs font-semibold text-white">
                #{candidate.rank}
              </span>
              <h2 className="text-lg font-semibold text-slate-900">
                {displayName}
              </h2>
              <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                {candidate.final_score.toFixed(1)}% Match
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 font-mono">
              {blindMode ? "Identity Masked (Blind Screening Active)" : candidate.file_name} •{" "}
              {candidate.total_experience_years.toFixed(1)} yrs ({candidate.experience_confidence} confidence)
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-6 gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-xs font-medium transition ${
                activeTab === tab.id
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center rounded-xl border border-slate-200 p-4 bg-slate-50/40">
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarData}>
                      <PolarGrid stroke="#e2e8f0" />
                      <PolarAngleAxis
                        dataKey="metric"
                        tick={{ fill: "#475569", fontSize: 11 }}
                      />
                      <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                      <Radar
                        name="Score"
                        dataKey="value"
                        stroke="#4f46e5"
                        fill="#4f46e5"
                        fillOpacity={0.22}
                      />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-3">
                  {[
                    { label: "Skills Evidence", val: candidate.skills_score },
                    { label: "Semantic Fit", val: candidate.semantic_score },
                    { label: "Experience", val: candidate.experience_score },
                    { label: "Cross-Encoder", val: candidate.reranker_score },
                    { label: "Evidence Coverage", val: candidate.evidence_coverage_score },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700">{row.label}</span>
                        <span className="font-mono text-slate-900">{row.val.toFixed(1)}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${Math.min(100, row.val)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Parse warnings */}
              {candidate.parse_warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-800">
                    <AlertTriangle className="h-4 w-4" />
                    Parse & Date Anomaly Warnings
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900">
                    {candidate.parse_warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Human-in-the-loop override */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Human-in-the-Loop Experience Override
                    </h3>
                    <p className="text-xs text-slate-500">
                      Correct extracted experience years if date parsing missed non-standard formatting.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editedYears}
                    onChange={(e) => setEditedYears(e.target.value)}
                    className="w-28 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500">years</span>
                  <button
                    onClick={handleRecalc}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${saving ? "animate-spin" : ""}`} />
                    Recalculate Score
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "evidence" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Every requirement score is grounded to an exact resume section and supporting quote.
              </p>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Requirement</th>
                      <th className="px-4 py-2.5 font-medium">Evidence Status</th>
                      <th className="px-4 py-2.5 font-medium">Section</th>
                      <th className="px-4 py-2.5 font-medium">Supporting Resume Quote</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {candidate.evidence_items.map((item) => {
                      const meta = strengthMeta(item);
                      return (
                        <tr key={item.requirement} className="align-top">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {item.requirement}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600 capitalize">
                            {item.section}
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            {item.snippet ? (
                              <blockquote className="rounded-md bg-slate-50 border-l-2 border-indigo-400 px-2.5 py-1.5 italic text-slate-700">
                                “{item.snippet}”
                              </blockquote>
                            ) : (
                              <span className="text-slate-400">No direct snippet found</span>
                            )}
                            {item.transfer_note && (
                              <p className="mt-1.5 text-[11px] text-amber-700">
                                {item.transfer_note}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "skills" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" />
                    Demonstrated ({demonstrated.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {demonstrated.length > 0 ? (
                      demonstrated.map((i) => (
                        <span
                          key={i.requirement}
                          className="rounded-md bg-white border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-800"
                        >
                          {i.requirement}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">None demonstrated</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-800">
                    <ShieldAlert className="h-4 w-4" />
                    Missing ({missing.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {missing.length > 0 ? (
                      missing.map((i) => (
                        <span
                          key={i.requirement}
                          className="rounded-md bg-white border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-800"
                        >
                          {i.requirement}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">No missing JD skills</span>
                    )}
                  </div>
                </div>
              </div>

              {skillsOnly.length > 0 && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-sky-800">
                    Skills-Only Claims (Unverified in Work/Projects — 0.6x)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {skillsOnly.map((i) => (
                      <span
                        key={i.requirement}
                        className="rounded-md bg-white border border-sky-200 px-2.5 py-1 text-xs font-medium text-sky-800"
                      >
                        {i.requirement}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
                  <Sparkles className="h-4 w-4" />
                  Transferable Skills ({transferable.length})
                </div>
                {transferable.length > 0 ? (
                  <div className="space-y-2">
                    {transferable.map((i) => (
                      <div
                        key={i.requirement}
                        className="rounded-lg border border-amber-200 bg-white p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>{i.requirement}</span>
                          <span className="font-mono text-amber-700">
                            {i.score.toFixed(2)}x credit
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{i.transfer_note}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No transferable skill substitutions needed or detected.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === "stability" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Ranking Stability Across Weight Profiles
                  </h3>
                  <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {candidate.stability_label}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(candidate.stability_ranks).map(([preset, rank]) => (
                    <div
                      key={preset}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center"
                    >
                      <div className="text-[11px] font-medium text-slate-500">
                        {preset}
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                        #{rank}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Counterfactual Simulator: “What would boost this score?”
                  </h3>
                  <p className="text-xs text-slate-500">
                    Exact score gain and new rank if this candidate demonstrated each missing requirement.
                  </p>
                </div>
                {candidate.counterfactual_deltas.length > 0 ? (
                  <div className="space-y-2">
                    {candidate.counterfactual_deltas.map((cf) => (
                      <div
                        key={cf.skill}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            + Demonstrate {cf.skill}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className="text-emerald-700 font-semibold">
                            +{cf.score_delta.toFixed(1)} pts
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                          <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-slate-800">
                            {cf.new_final_score.toFixed(1)}% (Rank #{cf.new_rank})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <FileText className="h-4 w-4" />
                    All JD skills are already covered or non-missing.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "interview" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Deterministically generated questions grounded in verified resume snippets and missing mandatory requirements.
              </p>
              {candidate.interview_questions.length > 0 ? (
                <div className="space-y-3">
                  {candidate.interview_questions.map((q, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs text-slate-800"
                    >
                      <HelpCircle className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{q}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  No interview prompts generated for this candidate.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
