import type { ScoringWeights } from "../types";

export const RANKING_PRESETS: Record<string, ScoringWeights> = {
  Balanced: { skills: 0.45, semantic: 0.3, experience: 0.15, reranker: 0.1 },
  "Skills-Focused": { skills: 0.65, semantic: 0.2, experience: 0.1, reranker: 0.05 },
  "Experience-Focused": { skills: 0.3, semantic: 0.2, experience: 0.45, reranker: 0.05 },
  "Semantic-Focused": { skills: 0.25, semantic: 0.55, experience: 0.1, reranker: 0.1 },
};

export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const total =
    weights.skills + weights.semantic + weights.experience + weights.reranker;
  if (total <= 0) {
    return { ...RANKING_PRESETS.Balanced };
  }
  return {
    skills: weights.skills / total,
    semantic: weights.semantic / total,
    experience: weights.experience / total,
    reranker: weights.reranker / total,
  };
}

/**
 * Convert normalized weights into integer percentages that sum to exactly 100
 * using the largest-remainder method.
 */
export function getWeightPercentages(
  weights: ScoringWeights
): Record<keyof ScoringWeights, number> {
  const norm = normalizeWeights(weights);
  const keys: (keyof ScoringWeights)[] = [
    "skills",
    "semantic",
    "experience",
    "reranker",
  ];
  const exact = keys.map((k) => norm[k] * 100);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((a, b) => a + b, 0);

  const remainders = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floored[remainders[i].idx] += 1;
  }

  return {
    skills: floored[0],
    semantic: floored[1],
    experience: floored[2],
    reranker: floored[3],
  };
}
