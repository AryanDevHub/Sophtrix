export type SectionType =
  | "summary"
  | "skills"
  | "experience"
  | "projects"
  | "education"
  | "other";

export type SkillToggleMode = "mandatory" | "preferred" | "ignored";

export interface JDRequirement {
  skill: string;
  importance: number;
  weight: number;
  source_text: string;
}

export interface ParsedJD {
  role_title: string;
  min_experience_years: number;
  required_skills: string[];
  preferred_skills: string[];
  requirements: JDRequirement[];
  responsibilities: string[];
  raw_text: string;
}

export interface ResumeEvidenceItem {
  requirement: string;
  section: SectionType;
  strength: number; // 1.0, 0.6, 0.45-0.7, 0.0
  score: number;
  snippet: string;
  rationale: string;
  transfer_note: string;
}

export interface CounterfactualDelta {
  skill: string;
  score_delta: number;
  new_final_score: number;
  new_rank: number;
}

export interface ScoringWeights {
  skills: number;
  semantic: number;
  experience: number;
  reranker: number;
}

export interface CandidateEvaluation {
  candidate_id: string;
  candidate_name: string;
  file_name: string;
  rank: number;
  final_score: number;
  skills_score: number;
  semantic_score: number;
  experience_score: number;
  reranker_score: number;
  evidence_items: ResumeEvidenceItem[];
  evidence_coverage_score: number;
  stability_ranks: Record<string, number>;
  stability_label: string;
  interview_questions: string[];
  parse_warnings: string[];
  total_experience_years: number;
  experience_confidence: "High" | "Medium" | "Low";
  extracted_skills: string[];
  counterfactual_deltas: CounterfactualDelta[];
}

export interface ScreeningSessionResponse {
  session_id: string;
  parsed_jd: ParsedJD;
  weights: ScoringWeights;
  jd_warnings: string[];
  candidates: CandidateEvaluation[];
}

export interface JDAnalyzeResponse {
  parsed_jd: ParsedJD;
  jd_warnings: string[];
}

export interface StrategyMetrics {
  strategy_name: string;
  precision_at_3: number;
  ndcg_at_5: number;
  keyword_stuffer_trap_rate: number;
  ranked_files: string[];
  scores: Record<string, number>;
}

export interface BenchmarkResponse {
  strategies: StrategyMetrics[];
  per_candidate_ranks: Record<string, Record<string, number>>;
}
