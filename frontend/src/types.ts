export type SectionType =
  | "summary"
  | "skills"
  | "experience"
  | "projects"
  | "education"
  | "achievements"
  | "leadership"
  | "certifications"
  | "other";

export type SkillToggleMode = "mandatory" | "preferred" | "ignored";

export type PipelineStatus =
  | "unreviewed"
  | "shortlisted"
  | "on_hold"
  | "rejected"
  | "interview_scheduled";

export interface ReviewHistoryItem {
  id?: number;
  previous_status: PipelineStatus | string;
  new_status: PipelineStatus | string;
  reviewer: string;
  note: string;
  created_at: string;
}

export interface PipelineStatusResponse {
  session_id: string;
  candidate_id: string;
  status: PipelineStatus;
  recruiter_notes: string;
  decision_reason: string;
  updated_at?: string | null;
  review_history: ReviewHistoryItem[];
}

export type InterviewRound =
  | "Technical Screen"
  | "System Design"
  | "Hiring Manager";

export interface InterviewScheduleInput {
  interview_date: string;
  start_time: string;
  duration_minutes: 30 | 45 | 60;
  timezone: string;
  interviewer_name: string;
  interview_round: InterviewRound;
  meeting_link: string;
}

export interface InterviewPrepBrief {
  demonstrated_strengths: { skill: string; snippet: string; section: string }[];
  focus_areas: string[];
  interview_questions: string[];
}

export interface InterviewDraftResponse {
  session_id: string;
  candidate_id: string;
  candidate_name: string;
  email_subject: string;
  email_body: string;
  prep_brief: InterviewPrepBrief;
  suggested_schedule: InterviewScheduleInput;
}

export interface InterviewConfirmResponse {
  session_id: string;
  candidate_id: string;
  status: PipelineStatus;
  schedule: InterviewScheduleInput;
  confirmed_at: string;
  ics_content: string;
  ics_filename: string;
  review_history: ReviewHistoryItem[];
}

export type CopilotIntent =
  | "jd_summary"
  | "app_guide"
  | "evidence_lookup"
  | "ranking_explanation"
  | "interview_prep";

export type EngineMode =
  | "llm_verified"
  | "bge_deterministic"
  | "keyword_deterministic";

export interface CopilotCitation {
  candidate_id: string;
  candidate_name: string;
  snippet: string;
  section: string;
  strength_label: string;
  score: number;
}

export interface CopilotScoreComparison {
  candidate_id: string;
  candidate_name: string;
  rank: number;
  final_score: number;
  skills_score: number;
  semantic_score: number;
  experience_score: number;
  reranker_score: number;
  evidence_coverage_score: number;
  missing_mandatory: string[];
}

export interface CopilotAskResponse {
  intent: CopilotIntent;
  engine_mode: EngineMode;
  answer: string;
  verified_facts: string[];
  citations: CopilotCitation[];
  score_comparisons: CopilotScoreComparison[];
  privacy_notice: string;
}

export interface SessionSummary {
  session_id: string;
  role_title: string;
  candidate_count: number;
  created_at?: string | null;
}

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
  claimed_skills?: string[];
  sections?: Partial<Record<SectionType, string[]>>;
  email?: string;
  phone?: string;
  location?: string;
  profile_links?: { label: string; url: string }[];
  project_links?: { title: string; url: string; label: string }[];
  counterfactual_deltas: CounterfactualDelta[];
  status: PipelineStatus;
  recruiter_notes: string;
  decision_reason: string;
  updated_at?: string | null;
  review_history: ReviewHistoryItem[];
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

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  is_guest: boolean;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}
