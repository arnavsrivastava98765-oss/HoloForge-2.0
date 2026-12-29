import type { ChordPressureSample } from "../engine/LbmSolver";

interface PressureCurveChartProps {
  samples: readonly ChordPressureSample[];
}

/**
 * Aerospace Cp chordwise pressure distribution SVG curve (inverted -Cp convention:
 * suction peak rises upward above lower-surface positive pressure).
 */
export function PressureCurveChart({ samples }: PressureCurveChartProps) {
  if (samples.length < 2) return null;
  const W = 248;
  const H = 88;
  const padX = 18;
  const padY = 12;

  // Aerospace Cp convention: -Cp plotted upward
  const minCp = -2.4;
  const maxCp = 1.0;
  const xAt = (xc: number): number => padX + xc * (W - padX * 2);
  const yAt = (cp: number): number =>
    padY + ((cp - minCp) / (maxCp - minCp)) * (H - padY * 2);

  const upperPath = samples
    .map((s, i) => `${i === 0 ? "M" : "L"}${xAt(s.xc).toFixed(1)},${yAt(s.cpUpper).toFixed(1)}`)
    .join(" ");
  const lowerPath = samples
    .map((s, i) => `${i === 0 ? "M" : "L"}${xAt(s.xc).toFixed(1)},${yAt(s.cpLower).toFixed(1)}`)
    .join(" ");
  const zeroY = yAt(0);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#07090D] p-2.5">
      <div className="mb-1 flex items-center justify-between font-mono text-[9.5px] tabular-nums">
        <span className="uppercase tracking-[0.1em] text-[#9AA6B8]">
          Chordwise Cp
        </span>
        <div className="flex items-center gap-2 text-[9px]">
          <span className="text-[#E59A3C]">— Upper</span>
          <span className="text-[#67B7E1]">— Lower</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[88px] w-full overflow-visible"
        role="img"
        aria-label="Chordwise Cp pressure distribution curve"
      >
        <line
          x1={padX}
          y1={zeroY}
          x2={W - padX}
          y2={zeroY}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 3"
        />
        <path
          d={lowerPath}
          fill="none"
          stroke="#67B7E1"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d={upperPath}
          fill="none"
          stroke="#E59A3C"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <text x={padX} y={H - 1} fontSize="8" fill="#64748B" fontFamily="monospace">
          LE 0%
        </text>
        <text x={W - padX} y={H - 1} fontSize="8" fill="#64748B" fontFamily="monospace" textAnchor="end">
          TE 100%
        </text>
      </svg>
    </div>
  );
}
