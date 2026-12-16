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
  | "resume"
  | "evidence"
  | "matrix"
  | "stability"
  | "interview"
  | "decision";

function strengthMeta(item: ResumeEvidenceItem) {
  if (item.score >= 0.99) {
    return {
      label: "Demonstrated (1.0x)",
      cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    };
  }
  if (item.transfer_note) {
    return {
      label: `Transferable (${item.score.toFixed(2)}x)`,
      cls: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
    };
  }
  if (item.score >= 0.59) {
    return {
      label: "Skills-Only (0.6x)",
      cls: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    };
  }
  return {
    label: "Missing (0.0x)",
    cls: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function highlightMatchedSkills(
  text: string,
  skills: string[]
): ReactNode {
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
        className="rounded bg-emerald-500/20 px-1 py-0.5 text-emerald-300 font-medium"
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
  const [activeTab, setActiveTab] = useState<DrawerTab>("resume");
  const [editedYears, setEditedYears] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [decisionStatus, setDecisionStatus] =
    useState<PipelineStatus>("unreviewed");
  const [decisionReason, setDecisionReason] = useState("");
  const [recruiterNotes, setRecruiterNotes] = useState("");
  const [savingDecision, setSavingDecision] = useState(false);

  useEffect(() => {
    if (candidate) {
      setActiveTab("resume");
      setEditedYears(String(candidate.total_experience_years));
      setDecisionStatus(candidate.status || "unreviewed");
      setDecisionReason(candidate.decision_reason || "");
      setRecruiterNotes(candidate.recruiter_notes || "");
    }
  }, [candidate?.candidate_id]);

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
    { id: "resume", label: "Resume & Evidence" },
    { id: "evidence", label: "Evidence Graph" },
    { id: "matrix", label: "Score Matrix" },
    { id: "stability", label: "Stability & Simulator" },
    { id: "interview", label: "Interview Guide" },
    { id: "decision", label: "Decision & Audit Trail" },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-6xl flex-col border-l border-[#1E293B] bg-[#090D16] text-slate-100 shadow-2xl">
        {/* Zone 1: Header Strip */}
        <div className="border-b border-[#1E293B] bg-[#111827] px-6 py-4 space-y-3">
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
                  <span className="inline-flex h-6 items-center rounded-md border border-[#1E293B] bg-[#090D16] px-2 font-mono text-xs font-semibold text-slate-100">
                    #{candidate.rank}
                  </span>
                  <h2 className="truncate text-lg font-semibold text-slate-100">
                    {displayName}
                  </h2>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-400">
                  {blindMode
                    ? "Identity Masked (Blind Screening Active)"
                    : candidate.file_name}{" "}
                  • {candidate.experience_confidence} date confidence
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <ScoreRing score={candidate.final_score} size={58} />
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium ${
                  lowCoverage
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                Evidence Coverage: {candidate.evidence_coverage_score.toFixed(0)}%
                {lowCoverage
                  ? " — Low Evidence Coverage (Verification Required)"
                  : ""}
              </span>
              <span className="rounded-md border border-[#1E293B] bg-[#090D16] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                {candidate.stability_label}
              </span>
            </div>

            {/* Inline Experience Override + Schedule */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-400">Exp Years:</span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={editedYears}
                onChange={(e) => setEditedYears(e.target.value)}
                className="w-20 rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-1 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleRecalc}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${saving ? "animate-spin" : ""}`}
                />
                Recalculate Score
              </button>
              <button
                type="button"
                onClick={() => onPrepareSchedule(candidate.candidate_id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Prepare & Schedule Interview
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#1E293B] bg-[#0D1320] px-6 gap-1 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-medium transition ${
                activeTab === tab.id
                  ? "border-emerald-400 text-emerald-300"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "resume" && (
            <div className="space-y-6">
              {/* Recruiter Decision Summary Card */}
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                        decisionMetrics.assessmentLabel === "Strong Match"
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : decisionMetrics.assessmentLabel === "Transferable Fit"
                          ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-300"
                          : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {decisionMetrics.assessmentLabel}
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-100">
                      {candidate.final_score.toFixed(1)}% Overall Match
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-300">
                    <span>
                      Required:{" "}
                      <strong className="text-emerald-300">
                        {decisionMetrics.mandatoryDemonstrated}/
                        {decisionMetrics.mandatoryTotal}
                      </strong>{" "}
                      demonstrated
                    </span>
                    {decisionMetrics.preferredTotal > 0 && (
                      <span>
                        Preferred:{" "}
                        <strong className="text-cyan-300">
                          {decisionMetrics.preferredDemonstrated}/
                          {decisionMetrics.preferredTotal}
                        </strong>{" "}
                        demonstrated
                      </span>
                    )}
                    <span>{decisionMetrics.experienceStatus}</span>
                    <span>
                      Claimed Coverage:{" "}
                      <strong>{candidate.evidence_coverage_score.toFixed(0)}%</strong>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Why This Candidate Matches
                    </div>
                    {strengths.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-slate-300">
                        {strengths.slice(0, 4).map((s) => (
                          <li key={s.requirement}>
                            <strong className="text-slate-100">
                              {s.requirement}
                            </strong>{" "}
                            ({s.section}):{" "}
                            <span className="italic text-slate-400">
                              “{s.snippet}”
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-slate-500">
                        No verified demonstrated or transferable snippets found.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                      Requires Verification
                    </div>
                    {verificationItems.length > 0 ? (
                      <ul className="list-disc pl-4 space-y-1 text-amber-200/90">
                        {verificationItems.map((v, i) => (
                          <li key={i}>{v}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-emerald-300/80">
                        No missing mandatory requirements, low-coverage flags, or date anomalies.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column (60% -> 7/12): Structured Parsed Resume Sheet */}
              <div className="lg:col-span-7 rounded-xl border border-[#1E293B] bg-[#0D1320] p-6 space-y-5 shadow-inner">
                {/* Resume Sheet Header */}
                <div className="border-b border-[#1E293B] pb-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xl font-bold text-slate-100 tracking-tight">
                      {displayName}
                    </h3>
                    <span className="rounded-md border border-[#1E293B] bg-[#111827] px-2.5 py-1 font-mono text-[11px] text-slate-300">
                      {candidate.total_experience_years.toFixed(1)} yrs •{" "}
                      {candidate.experience_confidence} Date Confidence
                    </span>
                  </div>

                  {!blindMode && (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                      {candidate.email && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                          <Mail className="h-3.5 w-3.5 text-cyan-400" />
                          {candidate.email}
                        </span>
                      )}
                      {candidate.phone && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                          <Phone className="h-3.5 w-3.5 text-emerald-400" />
                          {candidate.phone}
                        </span>
                      )}
                      {candidate.location && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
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
                          className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/20 transition"
                        >
                          {lnk.label}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="font-mono text-[11px] text-slate-500">
                    Source:{" "}
                    {blindMode ? "Redacted (Blind Screening ON)" : candidate.file_name}
                  </div>

                  {candidate.parse_warnings.length > 0 && (
                    <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Parse Warnings
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-200/90">
                        {candidate.parse_warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Summary */}
                <section className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <User className="h-3.5 w-3.5 text-cyan-400" />
                    Summary
                  </div>
                  {summaryLines.length > 0 ? (
                    <p className="text-xs leading-relaxed text-slate-200">
                      {summaryLines.join(" ")}
                    </p>
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      No dedicated summary section extracted.
                    </p>
                  )}
                </section>

                {/* Experience */}
                <section className="space-y-2.5 border-t border-[#1E293B] pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Briefcase className="h-3.5 w-3.5 text-emerald-400" />
                    Experience
                  </div>
                  {experienceLines.length > 0 ? (
                    <ul className="space-y-1.5 border-l border-[#1E293B] pl-3.5 text-xs text-slate-200">
                      {experienceLines.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {highlightMatchedSkills(line, highlightTokens)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      No experience section extracted.
                    </p>
                  )}
                </section>

                {/* Projects */}
                <section className="space-y-2.5 border-t border-[#1E293B] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Code2 className="h-3.5 w-3.5 text-cyan-400" />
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
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                          >
                            {pl.title}: {pl.label}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  {projectLines.length > 0 ? (
                    <ul className="space-y-1.5 border-l border-[#1E293B] pl-3.5 text-xs text-slate-200">
                      {projectLines.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {highlightMatchedSkills(line, highlightTokens)}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      No separate projects section extracted.
                    </p>
                  )}
                </section>

                {/* Skills */}
                <section className="space-y-2.5 border-t border-[#1E293B] pt-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      Skills
                    </div>
                    <span className="text-[10px] text-slate-500">
                      Emerald = Verified in Work/Projects • Slate = Unverified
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
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                              isVerified
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                : "border-[#1E293B] bg-[#111827] text-slate-300"
                            }`}
                          >
                            {skill}
                          </span>
                        );
                      })}
                    </div>
                  ) : skillLines.length > 0 ? (
                    <p className="text-xs text-slate-300">
                      {skillLines.join(" • ")}
                    </p>
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      No skills section extracted.
                    </p>
                  )}
                </section>

                {/* Achievements & Competitive Programming */}
                {achievementLines.length > 0 && (
                  <section className="space-y-2 border-t border-[#1E293B] pt-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      Achievements & Competitive Programming
                    </div>
                    <ul className="space-y-1 border-l border-[#1E293B] pl-3.5 text-xs text-slate-200">
                      {achievementLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Leadership & Positions of Responsibility */}
                {leadershipLines.length > 0 && (
                  <section className="space-y-2 border-t border-[#1E293B] pt-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Users className="h-3.5 w-3.5 text-cyan-400" />
                      Leadership & Positions of Responsibility
                    </div>
                    <ul className="space-y-1 border-l border-[#1E293B] pl-3.5 text-xs text-slate-200">
                      {leadershipLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Education & Certifications */}
                <section className="space-y-2.5 border-t border-[#1E293B] pt-4">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <GraduationCap className="h-3.5 w-3.5 text-amber-400" />
                    Education & Certifications
                  </div>
                  {educationLines.length > 0 ? (
                    <ul className="space-y-1 text-xs text-slate-200">
                      {educationLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs italic text-slate-500">
                      No education section extracted.
                    </p>
                  )}
                  {certificationLines.length > 0 && (
                    <div className="pt-2 space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                        <Award className="h-3 w-3" />
                        Certifications & Courses
                      </div>
                      <ul className="space-y-1 text-xs text-slate-200">
                        {certificationLines.map((line, idx) => (
                          <li key={idx}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>

                {/* Other Extracted Details (Never hide remaining text) */}
                {otherLines.length > 0 && (
                  <section className="space-y-2 border-t border-[#1E293B] pt-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <FileText className="h-3.5 w-3.5 text-slate-400" />
                      Other Extracted Details
                    </div>
                    <ul className="space-y-1 text-xs text-slate-300">
                      {otherLines.map((line, idx) => (
                        <li key={idx}>{line}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>

              {/* Right Column (40% -> 5/12): Evidence & Gap Verification */}
              <div className="lg:col-span-5 space-y-4">
                {/* Mandatory Requirements Checklist */}
                <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Mandatory Requirements Checklist
                  </div>
                  <div className="space-y-1.5">
                    {mandatoryItems.map((item) => {
                      let icon = (
                        <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                      );
                      let tag = "Missing";
                      if (item.score >= 0.99) {
                        icon = (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        );
                        tag = "Demo (1.0x)";
                      } else if (item.transfer_note && item.score > 0) {
                        icon = (
                          <Sparkles className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                        );
                        tag = `Transfer (${item.score.toFixed(2)}x)`;
                      } else if (item.score >= 0.59) {
                        icon = (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        );
                        tag = "Claimed (0.6x)";
                      }
                      return (
                        <div
                          key={item.requirement}
                          className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {icon}
                            <span className="truncate text-slate-200 font-medium">
                              {item.requirement}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {tag}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Verified Strengths (1.0x & Transferable Snippets) */}
                <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Verified Strengths ({strengths.length})
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {strengths.length > 0 ? (
                      strengths.map((item) => (
                        <div
                          key={item.requirement}
                          className="rounded-lg border border-[#1E293B] bg-[#090D16] p-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-100">
                              {item.requirement}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                item.score >= 0.99
                                  ? "text-emerald-400"
                                  : "text-cyan-400"
                              }`}
                            >
                              {item.score >= 0.99
                                ? "1.0x • " + item.section
                                : `${item.score.toFixed(2)}x • ${item.section}`}
                            </span>
                          </div>
                          {item.snippet && (
                            <p className="text-[11px] italic text-slate-300">
                              “{item.snippet}”
                            </p>
                          )}
                          {item.transfer_note && (
                            <p className="text-[10px] text-cyan-300">
                              {item.transfer_note}
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-500">
                        No demonstrated or transferable strengths found.
                      </p>
                    )}
                  </div>
                </div>

                {/* Missing Skills & Counterfactual Boosts */}
                <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-400">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Missing Skills & Counterfactual Boosts
                  </div>
                  <div className="space-y-2">
                    {candidate.counterfactual_deltas.length > 0 ? (
                      candidate.counterfactual_deltas.map((cf) => (
                        <div
                          key={cf.skill}
                          className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-slate-200 truncate">
                            {cf.skill}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-400 shrink-0">
                            +{cf.score_delta.toFixed(1)} pts → #{cf.new_rank}
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-500">
                        No missing skill gaps remaining.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
            </div>
          )}

          {activeTab === "evidence" && (
            <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#111827]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#090D16] border-b border-[#1E293B] text-slate-400 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Skill</th>
                    <th className="px-4 py-2.5 font-medium">Strength</th>
                    <th className="px-4 py-2.5 font-medium">Section</th>
                    <th className="px-4 py-2.5 font-medium">
                      Supporting Quote & Transferability
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]">
                  {candidate.evidence_items.map((item) => {
                    const meta = strengthMeta(item);
                    return (
                      <tr key={item.requirement} className="align-top">
                        <td className="px-4 py-3 font-semibold text-slate-100">
                          {item.requirement}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-400 capitalize">
                          {item.section}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {item.snippet ? (
                            <blockquote className="rounded-md bg-[#090D16] border-l-2 border-emerald-500 px-2.5 py-1.5 italic text-slate-200">
                              “{item.snippet}”
                            </blockquote>
                          ) : (
                            <span className="text-slate-500">
                              No direct snippet found
                            </span>
                          )}
                          {item.transfer_note && (
                            <p className="mt-1.5 text-[11px] text-cyan-300">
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
          )}

          {activeTab === "matrix" && (
            <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#1E293B" />
                    <PolarAngleAxis
                      dataKey="metric"
                      tick={{ fill: "#CBD5E1", fontSize: 11 }}
                    />
                    <PolarRadiusAxis
                      domain={[0, 100]}
                      tick={false}
                      axisLine={false}
                    />
                    <Radar
                      name="Score"
                      dataKey="value"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.2}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#090D16",
                        borderColor: "#1E293B",
                        color: "#F1F5F9",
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
                    bar: "bg-emerald-500",
                  },
                  {
                    label: "Semantic Fit",
                    val: candidate.semantic_score,
                    bar: "bg-cyan-500",
                  },
                  {
                    label: "Experience",
                    val: candidate.experience_score,
                    bar: "bg-amber-400",
                  },
                  {
                    label: "Cross-Encoder",
                    val: candidate.reranker_score,
                    bar: "bg-violet-400",
                  },
                  {
                    label: "Evidence Coverage",
                    val: candidate.evidence_coverage_score,
                    bar: "bg-sky-400",
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{row.label}</span>
                      <span className="font-mono text-slate-100">
                        {row.val.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#090D16] overflow-hidden">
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

          {activeTab === "stability" && (
            <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5 space-y-5">
              {/* Enhanced Stability Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#1E293B] bg-[#090D16] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Best Rank
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-emerald-400">
                    #{bestRank}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E293B] bg-[#090D16] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Worst Rank
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-amber-300">
                    #{worstRank}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E293B] bg-[#090D16] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Rank Spread
                  </div>
                  <div className="mt-0.5 font-mono text-lg font-bold text-slate-100">
                    {rankSpread} ({candidate.stability_label})
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E293B] bg-[#090D16] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Largest Shift Preset
                  </div>
                  <div className="mt-0.5 font-mono text-xs font-semibold text-cyan-300">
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
                      className="rounded-lg border border-[#1E293B] bg-[#090D16] p-3 text-center"
                    >
                      <div className="text-[11px] font-medium text-slate-400">
                        {preset}
                      </div>
                      <div className="mt-1 font-mono text-xl font-bold text-slate-100">
                        #{rank}
                      </div>
                    </div>
                  )
                )}
              </div>

              <div className="space-y-2">
                <div>
                  <div className="text-xs font-semibold text-slate-200">
                    Backend Counterfactual Boosts (Missing Skills)
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Hypothetical score change if demonstrated in project/work evidence.
                  </p>
                </div>
                {candidate.counterfactual_deltas.length > 0 ? (
                  candidate.counterfactual_deltas.map((cf) => (
                    <div
                      key={cf.skill}
                      className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-100">
                        + Demonstrate {cf.skill}
                      </span>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-emerald-400 font-semibold">
                          +{cf.score_delta.toFixed(1)} pts
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                        <span className="rounded border border-[#1E293B] bg-[#111827] px-2 py-0.5 text-slate-200">
                          {cf.new_final_score.toFixed(1)}% (Rank #{cf.new_rank})
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <FileText className="h-4 w-4" />
                    All JD skills are covered.
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "interview" && (
            <div className="space-y-3">
              {candidate.interview_questions.length > 0 ? (
                candidate.interview_questions.map((q, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-xl border border-[#1E293B] bg-[#111827] p-4 text-xs text-slate-200"
                  >
                    <HelpCircle className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{q}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-[#1E293B] bg-[#111827] text-center text-xs text-slate-400 py-6">
                  No interview questions generated.
                </div>
              )}
            </div>
          )}

          {activeTab === "decision" && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Recruiter Decision (Session-Scoped)
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-slate-400">
                      Pipeline Status
                    </label>
                    <select
                      value={decisionStatus}
                      onChange={(e) =>
                        setDecisionStatus(e.target.value as PipelineStatus)
                      }
                      className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                    >
                      <option value="unreviewed">Unreviewed</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="interview_scheduled">
                        Interview Scheduled
                      </option>
                      <option value="on_hold">On Hold</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-slate-400">
                      Decision Reason
                    </label>
                    <input
                      type="text"
                      value={decisionReason}
                      onChange={(e) => setDecisionReason(e.target.value)}
                      placeholder="e.g., Strong FastAPI + PostgreSQL production evidence"
                      className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-slate-400">
                    Recruiter Notes
                  </label>
                  <textarea
                    rows={3}
                    value={recruiterNotes}
                    onChange={(e) => setRecruiterNotes(e.target.value)}
                    placeholder="Record screening observations, follow-up items, or verification notes..."
                    className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveDecisionClick}
                    disabled={savingDecision}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {savingDecision && (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Save Decision & Log Audit
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-5 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Review History Audit Trail ({candidate.review_history.length})
                </div>
                {candidate.review_history.length > 0 ? (
                  <div className="space-y-2">
                    {[...candidate.review_history]
                      .reverse()
                      .map((entry, idx) => (
                        <div
                          key={entry.id ?? idx}
                          className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3.5 py-2.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-slate-200">
                              {entry.previous_status} →{" "}
                              <strong className="text-emerald-400">
                                {entry.new_status}
                              </strong>
                            </span>
                            <span className="font-mono text-[10px] text-slate-500">
                              {entry.reviewer} •{" "}
                              {new Date(entry.created_at).toLocaleString()}
                            </span>
                          </div>
                          {entry.note && (
                            <p className="text-slate-400">{entry.note}</p>
                          )}
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No status transitions recorded yet for this session.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Zone 4: Advisory Footer */}
        <div className="border-t border-[#1E293B] bg-[#111827] px-6 py-3 flex items-center gap-2 text-[11px] text-slate-400">
          <Info className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
          <span>
            Human Review Required — Final hiring decisions require human review. Sophtrix scores and evidence mappings are advisory.
          </span>
        </div>
      </div>
    </div>
  );
}
