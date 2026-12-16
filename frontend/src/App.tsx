import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  Database,
  Download,
  Eye,
  EyeOff,
  FileUp,
  FlaskConical,
  GitCompare,
  Layers,
  Loader2,
  Table2,
} from "lucide-react";
import {
  fetchLatestSession,
  fetchSessions,
  getExportShortlistUrl,
  loadDemoSession,
  simulateSession,
  updateCandidateStatus,
} from "./api";
import { BatchUploadModal } from "./components/BatchUploadModal";
import { CandidateCard } from "./components/CandidateCard";
import { CandidateDrawer } from "./components/CandidateDrawer";
import { ScheduleInviteModal } from "./components/ScheduleInviteModal";
import { UploadJDModal } from "./components/UploadJDModal";

const CompareView = lazy(() =>
  import("./components/CompareView").then((m) => ({ default: m.CompareView }))
);
const EvalLabView = lazy(() =>
  import("./components/EvalLabView").then((m) => ({ default: m.EvalLabView }))
);
const JDIntelligenceView = lazy(() =>
  import("./components/JDIntelligenceView").then((m) => ({
    default: m.JDIntelligenceView,
  }))
);
const SophtrixCopilot = lazy(() =>
  import("./components/SophtrixCopilot").then((m) => ({
    default: m.SophtrixCopilot,
  }))
);
import {
  MatrixControlRail,
  type MatrixFilter,
  type MatrixSort,
} from "./components/MatrixControlRail";
import { useRankingSimulation } from "./hooks/useRankingSimulation";
import type {
  CandidateEvaluation,
  ParsedJD,
  PipelineStatus,
  ScoringWeights,
  ScreeningSessionResponse,
  SessionSummary,
  SkillToggleMode,
} from "./types";
import {
  buildAnonymousMap,
  getCandidateDisplayName,
} from "./utils/candidateDisplay";
import { RANKING_PRESETS } from "./utils/rankingPresets";

type MainTab = "matrix" | "compare" | "jd" | "eval";
type PipelineFilter = "all" | PipelineStatus;

export function App() {
  const [activeTab, setActiveTab] = useState<MainTab>("matrix");
  const [blindMode, setBlindMode] = useState(false);
  const [session, setSession] = useState<ScreeningSessionResponse | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loadingSessionSwitch, setLoadingSessionSwitch] = useState(false);
  const [weights, setWeights] = useState<ScoringWeights>(
    RANKING_PRESETS.Balanced
  );
  const [skillOverrides, setSkillOverrides] = useState<
    Record<string, SkillToggleMode>
  >({});
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [scheduleCandidateId, setScheduleCandidateId] = useState<string | null>(
    null
  );
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<MatrixFilter>("all");
  const [pipelineFilter, setPipelineFilter] = useState<PipelineFilter>("all");
  const [sortBy, setSortBy] = useState<MatrixSort>("score");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadJdOpen, setUploadJdOpen] = useState(false);
  const [standaloneJd, setStandaloneJd] = useState<ParsedJD | null>(null);
  const [standaloneJdWarnings, setStandaloneJdWarnings] = useState<string[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSessionUpdated = useCallback(
    (updated: ScreeningSessionResponse) => {
      setSession(updated);
    },
    []
  );

  const { isSimulating, rankDeltas, scheduleSimulation, resetRankTracking } =
    useRankingSimulation({
      session,
      onSessionUpdated: handleSessionUpdated,
      onError: setError,
    });

  const applyNewSession = useCallback(
    (nextSession: ScreeningSessionResponse) => {
      setSession(nextSession);
      setStandaloneJd(nextSession.parsed_jd);
      setStandaloneJdWarnings(nextSession.jd_warnings);
      setWeights(nextSession.weights);
      setSkillOverrides({});
      setSelectedCandidateId(null);
      setCompareIds([]);
      resetRankTracking(nextSession);
    },
    [resetRankTracking]
  );

  const refreshSessionList = useCallback(() => {
    fetchSessions()
      .then((list) => setSessions(list))
      .catch(() => {
        // Ignore if backend unavailable
      });
  }, []);

  useEffect(() => {
    let active = true;
    refreshSessionList();
    fetchLatestSession()
      .then((latest) => {
        if (active && latest && latest.candidates.length > 0) {
          applyNewSession(latest);
        }
      })
      .catch(() => {
        // Backend may not be running yet
      });
    return () => {
      active = false;
    };
  }, [applyNewSession, refreshSessionList]);

  const handleSwitchSession = async (targetSessionId: string) => {
    if (!targetSessionId || targetSessionId === session?.session_id) return;
    setLoadingSessionSwitch(true);
    setError(null);
    try {
      const loaded = await simulateSession(targetSessionId, {});
      applyNewSession(loaded);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to switch screening session"
      );
    } finally {
      setLoadingSessionSwitch(false);
    }
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    setError(null);
    try {
      const res = await loadDemoSession();
      applyNewSession(res);
      refreshSessionList();
      setActiveTab("matrix");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load demo benchmark"
      );
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleWeightChange = (key: keyof ScoringWeights, value: number) => {
    const next = { ...weights, [key]: value };
    setWeights(next);
    scheduleSimulation(next, skillOverrides, false);
  };

  const handlePresetSelect = (presetName: string) => {
    const next = RANKING_PRESETS[presetName];
    if (!next) return;
    setWeights(next);
    scheduleSimulation(next, skillOverrides, true);
  };

  const handleSkillToggle = (skill: string, mode: SkillToggleMode) => {
    const nextOverrides = { ...skillOverrides, [skill]: mode };
    setSkillOverrides(nextOverrides);
    scheduleSimulation(weights, nextOverrides, false);
  };

  const handleRecalculateExperience = async (
    candidateId: string,
    newYears: number
  ) => {
    scheduleSimulation(weights, skillOverrides, true, {
      [candidateId]: { total_experience_years: newYears },
    });
  };

  const handleUpdatePipelineStatus = async (
    candidateId: string,
    payload: {
      status: PipelineStatus;
      decision_reason?: string;
      recruiter_notes?: string;
    }
  ) => {
    if (!session) return;
    try {
      const updated = await updateCandidateStatus(
        session.session_id,
        candidateId,
        payload
      );
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          candidates: prev.candidates.map((c) =>
            c.candidate_id === candidateId
              ? {
                  ...c,
                  status: updated.status,
                  recruiter_notes: updated.recruiter_notes,
                  decision_reason: updated.decision_reason,
                  updated_at: updated.updated_at,
                  review_history: updated.review_history,
                }
              : c
          ),
        };
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update pipeline status"
      );
    }
  };

  const handleToggleCompare = (candidateId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(candidateId)) {
        return prev.filter((id) => id !== candidateId);
      }
      if (prev.length >= 4) return prev;
      return [...prev, candidateId];
    });
  };

  const candidates = session?.candidates ?? [];
  const anonMap = useMemo(() => buildAnonymousMap(candidates), [candidates]);

  const selectedCandidate: CandidateEvaluation | null =
    candidates.find((c) => c.candidate_id === selectedCandidateId) ?? null;

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = candidates.filter((c) => {
      if (activeFilter === "top_fit" && c.final_score < 85) return false;
      if (activeFilter === "low_coverage" && c.evidence_coverage_score >= 40)
        return false;
      if (
        activeFilter === "config_sensitive" &&
        c.stability_label !== "Config-Sensitive"
      )
        return false;
      if (pipelineFilter !== "all" && c.status !== pipelineFilter) return false;

      if (!q) return true;
      const name = getCandidateDisplayName(c, blindMode, anonMap).toLowerCase();
      const skillMatch = c.extracted_skills.some((s) =>
        s.toLowerCase().includes(q)
      );
      const evidenceMatch = c.evidence_items.some((e) =>
        e.requirement.toLowerCase().includes(q)
      );
      return name.includes(q) || skillMatch || evidenceMatch;
    });

    const sorted = [...filtered];
    if (sortBy === "experience") {
      sorted.sort((a, b) => b.total_experience_years - a.total_experience_years);
    } else if (sortBy === "coverage") {
      sorted.sort((a, b) => b.evidence_coverage_score - a.evidence_coverage_score);
    } else {
      sorted.sort((a, b) => b.final_score - a.final_score);
    }
    return sorted;
  }, [
    activeFilter,
    anonMap,
    blindMode,
    candidates,
    pipelineFilter,
    searchQuery,
    sortBy,
  ]);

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
    <div className="min-h-screen flex flex-col bg-[#090D16] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#1E293B] bg-[#090D16]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-6 py-3">
          {/* Left: Logo + Session Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/sophtrix-logo.jpg"
              alt="Sophtrix Logo"
              className="h-9 w-9 rounded-lg border border-[#1E293B] object-cover shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-slate-100 tracking-tight truncate">
                Sophtrix
              </h1>
              <p className="text-[11px] text-slate-400 truncate">
                Evidence-Grounded Matrix
              </p>
            </div>

            {sessions.length > 0 && (
              <select
                value={session?.session_id ?? ""}
                onChange={(e) => void handleSwitchSession(e.target.value)}
                disabled={loadingSessionSwitch}
                title="Switch persisted screening session"
                className="ml-2 max-w-[230px] rounded-lg border border-[#1E293B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
              >
                {sessions.map((s) => {
                  const dateLabel = s.created_at
                    ? new Date(s.created_at).toLocaleDateString()
                    : "";
                  return (
                    <option key={s.session_id} value={s.session_id}>
                      {(s.role_title || s.session_id).slice(0, 26)} ({s.candidate_count}) • {dateLabel}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {/* Right: Upload JD | Upload Batch | Load Demo | Ask Sophtrix | Blind Screening */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUploadJdOpen(true)}
              className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 transition"
            >
              <Layers className="h-3.5 w-3.5" />
              Upload JD
            </button>

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600 transition"
            >
              <FileUp className="h-3.5 w-3.5" />
              Upload Batch
            </button>

            <button
              type="button"
              onClick={handleLoadDemo}
              disabled={loadingDemo}
              className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition"
            >
              {loadingDemo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5" />
              )}
              Load Demo
            </button>

            <button
              type="button"
              onClick={() => setCopilotOpen(true)}
              className="inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 transition"
            >
              <Bot className="h-3.5 w-3.5" />
              Ask Sophtrix
            </button>

            <button
              type="button"
              onClick={() => setBlindMode((prev) => !prev)}
              className={`inline-flex whitespace-nowrap items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                blindMode
                  ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-300"
                  : "border-[#1E293B] bg-[#111827] text-slate-300 hover:border-slate-600"
              }`}
            >
              {blindMode ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {blindMode ? "Blind: ON" : "Blind: OFF"}
            </button>
          </div>
        </div>

        {/* 4 Navigation Tabs */}
        <div className="mx-auto flex max-w-[1440px] gap-1 px-6 border-t border-[#1E293B] overflow-x-auto">
          {[
            { id: "matrix" as MainTab, label: "Evaluation Matrix", icon: Table2 },
            {
              id: "compare" as MainTab,
              label: `Compare Candidates (${compareIds.length}/4)`,
              icon: GitCompare,
            },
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
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex whitespace-nowrap items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-medium transition ${
                  activeTab === tab.id
                    ? "border-emerald-400 text-emerald-300"
                    : "border-transparent text-slate-400 hover:text-slate-200"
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
          <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === "matrix" && (
          <div className="space-y-6">
            {/* 4-Card KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Candidates Processed
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-100">
                  {candidates.length}
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Avg Match Score
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
                  {avgMatch.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Avg Evidence Coverage
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-cyan-400">
                  {avgCoverage.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4">
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Top-3 Stability Status
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-slate-100">
                  {candidates.length > 0 ? `${top3StableCount}/3 Stable` : "—"}
                </div>
              </div>
            </div>

            {!session ? (
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-10 space-y-6">
                <div className="text-center space-y-2">
                  <Table2 className="h-9 w-9 text-emerald-400 mx-auto" />
                  <h2 className="text-base font-semibold text-slate-100">
                    Evidence-Grounded Candidate Evaluation Workflow
                  </h2>
                  <p className="text-xs text-slate-400 max-w-lg mx-auto">
                    Follow the 3-step workflow below to evaluate resumes locally, or load the 15-resume synthetic benchmark demo immediately.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
                  <div className="rounded-xl border border-[#1E293B] bg-[#090D16] p-4 space-y-2">
                    <span className="font-mono text-[11px] font-semibold text-emerald-400">
                      STEP 1
                    </span>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Add Job Description
                    </h3>
                    <p className="text-xs text-slate-400">
                      Paste JD text or upload a .pdf/.docx to extract mandatory and preferred skills.
                    </p>
                    <button
                      type="button"
                      onClick={() => setUploadJdOpen(true)}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                    >
                      Upload JD →
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#1E293B] bg-[#090D16] p-4 space-y-2">
                    <span className="font-mono text-[11px] font-semibold text-cyan-400">
                      STEP 2
                    </span>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Upload Resumes
                    </h3>
                    <p className="text-xs text-slate-400">
                      Batch-screen 1–20 PDF/DOCX resumes with deterministic evidence verification.
                    </p>
                    <button
                      type="button"
                      onClick={() => setUploadOpen(true)}
                      className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20"
                    >
                      Upload Batch →
                    </button>
                  </div>

                  <div className="rounded-xl border border-[#1E293B] bg-[#090D16] p-4 space-y-2">
                    <span className="font-mono text-[11px] font-semibold text-amber-400">
                      STEP 3
                    </span>
                    <h3 className="text-sm font-semibold text-slate-100">
                      Review & Shortlist
                    </h3>
                    <p className="text-xs text-slate-400">
                      Inspect quoted resume snippets, shortlist top fits, and generate .ics invites.
                    </p>
                    <button
                      type="button"
                      onClick={handleLoadDemo}
                      disabled={loadingDemo}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      Load 15-Resume Benchmark Demo
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col lg:flex-row gap-6 items-start">
                <MatrixControlRail
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  activeFilter={activeFilter}
                  onFilterChange={setActiveFilter}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  weights={weights}
                  onWeightChange={handleWeightChange}
                  onPresetSelect={handlePresetSelect}
                  requirements={session.parsed_jd.requirements}
                  skillOverrides={skillOverrides}
                  onSkillToggle={handleSkillToggle}
                  isSimulating={isSimulating}
                />

                <section className="flex-1 w-full space-y-3">
                  {/* Horizontal Pipeline Funnel Tabs + Export */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#111827] px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "all" as PipelineFilter, label: "All", count: candidates.length },
                          {
                            id: "unreviewed" as PipelineFilter,
                            label: "To Review",
                            count: candidates.filter((c) => c.status === "unreviewed").length,
                          },
                          {
                            id: "shortlisted" as PipelineFilter,
                            label: "Shortlisted",
                            count: candidates.filter((c) => c.status === "shortlisted").length,
                          },
                          {
                            id: "interview_scheduled" as PipelineFilter,
                            label: "Scheduled",
                            count: candidates.filter((c) => c.status === "interview_scheduled").length,
                          },
                          {
                            id: "on_hold" as PipelineFilter,
                            label: "On Hold",
                            count: candidates.filter((c) => c.status === "on_hold").length,
                          },
                        ]
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPipelineFilter(tab.id)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            pipelineFilter === tab.id
                              ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                              : "border-[#1E293B] bg-[#090D16] text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {tab.label}{" "}
                          <span className="font-mono text-[11px] opacity-80">
                            ({tab.count})
                          </span>
                        </button>
                      ))}
                    </div>

                    <a
                      href={getExportShortlistUrl(session.session_id, blindMode)}
                      download
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Shortlist CSV
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#111827] px-4 py-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        {session.parsed_jd.role_title || "Candidate Evaluation Matrix"}
                      </h2>
                      <p className="text-xs text-slate-400">
                        Showing {filteredCandidates.length} of {candidates.length} candidates • Select 2–4 to compare side-by-side
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {compareIds.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("compare")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 transition"
                        >
                          <GitCompare className="h-3.5 w-3.5" />
                          Compare ({compareIds.length})
                        </button>
                      )}
                      <span className="font-mono text-[11px] text-slate-500">
                        Session {session.session_id}
                      </span>
                    </div>
                  </div>

                  {filteredCandidates.length > 0 ? (
                    <div className="space-y-3">
                      {filteredCandidates.map((c) => (
                        <CandidateCard
                          key={c.candidate_id}
                          candidate={c}
                          blindMode={blindMode}
                          anonIdentity={
                            anonMap[c.candidate_id] ?? {
                              index: c.rank,
                              shortId: `#${String(c.rank).padStart(2, "0")}`,
                              label: `Candidate #${String(c.rank).padStart(2, "0")}`,
                            }
                          }
                          rankDelta={rankDeltas[c.candidate_id] ?? 0}
                          weights={weights}
                          requirements={session.parsed_jd.requirements}
                          minExperienceYears={session.parsed_jd.min_experience_years}
                          isSelectedForCompare={compareIds.includes(
                            c.candidate_id
                          )}
                          compareDisabled={compareIds.length >= 4}
                          onToggleCompare={handleToggleCompare}
                          onInspect={setSelectedCandidateId}
                          onQuickStatus={(cid, status) =>
                            void handleUpdatePipelineStatus(cid, { status })
                          }
                          onPrepareSchedule={(cid) => setScheduleCandidateId(cid)}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-8 text-center text-xs text-slate-400">
                      No candidates match the current search or filter criteria.
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>
        )}

        <Suspense
          fallback={
            <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Loading workspace module...
            </div>
          }
        >
          {activeTab === "compare" && (
            <CompareView
              candidates={candidates}
              compareIds={compareIds}
              blindMode={blindMode}
              anonMap={anonMap}
              onClearSelection={() => setCompareIds([])}
              onInspectCandidate={setSelectedCandidateId}
            />
          )}

          {activeTab === "jd" && (
            <JDIntelligenceView
              parsedJd={standaloneJd ?? session?.parsed_jd ?? null}
              jdWarnings={
                standaloneJd ? standaloneJdWarnings : (session?.jd_warnings ?? [])
              }
              skillOverrides={skillOverrides}
              onSkillToggle={handleSkillToggle}
              onOpenUploadJD={() => setUploadJdOpen(true)}
              onOpenUploadResumes={() => setUploadOpen(true)}
            />
          )}

          {activeTab === "eval" && <EvalLabView />}
        </Suspense>
      </main>

      <UploadJDModal
        open={uploadJdOpen}
        onClose={() => setUploadJdOpen(false)}
        onJDAnalyzed={(parsed, warns) => {
          setStandaloneJd(parsed);
          setStandaloneJdWarnings(warns);
          setActiveTab("jd");
        }}
      />

      <BatchUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        weights={weights}
        initialParsedJd={standaloneJd}
        initialJdWarnings={standaloneJdWarnings}
        onSessionLoaded={(newSession) => {
          applyNewSession(newSession);
          refreshSessionList();
          setActiveTab("matrix");
        }}
      />

      <CandidateDrawer
        candidate={selectedCandidate}
        blindMode={blindMode}
        anonIdentity={
          selectedCandidate ? anonMap[selectedCandidate.candidate_id] : undefined
        }
        requirements={session?.parsed_jd.requirements ?? []}
        minExperienceYears={session?.parsed_jd.min_experience_years ?? 0}
        onClose={() => setSelectedCandidateId(null)}
        onRecalculateExperience={handleRecalculateExperience}
        onSaveDecision={handleUpdatePipelineStatus}
        onPrepareSchedule={(cid) => setScheduleCandidateId(cid)}
      />

      <ScheduleInviteModal
        open={scheduleCandidateId !== null}
        sessionId={session?.session_id ?? null}
        candidateId={scheduleCandidateId}
        blindMode={blindMode}
        onClose={() => setScheduleCandidateId(null)}
        onConfirmed={(confirmed) => {
          setSession((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              candidates: prev.candidates.map((c) =>
                c.candidate_id === confirmed.candidate_id
                  ? {
                      ...c,
                      status: confirmed.status,
                      review_history: confirmed.review_history,
                    }
                  : c
              ),
            };
          });
        }}
      />

      <Suspense fallback={null}>
        <SophtrixCopilot
          open={copilotOpen}
          sessionId={session?.session_id ?? null}
          blindMode={blindMode}
          weights={weights}
          skillOverrides={skillOverrides}
          onClose={() => setCopilotOpen(false)}
          onSelectCandidate={(cid) => {
            setCopilotOpen(false);
            setSelectedCandidateId(cid);
          }}
        />
      </Suspense>
    </div>
  );
}

export default App;
