interface ScoreRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
}

function getRingColor(score: number): string {
  if (score >= 80) return "#10B981"; // Emerald
  if (score >= 60) return "#06B6D4"; // Cyan
  if (score >= 40) return "#F59E0B"; // Amber
  return "#F43F5E"; // Rose
}

export function ScoreRing({
  score,
  size = 58,
  strokeWidth = 4.5,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const strokeColor = getRingColor(clamped);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#1E293B"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300"
        />
      </svg>
      <span className="absolute font-mono text-xs font-semibold text-slate-100">
        {clamped.toFixed(0)}%
      </span>
    </div>
  );
}
