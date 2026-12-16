import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Briefcase,
  CalendarPlus,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileText,
  GraduationCap,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trophy,
  User,
  Users,
  X,
  XCircle,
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
import type {
  CandidateEvaluation,
  JDRequirement,
  PipelineStatus,
  ResumeEvidenceItem,
} from "../types";
import {
  type AnonymousIdentity,
  computeCandidateDecisionMetrics,
  getCandidateDisplayName,
} from "../utils/candidateDisplay";
import { CandidateAvatar } from "./CandidateAvatar";
import { ScoreRing } from "./ScoreRing";

interface CandidateDrawerProps {
  candidate: CandidateEvaluation | null;
  blindMode: boolean;
  anonIdentity?: AnonymousIdentity;
  requirements: JDRequirement[];
  minExperienceYears?: number;
  onClose: () => void;
  onRecalculateExperience: (candidateId: string, newYears: number) => Promise<void>;
  onSaveDecision: (
    candidateId: string,
    payload: {
      status: PipelineStatus;
      decision_reason: string;
      recruiter_notes: string;
    }
  ) => Promise<void>;
  onPrepareSchedule: (candidateId: string) => void;
}

type DrawerTab =
  | "executive"
  | "skills"
  | "resume"
  | "experience"
  | "stability"
  | "advanced";

function strengthMeta(item: ResumeEvidenceItem) {
  if (item.score >= 0.99) {
    return {
      label: "Demonstrated (1.0x)",
      cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (item.transfer_note) {
    return {
      label: `Transferable (${item.score.toFixed(2)}x)`,
      cls: "border-cyan-500/35 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
    };
  }
  if (item.score >= 0.59) {
    return {
      label: "Skills-Only (0.6x)",
      cls: "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300",
    };
  }
  return {
    label: "Missing (0.0x)",
    cls: "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300",
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightMatchedSkills(text: string, skills: string[]): ReactNode {
  if (!skills.length || !text) return text;
  const sorted = [...skills]
    .filter((s) => s.trim().length >= 2)
    .sort((a, b) => b.length - a.length);
  if (!sorted.length) return text;

  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])(${sorted.map(escapeRegExp).join("|")})(?![A-Za-z0-9_+#])`,
    "gi"
  );
  const parts = text.split(pattern);
  if (parts.length === 1) return text;

  const skillSet = new Set(sorted.map((s) => s.toLowerCase()));
  return parts.map((part, idx) =>
    skillSet.has(part.toLowerCase()) ? (
      <mark
        key={idx}
        className="rounded bg-emerald-500/20 px-1 py-0.5 text-emerald-700 dark:text-emerald-300 font-semibold"
      >
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function CandidateDrawer({
  candidate,
  blindMode,
  anonIdentity,
  requirements,
  minExperienceYears = 0,
  onClose,
  onRecalculateExperience,
  onSaveDecision,
  onPrepareSchedule,
}: CandidateDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>("executive");
  const [editedYears, setEditedYears] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [decisionStatus, setDecisionStatus] =
    useState<PipelineStatus>("unreviewed");
  const [decisionReason, setDecisionReason] = useState("");
  const [recruiterNotes, setRecruiterNotes] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);

  useEffect(() => {
    if (candidate) {
      setActiveTab("executive");
      setEditedYears(String(candidate.total_experience_years));
      setDecisionStatus(candidate.status || "unreviewed");
      setDecisionReason(candidate.decision_reason || "");
      setRecruiterNotes(candidate.recruiter_notes || "");
    }
  }, [candidate?.candidate_id]);

  useEffect(() => {
    if (!candidate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [candidate, onClose]);

  const verifiedSkillSet = useMemo(() => {
    const set = new Set<string>();
    if (!candidate) return set;
    for (const item of candidate.evidence_items) {
      if (item.score >= 0.99 || (item.transfer_note && item.score > 0)) {
        set.add(item.requirement.toLowerCase());
      }
    }
    return set;
  }, [candidate]);

  const highlightTokens = useMemo(() => {
    if (!candidate) return [];
    return candidate.evidence_items
      .filter((i) => i.score >= 0.59)
      .map((i) => i.requirement);
  }, [candidate]);

  if (!candidate) return null;

  const fallbackAnon: AnonymousIdentity = anonIdentity ?? {
    index: candidate.rank,
    shortId: `#${String(candidate.rank).padStart(2, "0")}`,
    label: `Candidate #${String(candidate.rank).padStart(2, "0")}`,
  };

  const displayName = getCandidateDisplayName(candidate, blindMode, {
    [candidate.candidate_id]: fallbackAnon,
  });

  const radarData = [
    { metric: "Skills", value: candidate.skills_score },
    { metric: "Semantic", value: candidate.semantic_score },
    { metric: "Experience", value: candidate.experience_score },
    { metric: "Cross-Encoder", value: candidate.reranker_score },
    { metric: "Coverage", value: candidate.evidence_coverage_score },
  ];

  const strengths = candidate.evidence_items.filter(
    (i) => i.score >= 0.99 || (i.transfer_note && i.score > 0)
  );

  const mandatoryReqNames = new Set(
    requirements
      .filter((r) => r.weight >= 2.0)
      .map((r) => r.skill.toLowerCase())
  );
  const mandatoryItems = candidate.evidence_items.filter((i) =>
    mandatoryReqNames.size > 0
      ? mandatoryReqNames.has(i.requirement.toLowerCase())
      : true
  );

  const lowCoverage = candidate.evidence_coverage_score < 40;
  const decisionMetrics = computeCandidateDecisionMetrics(
    candidate,
    requirements,
    minExperienceYears
  );

  const missingMandatoryNames = mandatoryItems
    .filter((i) => i.score === 0)
    .map((i) => i.requirement);

  const verificationItems: string[] = [];
  if (missingMandatoryNames.length > 0) {
    verificationItems.push(
      `Missing mandatory requirement(s): ${missingMandatoryNames.join(", ")}`
    );
  }
  if (lowCoverage) {
    verificationItems.push(
      `Low Claimed Evidence Coverage (${candidate.evidence_coverage_score.toFixed(0)}% < 40%) — verify claimed skills in interview`
    );
  }
  for (const w of candidate.parse_warnings) {
    verificationItems.push(w);
  }

  const rankEntries = Object.entries(candidate.stability_ranks || {});
  const rankVals = rankEntries.map(([, r]) => r);
  const bestRank = rankVals.length > 0 ? Math.min(...rankVals) : candidate.rank;
  const worstRank = rankVals.length > 0 ? Math.max(...rankVals) : candidate.rank;
  const rankSpread = worstRank - bestRank;
  const largestShiftEntry = rankEntries
    .map(([preset, r]) => ({
      preset,
      rank: r,
      diff: Math.abs(r - candidate.rank),
    }))
    .sort((a, b) => b.diff - a.diff)[0];

  const sections = candidate.sections ?? {};
  const summaryLines = sections.summary ?? [];
  const experienceLines = sections.experience ?? [];
  const projectLines = sections.projects ?? [];
  const skillLines = sections.skills ?? [];
  const educationLines = sections.education ?? [];
  const achievementLines = sections.achievements ?? [];
  const leadershipLines = sections.leadership ?? [];
  const certificationLines = sections.certifications ?? [];
  const otherLines = sections.other ?? [];
  const profileLinks = candidate.profile_links ?? [];
  const projectLinks = candidate.project_links ?? [];
  const claimedSkills =
    candidate.claimed_skills && candidate.claimed_skills.length > 0
      ? candidate.claimed_skills
      : candidate.extracted_skills;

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

  const handleSaveDecisionClick = async () => {
    setSavingDecision(true);
    try {
      await onSaveDecision(candidate.candidate_id, {
        status: decisionStatus,
        decision_reason: decisionReason,
        recruiter_notes: recruiterNotes,
      });
    } finally {
      setSavingDecision(false);
    }
  };

  const tabs: { id: DrawerTab; label: string }[] = [
    { id: "executive", label: "Executive Summary" },
    { id: "skills", label: "Skills & Requirements" },
    { id: "resume", label: "Evidence & Resume" },
    { id: "experience", label: "Experience Analysis" },
    { id: "stability", label: "Ranking Stability" },
    { id: "advanced", label: "Advanced Scoring" },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Candidate Intelligence Dossier: ${displayName}`}
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-sm"
    >
      <div className="flex h-full w-full max-w-6xl flex-col glass-panel-strong border-l border-[var(--border-glass)] shadow-2xl animate-fade-slide">
        {/* Header Strip */}
        <div className="border-b border-[var(--border-subtle)] px-6 py-4 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <CandidateAvatar
                candidateId={candidate.candidate_id}
                displayName={displayName}
                blindMode={blindMode}
                anonymousShortId={fallbackAnon.shortId}
                size="lg"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-6 items-center rounded-lg glass-subtle px-2 font-mono text-xs font-bold text-[var(--text-primary)]">
                    #{candidate.rank}
                  </span>
                  <h2 className="truncate text-lg font-bold text-[var(--text-primary)]">
                    {displayName}
                  </h2>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      decisionMetrics.assessmentLabel === "Strong Match"
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : decisionMetrics.assessmentLabel === "Transferable Fit"
                        ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
                        : "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {decisionMetrics.assessmentLabel}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-[var(--text-muted)]">
                  {blindMode
                    ? "Identity Masked (Blind Screening Active)"
                    : candidate.file_name}{" "}
                  • {decisionMetrics.experienceStatus} •{" "}
                  {candidate.experience_confidence} confidence
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <ScoreRing score={candidate.final_score} size={58} />
              <button
                type="button"
                aria-label="Close candidate dossier"
                onClick={onClose}
                className="rounded-xl p-2 glass-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-xl border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                  lowCoverage
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    : "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                Claimed Coverage: {candidate.evidence_coverage_score.toFixed(0)}%
                {lowCoverage
                  ? " — Low Evidence Coverage (Verification Required)"
                  : ""}
              </span>
              <span className="rounded-xl glass-subtle px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
                Required: {decisionMetrics.mandatoryDemonstrated}/
                {decisionMetrics.mandatoryTotal} Proven
              </span>
              <span className="rounded-xl glass-subtle px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                {candidate.stability_label}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onPrepareSchedule(candidate.candidate_id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md shadow-violet-500/20 hover:brightness-105 transition"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Prepare &amp; Schedule Interview
            </button>
          </div>
        </div>

        {/* 6 Logical Section Tabs */}
        <div className="flex border-b border-[var(--border-subtle)] px-6 gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "border-violet-600 dark:border-violet-400 text-violet-700 dark:text-violet-300"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 1. EXECUTIVE SUMMARY */}
          {activeTab === "executive" && (
            <div className="space-y-6">
              {/* Top Executive Metrics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl glass-subtle p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Required Skills
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {decisionMetrics.mandatoryDemonstrated}/
                    {decisionMetrics.mandatoryTotal} Proven
                  </div>
                </div>
                <div className="rounded-2xl glass-subtle p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Preferred Skills
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-cyan-600 dark:text-cyan-400">
                    {decisionMetrics.preferredTotal > 0
                      ? `${decisionMetrics.preferredDemonstrated}/${decisionMetrics.preferredTotal} Proven`
                      : "None in JD"}
                  </div>
                </div>
                <div className="rounded-2xl glass-subtle p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Experience Status
                  </div>
                  <div className="mt-1 text-xs font-bold text-[var(--text-primary)]">
                    {decisionMetrics.experienceStatus}
                  </div>
                </div>
                <div className="rounded-2xl glass-subtle p-3.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Claimed Coverage
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[var(--text-primary)]">
                    {candidate.evidence_coverage_score.toFixed(0)}%
                  </div>
                </div>
              </div>

              {/* Why This Candidate Matches + Requires Verification */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-2xl glass-subtle p-5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    <Sparkles className="h-4 w-4" />
                    Why This Candidate Matches
                  </div>
                  {strengths.length > 0 ? (
                    <ul className="space-y-2.5 text-xs">
                      {strengths.slice(0, 4).map((s) => (
                        <li
                          key={s.requirement}
                          className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                            <span>{s.requirement}</span>
                            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-300">
                              {s.score >= 0.99
                                ? `Demonstrated • ${s.section}`
                                : `Transferable (${s.score.toFixed(2)}x)`}
                            </span>
                          </div>
                          {s.snippet && (
                            <p className="italic text-[var(--text-secondary)]">
                              “{s.snippet}”
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No verified demonstrated or transferable snippets found.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl glass-subtle p-5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    <ShieldAlert className="h-4 w-4" />
                    Requires Verification
                  </div>
                  {verificationItems.length > 0 ? (
                    <ul className="space-y-2 text-xs">
                      {verificationItems.map((v, i) => (
                        <li
                          key={i}
                          className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-amber-900 dark:text-amber-200"
                        >
                          {v}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                      No missing mandatory requirements, low-coverage flags, or date anomalies.
                    </div>
                  )}
                </div>
              </div>

              {/* Recruiter Decision & Audit Trail */}
              <div className="rounded-2xl glass-subtle p-5 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Recruiter Decision &amp; Audit Trail (Session-Scoped)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Pipeline Status
                    </label>
                    <select
                      value={decisionStatus}
                      onChange={(e) =>
                        setDecisionStatus(e.target.value as PipelineStatus)
                      }
                      className="w-full rounded-xl glass-subtle px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
                    >
                      <option
                        value="unreviewed"
                        className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                      >
                        Unreviewed
                      </option>
                      <option
                        value="shortlisted"
                        className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                      >
                        Shortlisted
                      </option>
                      <option
                        value="interview_scheduled"
                        className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                      >
                        Interview Scheduled
                      </option>
                      <option
                        value="on_hold"
                        className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                      >
                        On Hold
                      </option>
                      <option
                        value="rejected"
                        className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                      >
                        Rejected
                      </option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                      Decision Reason
                    </label>
                    <input
                      type="text"
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="e.g., Strong FastAPI + PostgreSQL production evidence"
                      className="w-full rounded-xl glass-subtle px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-[var(--text-muted)]">
                    Recruiter Notes
                  </label>
                  <textarea
                    rows={2}
                    value={recruiterNotes}
                    onChange={(e) => setRecruiterNotes(e.target.value)}
                    placeholder="Record screening observations or verification notes..."
                    className="w-full rounded-xl glass-subtle px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {candidate.review_history.length} audit entry/entries logged
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveDecisionClick}
                    disabled={savingDecision}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400 disabled:opacity-50 transition"
                  >
                    {savingDecision && (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Save Decision &amp; Log Audit
                  </button>
                </div>

                {candidate.review_history.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                    {[...candidate.review_history]
                      .reverse()
                      .slice(0, 5)
                      .map((entry, idx) => (
                        <div
                          key={entry.id ?? idx}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]"
                        >
                          <span className="font-mono">
                            {entry.previous_status} →{" "}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {entry.new_status}
                            </strong>
                            {entry.note ? ` — ${entry.note}` : ""}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {new Date(entry.created_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. SKILLS & REQUIREMENTS */}
          {activeTab === "skills" && (
            <div className="space-y-5">
              {/* Mandatory Checklist */}
              <div className="rounded-2xl glass-subtle p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Mandatory Requirements Checklist
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {mandatoryItems.map((item) => {
                    let icon = (
                      <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                    );
                    let tag = "Missing";
                    if (item.score >= 0.99) {
                      icon = (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      );
                      tag = "Demonstrated (1.0x)";
                    } else if (item.transfer_note && item.score > 0) {
                      icon = (
                        <Sparkles className="h-4 w-4 text-cyan-500 shrink-0" />
                      );
                      tag = `Transferable (${item.score.toFixed(2)}x)`;
                    } else if (item.score >= 0.59) {
                      icon = (
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                      );
                      tag = "Claimed (0.6x)";
                    }
                    return (
                      <div
                        key={item.requirement}
                        className="flex items-center justify-between rounded-xl glass-subtle px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {icon}
                          <span className="truncate font-semibold text-[var(--text-primary)]">
                            {item.requirement}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {tag}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Full Evidence Graph Table */}
              <div className="overflow-x-auto rounded-2xl glass-subtle">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Requirement</th>
                      <th className="px-4 py-3 font-semibold">Evidence Status</th>
                      <th className="px-4 py-3 font-semibold">Section</th>
                      <th className="px-4 py-3 font-semibold">
                        Supporting Resume Quote
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {candidate.evidence_items.map((item) => {
                      const meta = strengthMeta(item);
                      return (
                        <tr key={item.requirement} className="align-top">
                          <td className="px-4 py-3 font-bold text-[var(--text-primary)]">
                            {item.requirement}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[var(--text-muted)] capitalize">
                            {item.section}
                          </td>
                          <td className="px-4 py-3 text-[var(--text-secondary)]">
                            {item.snippet ? (
                              <blockquote className="rounded-xl border-l-2 border-emerald-500 bg-emerald-500/5 px-3 py-2 italic">
                                “{item.snippet}”
                              </blockquote>
                            ) : (
                              <span className="text-[var(--text-muted)]">
                                No direct snippet found
                              </span>
                            )}
                            {item.transfer_note && (
                              <p className="mt-1.5 text-[11px] text-cyan-700 dark:text-cyan-300">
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

          {/* 3. EVIDENCE & RESUME */}
          {activeTab === "resume" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 rounded-2xl glass-subtle p-6 space-y-5">
                <div className="border-b border-[var(--border-subtle)] pb-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xl font-bold text-[var(--text-primary)]">
                      {displayName}
                    </h3>
                    <span className="rounded-xl glass-subtle px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
                      {candidate.total_experience_years.toFixed(1)} yrs •{" "}
                      {candidate.experience_confidence} Confidence
                    </span>
                  </div>

                  {!blindMode && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                      {candidate.email && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                          <Mail className="h-3.5 w-3.5 text-cyan-500" />
                          {candidate.email}
                        </span>
                      )}
                      {candidate.phone && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                          <Phone className="h-3.5 w-3.5 text-emerald-500" />
                          {candidate.phone}
                        </span>
                      )}
                      {candidate.location && (
                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                          <MapPin className="h-3.5 w-3.5" />
                          {candidate.location}
                        </span>
                      )}
                    </div>
                  )}

                  {!blindMode && profileLinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {profileLinks.map((lnk) => (
                        <a
                          key={lnk.url}
                          href={lnk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20"
                        >
                          {lnk.label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    Source Document:{" "}
                    {blindMode ? "Redacted (Blind Screening ON)" : candidate.file_name}
                  </div>
                </div>

                {/* Summary */}
                <section className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <User className="h-3.5 w-3.5 text-cyan-500" />
                    Summary
                  </div>
                  {summaryLines.length > 0 ? (
                    <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                      {summaryLines.join(" ")}
                    </p>
                  ) : (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      No summary section extracted.
                    </p>
                  )}
                </section>

                {/* Experience */}
                <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <Briefcase className="h-3.5 w-3.5 text-emerald-500" />
                    Work Experience
                  </div>
                  {experienceLines.length > 0 ? (
                    <ul className="space-y-1.5 border-l-2 border-violet-500/30 pl-3.5 text-xs text-[var(--text-primary)]">
                      {experienceLines.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {highlightMatchedSkills(line, highlightTokens)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      No experience section extracted.
                    </p>
                  )}
                </section>

                {/* Projects */}
                <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Code2 className="h-3.5 w-3.5 text-cyan-500" />
                      Projects
                    </div>
                    {!blindMode && projectLinks.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {projectLinks.map((pl) => (
                          <a
                            key={pl.url}
                            href={pl.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {pl.title}: {pl.label}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  {projectLines.length > 0 ? (
                    <ul className="space-y-1.5 border-l-2 border-cyan-500/30 pl-3.5 text-xs text-[var(--text-primary)]">
                      {projectLines.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {highlightMatchedSkills(line, highlightTokens)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      No separate projects section extracted.
                    </p>
                  )}
                </section>

                {/* Skills */}
                <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                      Technical Skills
                    </div>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Emerald = Verified in Work/Projects
                    </span>
                  </div>
                  {claimedSkills.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {claimedSkills.map((skill) => {
                        const isVerified = verifiedSkillSet.has(
                          skill.toLowerCase()
                        );
                        return (
                          <span
                            key={skill}
                            className={`rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
                              isVerified
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "glass-subtle text-[var(--text-secondary)]"
                            }`}
                          >
                            {skill}
                          </span>
                        );
                      })}
                    </div>
                  ) : skillLines.length > 0 ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {skillLines.join(" • ")}
                    </p>
                  ) : (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      No skills section extracted.
                    </p>
                  )}
                </section>

                {/* Achievements */}
                {achievementLines.length > 0 && (
                  <section className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Trophy className="h-3.5 w-3.5 text-amber-500" />
                      Achievements &amp; Competitive Programming
                    </div>
                    <ul className="space-y-1 pl-3.5 border-l-2 border-amber-500/30 text-xs text-[var(--text-primary)]">
                      {achievementLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Leadership */}
                {leadershipLines.length > 0 && (
                  <section className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Users className="h-3.5 w-3.5 text-cyan-500" />
                      Leadership &amp; Positions of Responsibility
                    </div>
                    <ul className="space-y-1 pl-3.5 border-l-2 border-cyan-500/30 text-xs text-[var(--text-primary)]">
                      {leadershipLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Education & Certifications */}
                <section className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <GraduationCap className="h-3.5 w-3.5 text-violet-500" />
                    Education &amp; Certifications
                  </div>
                  {educationLines.length > 0 ? (
                    <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                      {educationLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-[var(--text-muted)]">
                      No education section extracted.
                    </p>
                  )}
                  {certificationLines.length > 0 && (
                    <div className="pt-2 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
                        <Award className="h-3.5 w-3.5" />
                        Certifications &amp; Courses
                      </div>
                      <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                        {certificationLines.map((line, idx) => (
                          <li key={idx}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                {/* Other Extracted Details */}
                {otherLines.length > 0 && (
                  <section className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <FileText className="h-3.5 w-3.5" />
                      Other Extracted Details
                    </div>
                    <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                      {otherLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              {/* Right Column: Evidence Snippets & Interview Guide Quick Access */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-2xl glass-subtle p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Evidence Quotes ({strengths.length})
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {strengths.length > 0 ? (
                      strengths.map((s) => (
                        <div
                          key={s.requirement}
                          className="rounded-xl glass-subtle p-2.5 text-xs space-y-1"
                        >
                          <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                            <span>{s.requirement}</span>
                            <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-300">
                              {s.score >= 0.99 ? "1.0x" : `${s.score.toFixed(2)}x`}
                            </span>
                          </div>
                          {s.snippet && (
                            <p className="text-[11px] italic text-[var(--text-secondary)]">
                              “{s.snippet}”
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">
                        No verified snippets captured.
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl glass-subtle p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                    Evidence-Linked Interview Prompts
                  </div>
                  {candidate.interview_questions.length > 0 ? (
                    <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                      {candidate.interview_questions.map((q, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 rounded-xl glass-subtle p-2.5"
                        >
                          <HelpCircle className="h-3.5 w-3.5 text-cyan-500 shrink-0 mt-0.5" />
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No interview prompts generated.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4. EXPERIENCE ANALYSIS */}
          {activeTab === "experience" && (
            <div className="space-y-5">
              <div className="rounded-2xl glass-subtle p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Extracted Experience &amp; Human-in-the-Loop Override
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Overqualified candidates (&ge; {minExperienceYears} yrs) are never penalized.
                    </p>
                  </div>
                  <span className="rounded-xl glass-subtle px-3 py-1 font-mono text-xs font-bold text-[var(--text-primary)]">
                    Experience Score: {candidate.experience_score.toFixed(1)}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={editedYears}
                    onChange={(e) => setEditedYears(e.target.value)}
                    className="w-24 rounded-xl glass-subtle px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus:outline-none"
                  />
                  <span className="text-xs text-[var(--text-muted)]">years</span>
                  <button
                    type="button"
                    onClick={handleRecalc}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${saving ? "animate-spin" : ""}`}
                    />
                    Recalculate Score
                  </button>
                </div>
              </div>

              {candidate.parse_warnings.length > 0 && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4" />
                    Date &amp; Parse Anomaly Warnings
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-amber-900 dark:text-amber-200">
                    {candidate.parse_warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* 5. RANKING STABILITY */}
          {activeTab === "stability" && (
            <div className="rounded-2xl glass-subtle p-5 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl glass-subtle p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Best Rank
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    #{bestRank}
                  </div>
                </div>
                <div className="rounded-xl glass-subtle p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Worst Rank
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-amber-600 dark:text-amber-300">
                    #{worstRank}
                  </div>
                </div>
                <div className="rounded-xl glass-subtle p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Rank Spread
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-[var(--text-primary)]">
                    {rankSpread} ({candidate.stability_label})
                  </div>
                </div>
                <div className="rounded-xl glass-subtle p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Largest Shift Preset
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                    {largestShiftEntry
                      ? `${largestShiftEntry.preset} (#${largestShiftEntry.rank})`
                      : "—"}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {Object.entries(candidate.stability_ranks).map(
                  ([preset, rank]) => (
                    <div
                      key={preset}
                      className="rounded-xl glass-subtle p-3 text-center"
                    >
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        {preset}
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)]">
                        #{rank}
                      </div>
                    </div>
                  )
                )}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Counterfactual Boosts (Missing Skills)
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Hypothetical score change if demonstrated in project/work evidence.
                  </p>
                </div>
                {candidate.counterfactual_deltas.length > 0 ? (
                  candidate.counterfactual_deltas.map((cf) => (
                    <div
                      key={cf.skill}
                      className="flex items-center justify-between rounded-xl glass-subtle px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">
                        + Demonstrate {cf.skill}
                      </span>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                          +{cf.score_delta.toFixed(1)} pts
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <span className="rounded-lg glass-subtle px-2 py-0.5 text-[var(--text-primary)]">
                          {cf.new_final_score.toFixed(1)}% (Rank #{cf.new_rank})
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    All JD skills are already covered.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 6. ADVANCED SCORING */}
          {activeTab === "advanced" && (
            <div className="rounded-2xl glass-subtle p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="var(--chart-grid)" />
                    <PolarAngleAxis
                      dataKey="metric"
                      tick={{ fill: "var(--chart-tick)", fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="Score"
                      dataKey="value"
                      stroke="#7C3AED"
                      fill="#7C3AED"
                      fillOpacity={0.22}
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
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: "Skills Evidence",
                    val: candidate.skills_score,
                    bar: "bg-emerald-400",
                  },
                  {
                    label: "Semantic Alignment (BGE)",
                    val: candidate.semantic_score,
                    bar: "bg-cyan-400",
                  },
                  {
                    label: "Experience Sufficiency",
                    val: candidate.experience_score,
                    bar: "bg-amber-400",
                  },
                  {
                    label: "Cross-Encoder Reranker",
                    val: candidate.reranker_score,
                    bar: "bg-violet-400",
                  },
                  {
                    label: "Claimed Evidence Coverage",
                    val: candidate.evidence_coverage_score,
                    bar: "bg-sky-400",
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {row.label}
                      </span>
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {row.val.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${row.bar}`}
                        style={{ width: `${Math.min(100, row.val)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Advisory Footer */}
        <div className="border-t border-[var(--border-subtle)] px-6 py-3 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <Info className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
          <span>
            Human Review Required — Final hiring decisions require human review. Sophtrix scores and evidence mappings are advisory.
          </span>
        </div>
      </div>
    </div>
  );
}
