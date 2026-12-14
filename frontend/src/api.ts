import type {
  BenchmarkResponse,
  JDAnalyzeResponse,
  ParsedJD,
  ScoringWeights,
  ScreeningSessionResponse,
  SkillToggleMode,
} from "./types";

const API_BASE = "/api";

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
