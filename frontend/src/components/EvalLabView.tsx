import { useEffect, useState } from "react";
import { FlaskConical, Loader2, Play } from "lucide-react";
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
    runBench();
  }, []);

  const chartData =
    data?.strategies.map((s) => ({
      name: s.strategy_name.replace("Baseline A ", "").replace("Baseline B ", ""),
      "Precision@3": Number((s.precision_at_3 * 100).toFixed(1)),
      "NDCG@5": Number((s.ndcg_at_5 * 100).toFixed(1)),
      "Stuffer Rejection": Number(((1 - s.keyword_stuffer_trap_rate) * 100).toFixed(1)),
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FlaskConical className="h-4 w-4 text-indigo-600" />
            Algorithm Evaluation Lab (15-Resume Synthetic Benchmark)
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Compares TF-IDF Keyword Cosine, Dense Embedding Only (bge-base-en-v1.5), and Sophtrix Hybrid Matrix against ground-truth relevance.
          </p>
        </div>
        <button
          onClick={runBench}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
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
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4">
                Retrieval & Anti-Stuffing Metrics (%)
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#475569" }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Precision@3" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="NDCG@5" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Stuffer Rejection" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Strategy Comparison & Scoring Math
              </h3>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Strategy</th>
                      <th className="px-3 py-2 font-medium text-right">P@3</th>
                      <th className="px-3 py-2 font-medium text-right">NDCG@5</th>
                      <th className="px-3 py-2 font-medium text-right">Stuffer Trap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    {data.strategies.map((s) => (
                      <tr key={s.strategy_name}>
                        <td className="px-3 py-2 font-sans font-medium text-slate-900">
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

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 space-y-1.5">
                <div className="font-semibold text-slate-800">
                  Sophtrix Hybrid Matrix Formula (100% Deterministic)
                </div>
                <p className="font-mono text-[11px] text-slate-700">
                  Final = 0.45·Skills(Evidence) + 0.30·Semantic(BGE) + 0.15·Exp + 0.10·CrossEncoder
                </p>
                <p>
                  Skill claims without experience/project proof receive 0.6x credit, transferable stacks receive 0.45–0.70x credit, and overqualified candidates (≥ min years) are never penalized.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Per-Candidate Rank Comparison
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Candidate File</th>
                    <th className="px-4 py-2.5 font-medium text-right">Ground Truth Rel</th>
                    <th className="px-4 py-2.5 font-medium text-right">TF-IDF Rank</th>
                    <th className="px-4 py-2.5 font-medium text-right">Dense Rank</th>
                    <th className="px-4 py-2.5 font-medium text-right">Sophtrix Rank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {candidateRows.map(([fname, ranks]) => (
                    <tr key={fname} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-slate-800">{fname}</td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {ranks["relevance"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                        #{ranks["Baseline A (TF-IDF)"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                        #{ranks["Baseline B (Dense Only)"]}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-indigo-700">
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
