import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Database,
  Eye,
  EyeOff,
  FileUp,
  FlaskConical,
  Layers,
  Loader2,
  Sliders,
  Table2,
} from "lucide-react";
import { fetchLatestSession, loadDemoSession, simulateSession } from "./api";
import { BatchUploadModal } from "./components/BatchUploadModal";
import { CandidateDrawer } from "./components/CandidateDrawer";
import { EvalLabView } from "./components/EvalLabView";
import { JDIntelligenceView } from "./components/JDIntelligenceView";
import type {
  CandidateEvaluation,
  ScoringWeights,
  ScreeningSessionResponse,
  SkillToggleMode,
} from "./types";

type MainTab = "matrix" | "jd" | "eval";

const PRESETS: Record<string, ScoringWeights> = {
  Balanced: { skills: 0.45, semantic: 0.3, experience: 0.15, reranker: 0.1 },
  "Skills-Heavy": { skills: 0.65, semantic: 0.2, experience: 0.1, reranker: 0.05 },
  "Experience-Heavy": { skills: 0.3, semantic: 0.2, experience: 0.45, reranker: 0.05 },
  "Semantic-Heavy": { skills: 0.25, semantic: 0.55, experience: 0.1, reranker: 0.1 },
};

function stabilityBadgeClass(label: string) {
  if (label === "Highly Stable") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (label === "Moderate Variance") {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function coverageBadgeClass(score: number) {
  if (score >= 70) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 40) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>("matrix");
  const [blindMode, setBlindMode] = useState(false);
  const [session, setSession] = useState<ScreeningSessionResponse | null>(null);
  const [weights, setWeights] = useState<ScoringWeights>(PRESETS.Balanced);
  const [skillOverrides, setSkillOverrides] = useState<
    Record<string, SkillToggleMode>
  >({});
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [uploadOpen, setUploadOpen] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCandidate: CandidateEvaluation | null =
    session?.candidates.find((c) => c.candidate_id === selectedCandidateId) ??
    null;

  useEffect(() => {
    let active = true;
    fetchLatestSession()
      .then((latest) => {
        if (active && latest && latest.candidates.length > 0) {
          setSession(latest);
          setWeights(latest.weights);
        }
      })
      .catch(() => {
        // Ignore initial load error if backend is not yet started
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    setError(null);
    try {
      const res = await loadDemoSession();
      setSession(res);
      setWeights(res.weights);
      setSkillOverrides({});
      setSelectedCandidateId(null);
      setActiveTab("matrix");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load demo benchmark"
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  const runSimulation = async (
    nextWeights: ScoringWeights,
    nextOverrides: Record<string, SkillToggleMode>,
    candidateOverrides?: Record<string, { total_experience_years?: number }>
  ) => {
    if (!session) return;
    setSimulating(true);
    try {
      const updated = await simulateSession(session.session_id, {
        weights: nextWeights,
        skill_overrides: nextOverrides,
        candidate_overrides: candidateOverrides,
      });
      setSession(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimulating(false);
    }
  };

  const handleWeightChange = (key: keyof ScoringWeights, value: number) => {
    const next = { ...weights, [key]: value };
    setWeights(next);
    void runSimulation(next, skillOverrides);
  };

  const handlePresetClick = (presetName: string) => {
    const next = PRESETS[presetName];
    setWeights(next);
    void runSimulation(next, skillOverrides);
  };

  const handleSkillToggle = (skill: string, mode: SkillToggleMode) => {
    const nextOverrides = { ...skillOverrides, [skill]: mode };
    setSkillOverrides(nextOverrides);
    void runSimulation(weights, nextOverrides);
  };

  const handleRecalculateExperience = async (
    candidateId: string,
    newYears: number
  ) => {
    await runSimulation(weights, skillOverrides, {
      [candidateId]: { total_experience_years: newYears },
    });
  };

  const candidates = session?.candidates ?? [];
  const avgMatch =
    candidates.length > 0
      ? candidates.reduce((acc, c) => acc + c.final_score, 0) / candidates.length
      : 0;
  const avgCoverage =
    candidates.length > 0
      ? candidates.reduce((acc, c) => acc + c.evidence_coverage_score, 0) /
        candidates.length
      : 0;
  const top3StableCount = candidates
    .slice(0, 3)
    .filter((c) => c.stability_label === "Highly Stable").length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white font-mono text-sm font-bold">
              Sx
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 tracking-tight">
                Sophtrix — Evidence-Grounded Candidate Evaluation Matrix
              </h1>
              <p className="text-[11px] text-slate-500">
                100% Local Deterministic Pipeline • BGE-Base + Cross-Encoder + Skill Evidence
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setBlindMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                blindMode
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {blindMode ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {blindMode ? "Blind Screening: ON" : "Blind Screening: OFF"}
            </button>

            <button
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileUp className="h-3.5 w-3.5" />
              JD + Batch Upload
            </button>

            <button
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {loadingDemo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5" />
              )}
              Load 15-Resume Benchmark Demo
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1440px] gap-1 px-6 border-t border-slate-100">
          {[
            { id: "matrix" as MainTab, label: "Evaluation Matrix", icon: Table2 },
            { id: "jd" as MainTab, label: "JD Intelligence", icon: Layers },
            {
              id: "eval" as MainTab,
              label: "Algorithm Evaluation Lab",
              icon: FlaskConical,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition ${
                  activeTab === tab.id
                    ? "border-indigo-600 text-indigo-600"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-6 space-y-6">
        {error && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === "matrix" && (
          <div className="space-y-6">
            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Candidates Processed
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {candidates.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Avg Match Score
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {avgMatch.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Avg Evidence Coverage
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {avgCoverage.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Top-3 Stability Status
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {candidates.length > 0 ? `${top3StableCount}/3 Stable` : "—"}
                </div>
              </div>
            </div>

            {!session ? (
              <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
                <Table2 className="h-9 w-9 text-slate-400 mx-auto" />
                <h2 className="text-base font-semibold text-slate-900">
                  Ready for Evidence-Grounded Screening
                </h2>
                <p className="text-xs text-slate-500 max-w-lg mx-auto">
                  Click <strong>Load 15-Resume Benchmark Demo</strong> above to evaluate the 15 synthetic candidate archetypes in seconds, or upload your own JD and resumes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Control Rail */}
                <aside className="lg:col-span-4 xl:col-span-3 space-y-5 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700">
                      <Sliders className="h-3.5 w-3.5 text-indigo-600" />
                      Live Simulator
                    </div>
                    {simulating && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                    )}
                  </div>

                  {/* Presets */}
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.keys(PRESETS).map((preset) => (
                      <button
                        key={preset}
                        onClick={() => handlePresetClick(preset)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  {/* Weight Sliders */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    {(
                      [
                        ["skills", "Skills Evidence"],
                        ["semantic", "Semantic Fit"],
                        ["experience", "Experience"],
                        ["reranker", "Cross-Encoder"],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-600">{label}</span>
                          <span className="font-mono font-medium text-slate-900">
                            {Math.round(weights[key] * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={weights[key]}
                          onChange={(e) =>
                            handleWeightChange(key, parseFloat(e.target.value))
                          }
                          className="w-full accent-indigo-600"
                        />
                      </div>
                    ))}
                  </div>

                  {/* JD Skill Toggles */}
                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      JD Requirement Toggles
                    </div>
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {session.parsed_jd.requirements.map((req) => {
                        const defaultMode: SkillToggleMode =
                          req.weight >= 2 ? "mandatory" : "preferred";
                        const currentMode =
                          skillOverrides[req.skill] ?? defaultMode;
                        return (
                          <div
                            key={req.skill}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate font-medium text-slate-700">
                              {req.skill}
                            </span>
                            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px]">
                              {(
                                [
                                  ["mandatory", "Mand"],
                                  ["preferred", "Pref"],
                                  ["ignored", "Off"],
                                ] as const
                              ).map(([mode, shortLabel]) => (
                                <button
                                  key={mode}
                                  onClick={() =>
                                    handleSkillToggle(req.skill, mode)
                                  }
                                  className={`rounded px-1.5 py-0.5 font-medium transition ${
                                    currentMode === mode
                                      ? "bg-slate-900 text-white"
                                      : "text-slate-500 hover:text-slate-800"
                                  }`}
                                >
                                  {shortLabel}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </aside>

                {/* Leaderboard Table */}
                <section className="lg:col-span-8 xl:col-span-9 rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        {session.parsed_jd.role_title || "Candidate Leaderboard"}
                      </h2>
                      <p className="text-xs text-slate-500">
                        Click any row to open the 5-tab Evidence, Transferability & Counterfactual Drawer.
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      Session {session.session_id}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="px-4 py-3 font-medium">Rank</th>
                          <th className="px-4 py-3 font-medium">Candidate</th>
                          <th className="px-4 py-3 font-medium">Exp</th>
                          <th className="px-4 py-3 font-medium">Final Match</th>
                          <th className="px-4 py-3 font-medium">Breakdown (Sk / Sem / Exp / Re)</th>
                          <th className="px-4 py-3 font-medium">Evidence Coverage</th>
                          <th className="px-4 py-3 font-medium">Stability</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {candidates.map((c) => {
                          const displayName = blindMode
                            ? `Candidate #${String(c.rank).padStart(2, "0")}`
                            : c.candidate_name || c.file_name;
                          return (
                            <tr
                              key={c.candidate_id}
                              onClick={() => setSelectedCandidateId(c.candidate_id)}
                              className="cursor-pointer hover:bg-indigo-50/40 transition"
                            >
                              <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                                #{c.rank}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                                  <span>{displayName}</span>
                                  {c.parse_warnings.length > 0 && (
                                    <span title={c.parse_warnings.join(" | ")}>
                                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                                    </span>
                                  )}
                                </div>
                                {!blindMode && (
                                  <div className="font-mono text-[11px] text-slate-400">
                                    {c.file_name}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-700">
                                {c.total_experience_years.toFixed(1)}y
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-mono text-sm font-bold text-indigo-700">
                                  {c.final_score.toFixed(1)}%
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="w-40 space-y-1">
                                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                      className="bg-indigo-600"
                                      style={{ width: `${c.skills_score * 0.45}%` }}
                                      title={`Skills: ${c.skills_score.toFixed(1)}%`}
                                    />
                                    <div
                                      className="bg-sky-500"
                                      style={{ width: `${c.semantic_score * 0.3}%` }}
                                      title={`Semantic: ${c.semantic_score.toFixed(1)}%`}
                                    />
                                    <div
                                      className="bg-emerald-500"
                                      style={{ width: `${c.experience_score * 0.15}%` }}
                                      title={`Experience: ${c.experience_score.toFixed(1)}%`}
                                    />
                                    <div
                                      className="bg-amber-500"
                                      style={{ width: `${c.reranker_score * 0.1}%` }}
                                      title={`Reranker: ${c.reranker_score.toFixed(1)}%`}
                                    />
                                  </div>
                                  <div className="font-mono text-[10px] text-slate-400">
                                    {Math.round(c.skills_score)} /{" "}
                                    {Math.round(c.semantic_score)} /{" "}
                                    {Math.round(c.experience_score)} /{" "}
                                    {Math.round(c.reranker_score)}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${coverageBadgeClass(
                                    c.evidence_coverage_score
                                  )}`}
                                >
                                  {c.evidence_coverage_score.toFixed(0)}%
                                  {c.evidence_coverage_score < 35 ? " (Low)" : ""}
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${stabilityBadgeClass(
                                    c.stability_label
                                  )}`}
                                >
                                  {c.stability_label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {activeTab === "jd" && (
          <JDIntelligenceView
            parsedJd={session?.parsed_jd ?? null}
            jdWarnings={session?.jd_warnings ?? []}
            onOpenUpload={() => setUploadOpen(true)}
          />
        )}

        {activeTab === "eval" && <EvalLabView />}
      </main>

      <BatchUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        weights={weights}
        onSessionLoaded={(newSession) => {
          setSession(newSession);
          setWeights(newSession.weights);
          setSkillOverrides({});
          setSelectedCandidateId(null);
          setActiveTab("matrix");
        }}
      />

      <CandidateDrawer
        candidate={selectedCandidate}
        blindMode={blindMode}
        onClose={() => setSelectedCandidateId(null)}
        onRecalculateExperience={handleRecalculateExperience}
      />
    </div>
  );
}

export default App;
