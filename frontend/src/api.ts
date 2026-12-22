import type {
  AuthResponse,
  AuthUser,
  BenchmarkResponse,
  CopilotAskResponse,
  InterviewConfirmResponse,
  InterviewDraftResponse,
  InterviewScheduleInput,
  JDAnalyzeResponse,
  ParsedJD,
  PipelineStatus,
  PipelineStatusResponse,
  ScoringWeights,
  ScreeningSessionResponse,
  SessionSummary,
  SkillToggleMode,
} from "./types";

const rawApiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
export const API_BASE = rawApiBase
  ? rawApiBase.replace(/\/+$/, "").endsWith("/api")
    ? rawApiBase.replace(/\/+$/, "")
    : `${rawApiBase.replace(/\/+$/, "")}/api`
  : "/api";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export async function loadDemoSession(): Promise<ScreeningSessionResponse> {
  const res = await fetch(`${API_BASE}/screen/load-demo`, {
    method: "POST",
  });
  return handleJson<ScreeningSessionResponse>(res);
}

export async function analyzeJD(
  jdText: string,
  jdFile?: File | null
): Promise<JDAnalyzeResponse> {
  const form = new FormData();
  if (jdText.trim()) form.append("jd_text", jdText);
  if (jdFile) form.append("file", jdFile);
  const res = await fetch(`${API_BASE}/jd/analyze`, {
    method: "POST",
    body: form,
  });
  return handleJson<JDAnalyzeResponse>(res);
}

export async function screenBatch(
  parsedJd: ParsedJD,
  files: File[],
  weights: ScoringWeights
): Promise<ScreeningSessionResponse> {
  const form = new FormData();
  form.append("jd_json", JSON.stringify(parsedJd));
  form.append("weights_json", JSON.stringify(weights));
  for (const f of files) {
    form.append("files", f);
  }
  const res = await fetch(`${API_BASE}/screen/batch`, {
    method: "POST",
    body: form,
  });
  return handleJson<ScreeningSessionResponse>(res);
}

export async function simulateSession(
  sessionId: string,
  payload: {
    weights?: ScoringWeights;
    skill_overrides?: Record<string, SkillToggleMode>;
    candidate_overrides?: Record<string, { total_experience_years?: number }>;
  }
): Promise<ScreeningSessionResponse> {
  const res = await fetch(`${API_BASE}/screen/${sessionId}/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<ScreeningSessionResponse>(res);
}

export async function fetchBenchmark(): Promise<BenchmarkResponse> {
  const res = await fetch(`${API_BASE}/evaluation/benchmark`);
  return handleJson<BenchmarkResponse>(res);
}

export async function fetchLatestSession(): Promise<ScreeningSessionResponse | null> {
  const res = await fetch(`${API_BASE}/sessions/latest`);
  if (!res.ok) return null;
  const data = await res.json();
  return data as ScreeningSessionResponse | null;
}

export async function fetchSessions(): Promise<SessionSummary[]> {
  const res = await fetch(`${API_BASE}/sessions`);
  if (!res.ok) return [];
  const data = (await res.json()) as { sessions?: SessionSummary[] };
  return data.sessions ?? [];
}

export async function updateCandidateStatus(
  sessionId: string,
  candidateId: string,
  payload: {
    status: PipelineStatus;
    recruiter_notes?: string;
    decision_reason?: string;
    reviewer?: string;
  }
): Promise<PipelineStatusResponse> {
  const res = await fetch(
    `${API_BASE}/screen/${sessionId}/candidates/${encodeURIComponent(
      candidateId
    )}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleJson<PipelineStatusResponse>(res);
}

export function getExportShortlistUrl(
  sessionId: string,
  blind: boolean
): string {
  return `${API_BASE}/screen/${sessionId}/export-shortlist?blind=${blind}`;
}

export async function draftInterviewInvite(
  sessionId: string,
  candidateId: string,
  blind: boolean
): Promise<InterviewDraftResponse> {
  const res = await fetch(
    `${API_BASE}/screen/${sessionId}/candidates/${encodeURIComponent(
      candidateId
    )}/invite/draft?blind=${blind}`,
    { method: "POST" }
  );
  return handleJson<InterviewDraftResponse>(res);
}

export async function confirmInterviewInvite(
  sessionId: string,
  candidateId: string,
  payload: InterviewScheduleInput & {
    email_subject?: string;
    email_body?: string;
    reviewer?: string;
  }
): Promise<InterviewConfirmResponse> {
  const res = await fetch(
    `${API_BASE}/screen/${sessionId}/candidates/${encodeURIComponent(
      candidateId
    )}/invite/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleJson<InterviewConfirmResponse>(res);
}

export async function askSophtrixCopilot(
  sessionId: string,
  payload: {
    question: string;
    blind_mode: boolean;
    weights?: ScoringWeights;
    skill_overrides?: Record<string, SkillToggleMode>;
  }
): Promise<CopilotAskResponse> {
  const res = await fetch(`${API_BASE}/screen/${sessionId}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<CopilotAskResponse>(res);
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<AuthResponse>(res);
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleJson<AuthResponse>(res);
}

export async function enterAsGuest(): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/guest`, { method: "POST" });
  return handleJson<AuthResponse>(res);
}

export async function fetchCurrentUser(token: string): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as AuthUser;
}
