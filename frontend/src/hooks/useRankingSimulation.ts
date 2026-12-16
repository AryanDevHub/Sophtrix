import { useCallback, useEffect, useRef, useState } from "react";
import { simulateSession } from "../api";
import type {
  ScoringWeights,
  ScreeningSessionResponse,
  SkillToggleMode,
} from "../types";

interface UseRankingSimulationArgs {
  session: ScreeningSessionResponse | null;
  onSessionUpdated: (updated: ScreeningSessionResponse) => void;
  onError: (message: string) => void;
}

export function useRankingSimulation({
  session,
  onSessionUpdated,
  onError,
}: UseRankingSimulationArgs) {
  const [isSimulating, setIsSimulating] = useState(false);
  const [rankDeltas, setRankDeltas] = useState<Record<string, number>>({});

  const requestSeqRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const prevRanksRef = useRef<Record<string, number>>({});

  // Sync previous ranks when a fresh session loads
  const resetRankTracking = useCallback((newSession: ScreeningSessionResponse) => {
    const initial: Record<string, number> = {};
    newSession.candidates.forEach((c) => {
      initial[c.candidate_id] = c.rank;
    });
    prevRanksRef.current = initial;
    setRankDeltas({});
  }, []);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const executeSimulation = useCallback(
    async (
      targetSession: ScreeningSessionResponse,
      nextWeights: ScoringWeights,
      nextOverrides: Record<string, SkillToggleMode>,
      candidateOverrides?: Record<string, { total_experience_years?: number }>
    ) => {
      const seq = ++requestSeqRef.current;
      setIsSimulating(true);
      try {
        const updated = await simulateSession(targetSession.session_id, {
          weights: nextWeights,
          skill_overrides: nextOverrides,
          candidate_overrides: candidateOverrides,
        });

        // Ignore stale out-of-order responses
        if (seq !== requestSeqRef.current) return;

        const nextDeltas: Record<string, number> = {};
        const nextPrevRanks: Record<string, number> = {};
        for (const c of updated.candidates) {
          const oldRank = prevRanksRef.current[c.candidate_id];
          if (oldRank !== undefined) {
            nextDeltas[c.candidate_id] = oldRank - c.rank;
          }
          nextPrevRanks[c.candidate_id] = c.rank;
        }
        prevRanksRef.current = nextPrevRanks;
        setRankDeltas(nextDeltas);
        onSessionUpdated(updated);
      } catch (err) {
        if (seq === requestSeqRef.current) {
          onError(err instanceof Error ? err.message : "Simulation failed");
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setIsSimulating(false);
        }
      }
    },
    [onError, onSessionUpdated]
  );

  const scheduleSimulation = useCallback(
    (
      nextWeights: ScoringWeights,
      nextOverrides: Record<string, SkillToggleMode>,
      immediate = false,
      candidateOverrides?: Record<string, { total_experience_years?: number }>
    ) => {
      if (!session) return;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (immediate) {
        void executeSimulation(
          session,
          nextWeights,
          nextOverrides,
          candidateOverrides
        );
        return;
      }

      debounceTimerRef.current = window.setTimeout(() => {
        void executeSimulation(
          session,
          nextWeights,
          nextOverrides,
          candidateOverrides
        );
      }, 300);
    },
    [executeSimulation, session]
  );

  return {
    isSimulating,
    rankDeltas,
    scheduleSimulation,
    resetRankTracking,
  };
}
