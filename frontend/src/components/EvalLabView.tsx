import { useEffect, useState } from "react";
import { FlaskConical, Info, Loader2, Play } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchBenchmark } from "../api";
import type { BenchmarkResponse } from "../types";

export function EvalLabView() {
  const [data, setData] = useState<BenchmarkResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runBench = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBenchmark();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run benchmark");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runBench();
  }, []);

  const chartData =
    data?.strategies.map((s) => ({
      name: s.strategy_name.replace("Baseline A ", "").replace("Baseline B ", ""),
      "Precision@3": Number((s.precision_at_3 * 100).toFixed(1)),
      "NDCG@5": Number((s.ndcg_at_5 * 100).toFixed(1)),
      "Stuffer Rejection": Number(
        ((1 - s.keyword_stuffer_trap_rate) * 100).toFixed(1)
      ),
    })) || [];

  const candidateRows = data
    ? Object.entries(data.per_candidate_ranks).sort(
        (a, b) =>
          (a[1]["Sophtrix Hybrid Matrix"] ?? 99) -
          (b[1]["Sophtrix Hybrid Matrix"] ?? 99)
      )
    : [];

  return (
    <div className="space-y-6">
      {/* Synthetic Benchmark Notice */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-800 dark:text-sky-200">
        <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <span>
          <strong>Synthetic Benchmark Mode (Offline Ground-Truth Dataset):</strong>{" "}
          Metrics below evaluate the 15-resume synthetic benchmark in{" "}
          <code className="font-mono text-sky-700 dark:text-sky-300">datasets/synthetic_resumes/</code>{" "}
          against <code className="font-mono text-sky-700 dark:text-sky-300">ground_truth.json</code>. They are strictly separate from your live uploaded screening sessions.
        </span>
      </div>

      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <FlaskConical className="h-4 w-4 text-violet-500" />
            Algorithm Evaluation Lab (15-Resume Synthetic Benchmark)
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Compares TF-IDF Keyword Cosine, Dense Embedding Only (bge-base-en-v1.5), and Sophtrix Hybrid Matrix against annotated ground-truth relevance.
          </p>
        </div>
        <button
          type="button"
          onClick={runBench}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          Re-Run Benchmark
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-4">
                Retrieval & Anti-Stuffing Metrics (%)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: "var(--chart-tick)" }}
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
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="Precision@3"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="NDCG@5"
                      fill="#38BDF8"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="Stuffer Rejection"
                      fill="#A78BFA"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Strategy Comparison & Scoring Math
              </h3>
              <div className="overflow-hidden rounded-xl border border-[var(--glass-border)]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Strategy</th>
                      <th className="px-3 py-2 font-medium text-right">P@3</th>
                      <th className="px-3 py-2 font-medium text-right">NDCG@5</th>
                      <th className="px-3 py-2 font-medium text-right">
                        Stuffer Trap
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--glass-border)] font-mono text-[var(--text-primary)]">
                    {data.strategies.map((s) => (
                      <tr key={s.strategy_name}>
                        <td className="px-3 py-2 font-sans font-medium text-[var(--text-primary)]">
                          {s.strategy_name}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {s.precision_at_3.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {s.ndcg_at_5.toFixed(4)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {s.keyword_stuffer_trap_rate.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="glass-subtle rounded-xl p-3.5 text-xs text-[var(--text-secondary)] space-y-1.5">
                <div className="font-semibold text-[var(--text-primary)]">
                  Sophtrix Hybrid Matrix Formula (100% Deterministic)
                </div>
                <p className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                  Final = 0.45·Skills(Evidence) + 0.30·Semantic(BGE) + 0.15·Exp + 0.10·CrossEncoder
                </p>
                <p>
                  Skill claims without experience/project proof receive 0.6x credit, transferable stacks receive 0.45–0.70x credit, and overqualified candidates (≥ min years) are never penalized.
                </p>
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="border-b border-[var(--glass-border)] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Synthetic Benchmark Per-Candidate Rank Comparison
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Candidate File</th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Ground Truth Rel
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      TF-IDF Rank
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Dense Rank
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      No-Reranker
                    </th>
                    <th className="px-4 py-2.5 font-medium text-right">
                      Sophtrix Rank
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {candidateRows.map(([fname, ranks]) => (
                    <tr
                      key={fname}
                      className="hover:bg-[var(--glass-subtle-bg)] transition"
                    >
                      <td className="px-4 py-2.5 font-mono text-[var(--text-primary)]">
                        {fname}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--text-secondary)]">
                        {ranks["relevance"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--text-muted)]">
                        #{ranks["Baseline A (TF-IDF)"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--text-muted)]">
                        #{ranks["Baseline B (Dense Only)"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--text-muted)]">
                        #{ranks["Sophtrix (No Reranker)"] ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        #{ranks["Sophtrix Hybrid Matrix"]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
