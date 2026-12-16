import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Filter,
  Loader2,
  Search,
  Sliders,
} from "lucide-react";
import type { JDRequirement, ScoringWeights, SkillToggleMode } from "../types";
import { getWeightPercentages, RANKING_PRESETS } from "../utils/rankingPresets";

export type MatrixFilter = "all" | "top_fit" | "low_coverage" | "config_sensitive";
export type MatrixSort = "score" | "experience" | "coverage";

interface MatrixControlRailProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: MatrixFilter;
  onFilterChange: (f: MatrixFilter) => void;
  sortBy: MatrixSort;
  onSortChange: (s: MatrixSort) => void;
  weights: ScoringWeights;
  onWeightChange: (key: keyof ScoringWeights, value: number) => void;
  onPresetSelect: (presetName: string) => void;
  requirements: JDRequirement[];
  skillOverrides: Record<string, SkillToggleMode>;
  onSkillToggle: (skill: string, mode: SkillToggleMode) => void;
  isSimulating: boolean;
}

const FILTER_OPTIONS: { id: MatrixFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "top_fit", label: "Top Fit ≥85%" },
  { id: "low_coverage", label: "Low Evidence Coverage" },
  { id: "config_sensitive", label: "Config-Sensitive" },
];

const HIRING_MODE_PRESETS: { key: string; label: string }[] = [
  { key: "Balanced", label: "Balanced" },
  { key: "Skills-Focused", label: "Must-Have Skills First" },
  { key: "Experience-Focused", label: "Seniority First" },
  { key: "Semantic-Focused", label: "Context & Role Fit" },
];

export function MatrixControlRail({
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  sortBy,
  onSortChange,
  weights,
  onWeightChange,
  onPresetSelect,
  requirements,
  skillOverrides,
  onSkillToggle,
  isSimulating,
}: MatrixControlRailProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const pct = getWeightPercentages(weights);

  return (
    <aside className="w-full lg:w-[300px] shrink-0 rounded-xl border border-[#1E293B] bg-[#111827] overflow-hidden">
      {/* Mobile collapsible header */}
      <button
        type="button"
        onClick={() => setMobileOpen((p) => !p)}
        className="flex w-full items-center justify-between px-4 py-3 text-left lg:hidden border-b border-[#1E293B]"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
          <Sliders className="h-3.5 w-3.5 text-emerald-400" />
          Matrix Controls & Simulator
        </span>
        {mobileOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      <div className={`${mobileOpen ? "block" : "hidden"} lg:block p-4 space-y-5`}>
        {/* Search & Quick Filters */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Search & Quick Filters
            </span>
            {isSimulating && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search candidate or skill..."
              className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onFilterChange(opt.id)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  activeFilter === opt.id
                    ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                    : "border-[#1E293B] bg-[#090D16] text-slate-400 hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Filter className="h-3 w-3" />
              Sort by
            </span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as MatrixSort)}
              className="rounded-md border border-[#1E293B] bg-[#090D16] px-2 py-1 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="score">Final Score</option>
              <option value="experience">Experience Years</option>
              <option value="coverage">Evidence Coverage</option>
            </select>
          </div>
        </div>

        {/* Hiring Mode Presets + Collapsible Advanced Sliders */}
        <div className="space-y-3 border-t border-[#1E293B] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Hiring Mode Presets
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {pct.skills}/{pct.semantic}/{pct.experience}/{pct.reranker}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {HIRING_MODE_PRESETS.filter((p) => RANKING_PRESETS[p.key]).map(
              (preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => onPresetSelect(preset.key)}
                  className="rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-left text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition"
                >
                  {preset.label}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-1.5 text-[11px] font-medium text-slate-400 hover:text-slate-200 transition"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="h-3 w-3 text-emerald-400" />
              Advanced Weight Tuning
            </span>
            {advancedOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {advancedOpen && (
            <div className="space-y-2.5 pt-1">
              {(
                [
                  ["skills", "Skills Evidence"],
                  ["semantic", "Semantic Fit"],
                  ["experience", "Experience"],
                  ["reranker", "Cross-Encoder"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">{label}</span>
                    <span className="font-mono font-medium text-emerald-400">
                      {pct[key]}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={weights[key]}
                    onChange={(e) =>
                      onWeightChange(key, parseFloat(e.target.value))
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* JD Requirement Mode Toggles */}
        <div className="space-y-2.5 border-t border-[#1E293B] pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            JD Requirement Toggles
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {requirements.map((req) => {
              const defaultMode: SkillToggleMode =
                req.weight >= 2 ? "mandatory" : "preferred";
              const currentMode = skillOverrides[req.skill] ?? defaultMode;
              return (
                <div
                  key={req.skill}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium text-slate-200">
                    {req.skill}
                  </span>
                  <div className="inline-flex rounded-md border border-[#1E293B] bg-[#090D16] p-0.5 text-[10px]">
                    {(
                      [
                        ["mandatory", "Mand"],
                        ["preferred", "Pref"],
                        ["ignored", "Off"],
                      ] as const
                    ).map(([mode, shortLabel]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSkillToggle(req.skill, mode)}
                        className={`rounded px-1.5 py-0.5 font-medium transition ${
                          currentMode === mode
                            ? "bg-emerald-500 text-slate-950 font-semibold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
