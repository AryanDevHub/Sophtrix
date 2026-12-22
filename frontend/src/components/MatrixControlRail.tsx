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
    <aside className="w-full lg:w-[272px] shrink-0 rounded-3xl glass-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setMobileOpen((p) => !p)}
        className="flex w-full items-center justify-between px-4 py-3 text-left lg:hidden border-b border-[var(--border-subtle)]"
      >
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
          <Sliders className="h-3.5 w-3.5 text-violet-500" />
          Matrix Controls
        </span>
        {mobileOpen ? (
          <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" />
        ) : (
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        )}
      </button>

      <div className={`${mobileOpen ? "block" : "hidden"} lg:block p-4 space-y-5`}>
        {/* Search & Quick Filters */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Filters &amp; Sort
            </span>
            {isSimulating && (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-500" />
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter by name or skill..."
              className="w-full rounded-xl glass-subtle pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-violet-500/40"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onFilterChange(opt.id)}
                className={`rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition ${
                  activeFilter === opt.id
                    ? "glass-pill-active border-transparent"
                    : "glass-subtle text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-violet-400/40"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <Filter className="h-3 w-3" />
              Sort by
            </span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as MatrixSort)}
              className="rounded-xl glass-subtle px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] focus:outline-none"
            >
              <option
                value="score"
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                Final Score
              </option>
              <option
                value="experience"
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                Experience Years
              </option>
              <option
                value="coverage"
                className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
              >
                Evidence Coverage
              </option>
            </select>
          </div>
        </div>

        {/* Hiring Mode Presets */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Hiring Mode Presets
            </span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {pct.skills}/{pct.semantic}/{pct.experience}/{pct.reranker}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {HIRING_MODE_PRESETS.filter((p) => RANKING_PRESETS[p.key]).map(
              (preset) => {
                const pw = RANKING_PRESETS[preset.key];
                const isSelected =
                  Math.abs(weights.skills - pw.skills) < 0.01 &&
                  Math.abs(weights.semantic - pw.semantic) < 0.01 &&
                  Math.abs(weights.experience - pw.experience) < 0.01;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onPresetSelect(preset.key)}
                    className={`rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      isSelected
                        ? "glass-pill-active"
                        : "glass-subtle text-[var(--text-primary)] hover:border-violet-400/50"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              }
            )}
          </div>

          <button
            type="button"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl glass-subtle px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sliders className="h-3 w-3 text-violet-500" />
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
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <span className="font-mono font-semibold text-violet-600 dark:text-violet-300">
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
                    className="w-full accent-violet-600"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* JD Requirement Mode Toggles */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            JD Requirements
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {requirements.map((req) => {
              const defaultMode: SkillToggleMode =
                req.weight >= 2 ? "mandatory" : "preferred";
              const currentMode = skillOverrides[req.skill] ?? defaultMode;
              return (
                <div
                  key={req.skill}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {req.skill}
                  </span>
                  <div className="inline-flex rounded-lg glass-subtle p-0.5 text-[10px]">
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
                        className={`rounded-md px-1.5 py-0.5 font-semibold transition ${
                          currentMode === mode
                            ? "bg-violet-600 text-white"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
