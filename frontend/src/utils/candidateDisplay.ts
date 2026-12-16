import type { CandidateEvaluation, JDRequirement } from "../types";

export interface AnonymousIdentity {
  index: number;
  shortId: string;
  label: string;
}

export interface CandidateDecisionMetrics {
  mandatoryTotal: number;
  mandatoryMet: number;
  mandatoryDemonstrated: number;
  mandatoryMissing: number;
  preferredTotal: number;
  preferredDemonstrated: number;
  assessmentLabel: "Strong Match" | "Transferable Fit" | "Verification Required";
  verdictLine: string;
  experienceStatus: string;
}

export function computeCandidateDecisionMetrics(
  candidate: CandidateEvaluation,
  requirements: JDRequirement[],
  minExperienceYears: number
): CandidateDecisionMetrics {
  const bySkill = new Map(
    candidate.evidence_items.map((item) => [item.requirement.toLowerCase(), item])
  );

  const mandReqs =
    requirements.length > 0
      ? requirements.filter((r) => r.weight >= 2.0)
      : candidate.evidence_items.map((e) => ({
          skill: e.requirement,
          importance: 2,
          weight: 2,
          source_text: "",
        }));

  const prefReqs = requirements.filter((r) => r.weight < 2.0);

  let mandatoryMet = 0;
  let mandatoryDemonstrated = 0;
  let mandatoryMissing = 0;

  for (const req of mandReqs) {
    const item = bySkill.get(req.skill.toLowerCase());
    if (!item || item.score === 0) {
      mandatoryMissing += 1;
    } else {
      mandatoryMet += 1;
      if (item.score >= 0.99) {
        mandatoryDemonstrated += 1;
      }
    }
  }

  let preferredDemonstrated = 0;
  for (const req of prefReqs) {
    const item = bySkill.get(req.skill.toLowerCase());
    if (item && item.score >= 0.99) {
      preferredDemonstrated += 1;
    }
  }

  const mandatoryTotal = mandReqs.length;
  const preferredTotal = prefReqs.length;

  let assessmentLabel: CandidateDecisionMetrics["assessmentLabel"] =
    "Transferable Fit";
  if (
    candidate.evidence_coverage_score < 40 ||
    (mandatoryMissing > 0 && candidate.final_score < 65)
  ) {
    assessmentLabel = "Verification Required";
  } else if (
    candidate.final_score >= 80 &&
    mandatoryMissing === 0 &&
    candidate.evidence_coverage_score >= 70
  ) {
    assessmentLabel = "Strong Match";
  }

  const meetsExp =
    minExperienceYears <= 0 ||
    candidate.total_experience_years >= minExperienceYears;
  const experienceStatus = meetsExp
    ? minExperienceYears > 0
      ? `Meets ${minExperienceYears}+ yrs experience`
      : `${candidate.total_experience_years.toFixed(1)} yrs experience`
    : `${candidate.total_experience_years.toFixed(1)}/${minExperienceYears} yrs experience`;

  const reqSummary =
    mandatoryTotal > 0
      ? `${mandatoryDemonstrated}/${mandatoryTotal} required skills proven in work/projects`
      : `${candidate.evidence_items.filter((i) => i.score >= 0.99).length} skills proven`;

  const verdictLine = `${reqSummary} • ${experienceStatus} • ${candidate.stability_label} (#${candidate.rank})`;

  return {
    mandatoryTotal,
    mandatoryMet,
    mandatoryDemonstrated,
    mandatoryMissing,
    preferredTotal,
    preferredDemonstrated,
    assessmentLabel,
    verdictLine,
    experienceStatus,
  };
}

/**
 * Build a deterministic, session-level mapping from candidate_id to a stable
 * anonymous label (Candidate #01, Candidate #02...) that never shifts when
 * rankings reorder under weight or requirement changes.
 */
export function buildAnonymousMap(
  candidates: CandidateEvaluation[]
): Record<string, AnonymousIdentity> {
  const sortedIds = Array.from(
    new Set(candidates.map((c) => c.candidate_id))
  ).sort((a, b) => a.localeCompare(b));

  const map: Record<string, AnonymousIdentity> = {};
  sortedIds.forEach((id, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    map[id] = {
      index: idx + 1,
      shortId: `#${num}`,
      label: `Candidate #${num}`,
    };
  });
  return map;
}

export function getCandidateDisplayName(
  candidate: CandidateEvaluation,
  blindMode: boolean,
  anonMap: Record<string, AnonymousIdentity>
): string {
  if (blindMode) {
    return anonMap[candidate.candidate_id]?.label ?? "Candidate #--";
  }
  return candidate.candidate_name || candidate.file_name;
}
