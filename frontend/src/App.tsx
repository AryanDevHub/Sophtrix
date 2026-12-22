import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Download,
  FileText,
  FileUp,
  LayoutGrid,
  Loader2,
  ShieldCheck,
  Sliders,
  Sparkles,
  Table2,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  API_BASE,
  fetchCurrentUser,
  fetchLatestSession,
  fetchSessions,
  getExportShortlistUrl,
  loadDemoSession,
  updateCandidateStatus,
} from "./api";
import { AuthGate } from "./components/AuthGate";
import { BatchUploadModal } from "./components/BatchUploadModal";
import { CandidateCard } from "./components/CandidateCard";
import { CandidateDrawer } from "./components/CandidateDrawer";
import { CandidateTable } from "./components/CandidateTable";
import { GlassSidebar, type PrimarySection } from "./components/GlassSidebar";
import {
  MatrixControlRail,
  type MatrixFilter,
  type MatrixSort,
} from "./components/MatrixControlRail";
import { OnboardingWorkspace } from "./components/OnboardingWorkspace";
import { ScheduleInviteModal } from "./components/ScheduleInviteModal";
import { TopHeader } from "./components/TopHeader";
import { UploadJDModal } from "./components/UploadJDModal";
import { useRankingSimulation } from "./hooks/useRankingSimulation";
import { useTheme } from "./hooks/useTheme";
import type {
  AuthResponse,
  AuthUser,
  CandidateEvaluation,
  InterviewConfirmResponse,
  ParsedJD,
  PipelineStatus,
  ScoringWeights,
  ScreeningSessionResponse,
  SessionSummary,
  SkillToggleMode,
} from "./types";
import { buildAnonymousMap } from "./utils/candidateDisplay";
import { RANKING_PRESETS } from "./utils/rankingPresets";

const CompareView = lazy(() =>
  import("./components/CompareView").then((m) => ({ default: m.CompareView }))
);
const AdvancedAnalyticsView = lazy(() =>
  import("./components/AdvancedAnalyticsView").then((m) => ({
    default: m.AdvancedAnalyticsView,
  }))
);
const SettingsView = lazy(() =>
  import("./components/SettingsView").then((m) => ({ default: m.SettingsView }))
);
const SophtrixCopilot = lazy(() =>
  import("./components/SophtrixCopilot").then((m) => ({
    default: m.SophtrixCopilot,
  }))
);

type PipelineFunnelTab =
  | "all"
  | "unreviewed"
  | "shortlisted"
  | "interview_scheduled"
  | "on_hold";

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();

  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem("sophtrix-auth-user");
      return saved ? (JSON.parse(saved) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("sophtrix-auth-token");
    if (!token || token === "local-guest-session") return;
    fetchCurrentUser(token)
      .then((user) => {
        if (!active) return;
        if (user) {
          setAuthUser(user);
          localStorage.setItem("sophtrix-auth-user", JSON.stringify(user));
        } else {
          localStorage.removeItem("sophtrix-auth-token");
          localStorage.removeItem("sophtrix-auth-user");
          setAuthUser(null);
        }
      })
      .catch(() => {
        // Keep current session on transient network failure
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthenticated = (auth: AuthResponse) => {
    setAuthUser(auth.user);
    try {
      localStorage.setItem("sophtrix-auth-token", auth.token);
      localStorage.setItem("sophtrix-auth-user", JSON.stringify(auth.user));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSignOut = () => {
    setAuthUser(null);
    try {
      localStorage.removeItem("sophtrix-auth-token");
      localStorage.removeItem("sophtrix-auth-user");
    } catch {
      // Ignore storage errors
    }
  };

  const [activeSection, setActiveSection] = useState<PrimarySection>("workspace");
  const [session, setSession] = useState<ScreeningSessionResponse | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loadingSessionSwitch, setLoadingSessionSwitch] = useState(false);

  const [parsedJd, setParsedJd] = useState<ParsedJD | null>(null);
  const [jdWarnings, setJdWarnings] = useState<string[]>([]);

  const [weights, setWeights] = useState<ScoringWeights>(RANKING_PRESETS.Balanced);
  const [skillOverrides, setSkillOverrides] = useState<
    Record<string, SkillToggleMode>
  >({});

  const [blindMode, setBlindMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<MatrixFilter>("all");
  const [pipelineTab, setPipelineTab] = useState<PipelineFunnelTab>("all");
  const [sortBy, setSortBy] = useState<MatrixSort>("score");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [scheduleCandidateId, setScheduleCandidateId] = useState<string | null>(
    null
  );

  const [uploadJdOpen, setUploadJdOpen] = useState(false);
  const [batchUploadOpen, setBatchUploadOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  const [loadingDemo, setLoadingDemo] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { isSimulating, rankDeltas, scheduleSimulation, resetRankTracking } =
    useRankingSimulation({
      session,
      onSessionUpdated: (updated) => {
        setSession(updated);
      },
      onError: (msg) => setError(msg),
    });

  const refreshSessionsList = useCallback(async () => {
    try {
      const list = await fetchSessions();
      setSessions(list);
    } catch {
      // Non-blocking
    }
  }, []);

  const hydrateSession = useCallback(
    (next: ScreeningSessionResponse) => {
      setSession(next);
      setParsedJd(next.parsed_jd);
      setJdWarnings(next.jd_warnings || []);
      setWeights(next.weights || RANKING_PRESETS.Balanced);
      setSkillOverrides({});
      setCompareIds([]);
      setSelectedCandidateId(null);
      resetRankTracking(next);
      void refreshSessionsList();
    },
    [refreshSessionsList, resetRankTracking]
  );

  useEffect(() => {
    let active = true;
    Promise.all([fetchLatestSession(), fetchSessions()])
      .then(([latest, list]) => {
        if (!active) return;
        setSessions(list);
        if (latest && latest.candidates.length > 0) {
          hydrateSession(latest);
        }
      })
      .catch(() => {
        // Empty workspace is fine on fresh DB
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hydrateSession]);

  const handleLoadDemo = async () => {
    setError(null);
    setLoadingDemo(true);
    try {
      const demo = await loadDemoSession();
      hydrateSession(demo);
      setActiveSection("workspace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load demo");
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleSwitchSession = async (sessionId: string) => {
    setError(null);
    setLoadingSessionSwitch(true);
    try {
      const res = await fetch(`${API_BASE}/sessions/${encodeURIComponent(sessionId)}`);
      const loaded: ScreeningSessionResponse | null = res.ok
        ? ((await res.json()) as ScreeningSessionResponse)
        : await fetchLatestSession();
      if (loaded) {
        hydrateSession(loaded);
        setActiveSection("workspace");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to switch session"
      );
    } finally {
      setLoadingSessionSwitch(false);
    }
  };

  const handleWeightChange = (key: keyof ScoringWeights, value: number) => {
    const next = { ...weights, [key]: value };
    setWeights(next);
    scheduleSimulation(next, skillOverrides, false);
  };

  const handlePresetSelect = (presetName: string) => {
    const preset = RANKING_PRESETS[presetName];
    if (!preset) return;
    setWeights(preset);
    scheduleSimulation(preset, skillOverrides, true);
  };

  const handleSkillToggle = (skill: string, mode: SkillToggleMode) => {
    const nextOverrides = { ...skillOverrides, [skill]: mode };
    setSkillOverrides(nextOverrides);
    scheduleSimulation(weights, nextOverrides, true);
  };

  const handleRecalculateExperience = async (
    candidateId: string,
    years: number
  ) => {
    scheduleSimulation(weights, skillOverrides, true, {
      [candidateId]: { total_experience_years: years },
    });
  };

  const handleQuickStatus = async (
    candidateId: string,
    status: PipelineStatus,
    note = "",
    reason = ""
  ) => {
    if (!session) return;
    try {
      const updatedApp = await updateCandidateStatus(
        session.session_id,
        candidateId,
        {
          status,
          recruiter_notes: note,
          decision_reason: reason,
        }
      );
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          candidates: prev.candidates.map((c) =>
            c.candidate_id === candidateId
              ? {
                  ...c,
                  status: updatedApp.status,
                  recruiter_notes: updatedApp.recruiter_notes,
                  decision_reason: updatedApp.decision_reason,
                  review_history: updatedApp.review_history,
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

  const handleSaveDecision = async (
    candidateId: string,
    payload: {
      status: PipelineStatus;
      decision_reason: string;
      recruiter_notes: string;
    }
  ) => {
    await handleQuickStatus(
      candidateId,
      payload.status,
      payload.recruiter_notes,
      payload.decision_reason
    );
  };

  const handleScheduleConfirmed = (confirmed: InterviewConfirmResponse) => {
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
  };

  const toggleCompare = (candidateId: string) => {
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

  const pipelineCounts = useMemo(() => {
    const counts = {
      all: candidates.length,
      unreviewed: 0,
      shortlisted: 0,
      interview_scheduled: 0,
      on_hold: 0,
    };
    for (const c of candidates) {
      const st = c.status || "unreviewed";
      if (st === "unreviewed") counts.unreviewed += 1;
      else if (st === "shortlisted") counts.shortlisted += 1;
      else if (st === "interview_scheduled") counts.interview_scheduled += 1;
      else if (st === "on_hold") counts.on_hold += 1;
    }
    return counts;
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = candidates.filter((c) => {
      if (pipelineTab !== "all") {
        const st = c.status || "unreviewed";
        if (st !== pipelineTab) return false;
      }

      if (activeFilter === "top_fit" && c.final_score < 85) return false;
      if (
        activeFilter === "low_coverage" &&
        c.evidence_coverage_score >= 40
      ) {
        return false;
      }
      if (
        activeFilter === "config_sensitive" &&
        c.stability_label !== "Config-Sensitive"
      ) {
        return false;
      }

      if (q) {
        const displayName = blindMode
          ? anonMap[c.candidate_id]?.label || ""
          : `${c.candidate_name} ${c.file_name}`;
        const skillsBlob = [
          ...(c.extracted_skills ?? []),
          ...(c.claimed_skills ?? []),
          ...c.evidence_items.map((e) => e.requirement),
        ]
          .join(" ")
          .toLowerCase();
        if (
          !displayName.toLowerCase().includes(q) &&
          !skillsBlob.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "experience") {
        return b.total_experience_years - a.total_experience_years;
      }
      if (sortBy === "coverage") {
        return b.evidence_coverage_score - a.evidence_coverage_score;
      }
      return b.final_score - a.final_score;
    });
  }, [
    activeFilter,
    anonMap,
    blindMode,
    candidates,
    pipelineTab,
    searchQuery,
    sortBy,
  ]);

  const kpis = useMemo(() => {
    if (candidates.length === 0) {
      return {
        processed: 0,
        avgMatch: 0,
        avgCoverage: 0,
        top3Stable: "—",
      };
    }
    const avgMatch =
      candidates.reduce((acc, c) => acc + c.final_score, 0) / candidates.length;
    const avgCoverage =
      candidates.reduce((acc, c) => acc + c.evidence_coverage_score, 0) /
      candidates.length;
    const top3 = candidates.slice(0, 3);
    const stableCount = top3.filter(
      (c) => c.stability_label === "Highly Stable"
    ).length;
    return {
      processed: candidates.length,
      avgMatch,
      avgCoverage,
      top3Stable: `${stableCount}/${top3.length} of Top 3`,
    };
  }, [candidates]);

  const activeCandidate: CandidateEvaluation | null =
    candidates.find((c) => c.candidate_id === selectedCandidateId) ?? null;

  if (!authUser) {
    return (
      <AuthGate
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="aurora-mesh min-h-screen text-[var(--text-primary)] pb-16 lg:pb-8">
      <div className="relative z-10 mx-auto max-w-[1600px] px-4 sm:px-6 pt-4 flex flex-col lg:flex-row gap-4 lg:gap-5 items-stretch lg:items-start">
        <GlassSidebar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          compareCount={compareIds.length}
          onOpenCopilot={() => setCopilotOpen(true)}
          onOpenUploadJD={() => setUploadJdOpen(true)}
          onOpenUploadBatch={() => setBatchUploadOpen(true)}
          onLoadDemo={handleLoadDemo}
          loadingDemo={loadingDemo}
        />

        <div className="flex-1 min-w-0 space-y-5">
          <TopHeader
            roleTitle={parsedJd?.role_title ?? ""}
            sessionId={session?.session_id || null}
            sessions={sessions}
            loadingSessionSwitch={loadingSessionSwitch}
            onSwitchSession={handleSwitchSession}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            blindMode={blindMode}
            onToggleBlindMode={() => setBlindMode((b) => !b)}
            theme={theme}
            onToggleTheme={toggleTheme}
            onOpenCopilot={() => setCopilotOpen(true)}
            user={authUser}
            onSignOut={handleSignOut}
          />

          {error && (
            <div className="glass-panel rounded-2xl border-rose-500/40 bg-rose-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {initialLoading ? (
            <div className="space-y-5 animate-fade-in">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="glass-panel rounded-2xl p-4 space-y-3 animate-pulse"
                  >
                    <div className="h-3 w-24 rounded bg-slate-300/50 dark:bg-white/10" />
                    <div className="h-7 w-16 rounded bg-slate-300/60 dark:bg-white/15" />
                    <div className="h-2.5 w-32 rounded bg-slate-300/40 dark:bg-white/10" />
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="glass-panel rounded-3xl p-5 flex items-center justify-between gap-4 animate-pulse"
                  >
                    <div className="flex items-center gap-3.5 flex-1">
                      <div className="h-10 w-10 rounded-full bg-slate-300/50 dark:bg-white/10" />
                      <div className="space-y-2 flex-1 max-w-md">
                        <div className="h-4 w-48 rounded bg-slate-300/60 dark:bg-white/15" />
                        <div className="h-3 w-full rounded bg-slate-300/40 dark:bg-white/10" />
                      </div>
                    </div>
                    <div className="h-14 w-14 rounded-full bg-slate-300/50 dark:bg-white/10" />
                  </div>
                ))}
              </div>
            </div>
          ) : activeSection === "workspace" ? (
            candidates.length === 0 ? (
              <OnboardingWorkspace
                parsedJd={parsedJd}
                sessions={sessions}
                loadingDemo={loadingDemo}
                onOpenUploadJD={() => setUploadJdOpen(true)}
                onOpenUploadBatch={() => setBatchUploadOpen(true)}
                onLoadDemo={handleLoadDemo}
                onSwitchSession={handleSwitchSession}
              />
            ) : (
              <div className="space-y-5 animate-fade-slide">
                {/* 4 Glass KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="glass-panel rounded-2xl p-4 relative overflow-hidden">
                    <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-violet-500/15 blur-xl" />
                    <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-violet-500/80 to-blue-400/80" />
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <span>Candidates Evaluated</span>
                      <Users className="h-4 w-4 text-violet-500" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">
                      {kpis.processed}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      {pipelineCounts.shortlisted} shortlisted ·{" "}
                      {pipelineCounts.interview_scheduled} scheduled
                    </div>
                  </div>

                  <div className="glass-panel rounded-2xl p-4 relative overflow-hidden">
                    <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-emerald-500/15 blur-xl" />
                    <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-500/80 to-cyan-400/80" />
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <span>Average Match</span>
                      <TrendingUp className="h-4 w-4 text-emerald-500" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                      {kpis.avgMatch.toFixed(1)}%
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Mean score across {kpis.processed} resumes
                    </div>
                  </div>

                  <div className="glass-panel rounded-2xl p-4 relative overflow-hidden">
                    <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-cyan-500/15 blur-xl" />
                    <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-cyan-400/80 to-blue-500/80" />
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <span>Evidence Coverage</span>
                      <ShieldCheck className="h-4 w-4 text-cyan-500" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold text-cyan-600 dark:text-cyan-400">
                      {kpis.avgCoverage.toFixed(0)}%
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Claimed skills backed by work/projects
                    </div>
                  </div>

                  <div className="glass-panel rounded-2xl p-4 relative overflow-hidden">
                    <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-orange-500/15 blur-xl" />
                    <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-[#FF8A3D]/90 to-pink-500/80" />
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <span>Top-3 Stability</span>
                      <Sparkles className="h-4 w-4 text-[#FF8A3D]" />
                    </div>
                    <div className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)]">
                      {kpis.top3Stable}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Stable across 4 presets (n={kpis.processed})
                    </div>
                  </div>
                </div>

                {/* Horizontal Pipeline Funnel + Export */}
                <div className="glass-panel rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["all", "All", pipelineCounts.all],
                        ["unreviewed", "To Review", pipelineCounts.unreviewed],
                        ["shortlisted", "Shortlisted", pipelineCounts.shortlisted],
                        [
                          "interview_scheduled",
                          "Scheduled",
                          pipelineCounts.interview_scheduled,
                        ],
                        ["on_hold", "On Hold", pipelineCounts.on_hold],
                      ] as const
                    ).map(([id, label, count]) => {
                      const active = pipelineTab === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPipelineTab(id)}
                          className={`relative inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "text-white"
                              : "text-[var(--text-secondary)] hover:bg-white/40 dark:hover:bg-white/5 hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="pipelineActivePill"
                              transition={{ type: "spring", stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-xl glass-pill-active"
                            />
                          )}
                          <span className="relative z-10">{label}</span>
                          <span
                            className={`relative z-10 rounded-md px-1.5 py-0.2 font-mono text-[10px] ${
                              active
                                ? "bg-white/20 text-white"
                                : "bg-[var(--glass-subtle-bg)] text-[var(--text-muted)]"
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileRailOpen((v) => !v)}
                      className="lg:hidden glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      Controls
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadJdOpen(true)}
                      className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-violet-400/50 transition"
                    >
                      <FileText className="h-3.5 w-3.5 text-violet-500" />
                      Upload / Edit JD
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchUploadOpen(true)}
                      className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-orange-400/50 transition"
                    >
                      <FileUp className="h-3.5 w-3.5 text-[#FF8A3D]" />
                      Upload Resumes
                    </button>
                    {session && (
                      <a
                        href={getExportShortlistUrl(session.session_id, blindMode)}
                        className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-emerald-500/45 transition"
                      >
                        <Download className="h-3.5 w-3.5 text-emerald-500" />
                        Export Shortlist CSV
                      </a>
                    )}
                  </div>
                </div>

                {/* Main Split: Control Rail + Candidate Cards */}
                <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 items-start">
                  <div
                    className={`w-full lg:w-[272px] shrink-0 ${
                      mobileRailOpen ? "block" : "hidden lg:block"
                    }`}
                  >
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
                      requirements={parsedJd?.requirements ?? []}
                      skillOverrides={skillOverrides}
                      onSkillToggle={handleSkillToggle}
                      isSimulating={isSimulating}
                    />
                  </div>

                  <div className="flex-1 min-w-0 space-y-3 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[var(--text-secondary)]">
                      <span>
                        Showing{" "}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {filteredCandidates.length}
                        </strong>{" "}
                        of{" "}
                        <strong className="font-mono text-[var(--text-primary)]">
                          {candidates.length}
                        </strong>{" "}
                        candidates
                      </span>
                      <div className="flex items-center gap-2.5">
                        {compareIds.length >= 2 && (
                          <button
                            type="button"
                            onClick={() => setActiveSection("compare")}
                            className="text-xs font-semibold text-violet-600 dark:text-violet-300 hover:underline"
                          >
                            Compare {compareIds.length} Selected →
                          </button>
                        )}
                        <div className="inline-flex rounded-xl glass-subtle p-0.5">
                          <button
                            type="button"
                            onClick={() => setViewMode("cards")}
                            aria-label="Card view"
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                              viewMode === "cards"
                                ? "glass-pill-active"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Cards
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewMode("table")}
                            aria-label="Table view"
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                              viewMode === "table"
                                ? "glass-pill-active"
                                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            <Table2 className="h-3.5 w-3.5" />
                            Table
                          </button>
                        </div>
                      </div>
                    </div>

                    {filteredCandidates.length === 0 ? (
                      <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {pipelineTab !== "all"
                            ? `No candidates in "${
                                pipelineTab === "interview_scheduled"
                                  ? "Scheduled"
                                  : pipelineTab === "on_hold"
                                  ? "On Hold"
                                  : pipelineTab === "unreviewed"
                                  ? "To Review"
                                  : "Shortlisted"
                              }" yet`
                            : "No candidates match the current filters"}
                        </div>
                        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                          {pipelineTab !== "all"
                            ? "Review candidates in All or To Review to shortlist, schedule interviews, or place them on hold."
                            : "Try clearing your search query or switching quick filters."}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setPipelineTab("all");
                            setActiveFilter("all");
                            setSearchQuery("");
                          }}
                          className="rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 transition"
                        >
                          Show All Candidates
                        </button>
                      </div>
                    ) : viewMode === "table" ? (
                      <CandidateTable
                        candidates={filteredCandidates}
                        blindMode={blindMode}
                        anonMap={anonMap}
                        requirements={parsedJd?.requirements ?? []}
                        minExperienceYears={
                          parsedJd?.min_experience_years ?? 0
                        }
                        compareIds={compareIds}
                        onToggleCompare={toggleCompare}
                        onInspect={setSelectedCandidateId}
                      />
                    ) : (
                      filteredCandidates.map((candidate) => (
                        <CandidateCard
                          key={candidate.candidate_id}
                          candidate={candidate}
                          blindMode={blindMode}
                          anonIdentity={anonMap[candidate.candidate_id]}
                          rankDelta={rankDeltas[candidate.candidate_id]}
                          weights={weights}
                          requirements={parsedJd?.requirements ?? []}
                          minExperienceYears={
                            parsedJd?.min_experience_years ?? 0
                          }
                          isSelectedForCompare={compareIds.includes(
                            candidate.candidate_id
                          )}
                          compareDisabled={
                            compareIds.length >= 4 &&
                            !compareIds.includes(candidate.candidate_id)
                          }
                          onToggleCompare={toggleCompare}
                          onInspect={setSelectedCandidateId}
                          onQuickStatus={(id, status) =>
                            void handleQuickStatus(id, status)
                          }
                          onPrepareSchedule={setScheduleCandidateId}
                        />
                      ))
                    )}
                  </div>
                </div>
              </div>
            )
          ) : (
            <Suspense
              fallback={
                <div className="glass-panel rounded-3xl p-14 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-5 w-5 animate-spin text-violet-500" />
                  Loading view...
                </div>
              }
            >
              {activeSection === "compare" && (
                <CompareView
                  candidates={candidates}
                  compareIds={compareIds}
                  requirements={parsedJd?.requirements ?? []}
                  minExperienceYears={parsedJd?.min_experience_years ?? 0}
                  blindMode={blindMode}
                  anonMap={anonMap}
                  onClearSelection={() => setCompareIds([])}
                  onInspectCandidate={setSelectedCandidateId}
                />
              )}

              {activeSection === "analytics" && (
                <AdvancedAnalyticsView
                  parsedJd={parsedJd}
                  jdWarnings={jdWarnings}
                  skillOverrides={skillOverrides}
                  candidates={candidates}
                  weights={weights}
                  blindMode={blindMode}
                  onSkillToggle={handleSkillToggle}
                  onOpenUploadJD={() => setUploadJdOpen(true)}
                  onOpenUploadResumes={() => setBatchUploadOpen(true)}
                  onInspectCandidate={(c) =>
                    setSelectedCandidateId(c.candidate_id)
                  }
                />
              )}

              {activeSection === "settings" && (
                <SettingsView
                  theme={theme}
                  onSetTheme={setTheme}
                  blindMode={blindMode}
                  onToggleBlindMode={() => setBlindMode((b) => !b)}
                  sessions={sessions}
                  activeSessionId={session?.session_id ?? null}
                  loadingSessionSwitch={loadingSessionSwitch}
                  onSwitchSession={handleSwitchSession}
                />
              )}
            </Suspense>
          )}
        </div>
      </div>

      {/* Drawers & Modals */}
      <CandidateDrawer
        candidate={activeCandidate}
        blindMode={blindMode}
        anonIdentity={
          activeCandidate ? anonMap[activeCandidate.candidate_id] : undefined
        }
        requirements={parsedJd?.requirements ?? []}
        minExperienceYears={parsedJd?.min_experience_years ?? 0}
        onClose={() => setSelectedCandidateId(null)}
        onRecalculateExperience={handleRecalculateExperience}
        onSaveDecision={handleSaveDecision}
        onPrepareSchedule={(id) => {
          setSelectedCandidateId(null);
          setScheduleCandidateId(id);
        }}
      />

      <UploadJDModal
        open={uploadJdOpen}
        onClose={() => setUploadJdOpen(false)}
        initialParsedJd={parsedJd}
        initialJdWarnings={jdWarnings}
        onJDAnalyzed={(nextJd, warnings, openBatchAfter) => {
          setParsedJd(nextJd);
          setJdWarnings(warnings);
          if (openBatchAfter) {
            setBatchUploadOpen(true);
          }
        }}
      />

      <BatchUploadModal
        open={batchUploadOpen}
        onClose={() => setBatchUploadOpen(false)}
        weights={weights}
        initialParsedJd={parsedJd}
        initialJdWarnings={jdWarnings}
        onSessionLoaded={(newSession) => {
          hydrateSession(newSession);
          setActiveSection("workspace");
        }}
      />

      <ScheduleInviteModal
        open={Boolean(scheduleCandidateId)}
        sessionId={session?.session_id ?? null}
        candidateId={scheduleCandidateId}
        blindMode={blindMode}
        onClose={() => setScheduleCandidateId(null)}
        onConfirmed={handleScheduleConfirmed}
      />

      <Suspense fallback={null}>
        <SophtrixCopilot
          open={copilotOpen}
          sessionId={session?.session_id ?? null}
          blindMode={blindMode}
          weights={weights}
          skillOverrides={skillOverrides}
          onClose={() => setCopilotOpen(false)}
          onSelectCandidate={(id) => {
            setCopilotOpen(false);
            setSelectedCandidateId(id);
          }}
        />
      </Suspense>
    </div>
  );
}

export default App;
