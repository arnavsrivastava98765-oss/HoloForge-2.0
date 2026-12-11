import type { PolarSweepResult } from "../types";

interface PolarCurveChartProps {
  sweep: PolarSweepResult;
  activeAoA: number;
  onSelectAoA: (aoaDeg: number) => void;
}

/**
 * Interactive SVG aerodynamic polar curve plotting Lift-to-Drag efficiency (L/D)
 * and Drag Coefficient (Cd) across -5° to +15° Angle of Attack.
 * Clicking any sample station sets the live Wind Tunnel Angle of Attack.
 */
export function PolarCurveChart({
  sweep,
  activeAoA,
  onSelectAoA,
}: PolarCurveChartProps) {
  const { points, optimalAoA, peakLd, stallAoA, minCd } = sweep;
  if (points.length < 2) {
    return null;
  }

  const W = 212;
  const H = 96;
  const padL = 10;
  const padR = 10;
  const padT = 10;
  const padB = 18;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minAoA = points[0].aoaDeg;
  const maxAoA = points[points.length - 1].aoaDeg;
  const aoaSpan = Math.max(1, maxAoA - minAoA);

  const maxLd = Math.max(0.25, ...points.map((p) => p.ld)) * 1.12;
  const maxCd = Math.max(0.3, ...points.map((p) => p.cd)) * 1.12;
  const minCdScale = Math.max(0, minCd * 0.72);
  const cdSpan = Math.max(0.1, maxCd - minCdScale);

  const xOf = (aoa: number) => padL + ((aoa - minAoA) / aoaSpan) * plotW;
  const yLd = (ld: number) => padT + plotH - (ld / maxLd) * plotH;
  const yCd = (cd: number) =>
    padT + plotH - ((cd - minCdScale) / cdSpan) * plotH;

  const ldPath = points
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"}${xOf(p.aoaDeg).toFixed(1)},${yLd(p.ld).toFixed(1)}`,
    )
    .join(" ");

  const ldAreaPath = `${ldPath} L${xOf(maxAoA).toFixed(1)},${(padT + plotH).toFixed(1)} L${xOf(minAoA).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const cdPath = points
    .map(
      (p, idx) =>
        `${idx === 0 ? "M" : "L"}${xOf(p.aoaDeg).toFixed(1)},${yCd(p.cd).toFixed(1)}`,
    )
    .join(" ");

  const optPoint = points.find((p) => p.aoaDeg === optimalAoA) ?? points[0];
  const stallX = xOf(stallAoA);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#07090D] p-2.5 space-y-2">
      <div className="flex items-center justify-between text-[9.5px] font-mono">
        <span className="flex items-center gap-2 text-[#9AA6B8]">
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3EC98A]" />
            L/D
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E59A3C]" />
            Cd
          </span>
        </span>
        <span className="text-[#3EC98A]">
          Peak {peakLd.toFixed(2)} @ {optimalAoA > 0 ? `+${optimalAoA}°` : `${optimalAoA}°`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[96px] overflow-visible"
        role="img"
        aria-label="Angle of Attack Aerodynamic Polar Curve"
      >
        <defs>
          <linearGradient id="polar-ld-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3EC98A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3EC98A" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Subtle datum gridlines */}
        {[0, 0.5, 1].map((frac) => {
          const y = padT + frac * plotH;
          return (
            <line
              key={frac}
              x1={padL}
              y1={y}
              x2={W - padR}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="0.75"
            />
          );
        })}

        {/* Zero AoA vertical reference */}
        <line
          x1={xOf(0)}
          y1={padT}
          x2={xOf(0)}
          y2={padT + plotH}
          stroke="rgba(255,255,255,0.10)"
          strokeDasharray="2 2"
          strokeWidth="0.75"
        />

        {/* Stall onset marker */}
        <line
          x1={stallX}
          y1={padT}
          x2={stallX}
          y2={padT + plotH}
          stroke="rgba(224,82,82,0.55)"
          strokeDasharray="2.5 2"
          strokeWidth="1"
        />

        {/* L/D shaded area + polyline */}
        <path d={ldAreaPath} fill="url(#polar-ld-fill)" />
        <path
          d={ldPath}
          fill="none"
          stroke="#3EC98A"
          strokeWidth="1.65"
          strokeLinejoin="round"
        />

        {/* Cd polyline */}
        <path
          d={cdPath}
          fill="none"
          stroke="#E59A3C"
          strokeWidth="1.35"
          strokeDasharray="3 1.5"
          strokeLinejoin="round"
        />

        {/* Optimal peak highlight ring */}
        <circle
          cx={xOf(optPoint.aoaDeg)}
          cy={yLd(optPoint.ld)}
          r={4.2}
          fill="none"
          stroke="#3EC98A"
          strokeWidth="1"
          opacity="0.7"
        />

        {/* Interactive AoA sample nodes */}
        {points.map((pt) => {
          const cx = xOf(pt.aoaDeg);
          const cy = yLd(pt.ld);
          const isCurrent = Math.abs(pt.aoaDeg - activeAoA) <= 1;
          return (
            <g
              key={pt.aoaDeg}
              className="cursor-pointer"
              onClick={() => onSelectAoA(pt.aoaDeg)}
            >
              <title>{`AoA ${pt.aoaDeg}° · L/D ${pt.ld.toFixed(2)} · Cd ${pt.cd.toFixed(3)} (${pt.flowRegime})`}</title>
              <circle cx={cx} cy={cy} r={6} fill="transparent" />
              <circle
                cx={cx}
                cy={cy}
                r={isCurrent ? 3.2 : 1.9}
                fill={isCurrent ? "#F8FAFC" : "#3EC98A"}
                stroke={isCurrent ? "#E59A3C" : "none"}
                strokeWidth={isCurrent ? 1.2 : 0}
              />
            </g>
          );
        })}

        {/* Axis tick labels */}
        {[-5, 0, 5, 10, 15].map((deg) => (
          <text
            key={deg}
            x={xOf(deg)}
            y={H - 3}
            textAnchor="middle"
            fill="rgba(148,163,184,0.72)"
            fontSize="8"
            fontFamily="ui-monospace, monospace"
          >
            {deg > 0 ? `+${deg}°` : `${deg}°`}
          </text>
        ))}
      </svg>

      <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[9.5px] text-[#8A97AA]">
        <span>Min Cd {minCd.toFixed(3)}</span>
        <button
          type="button"
          onClick={() => onSelectAoA(optimalAoA)}
          className="text-[#E59A3C] hover:text-[#F8FAFC] transition"
        >
          Apply Optimal ({optimalAoA > 0 ? `+${optimalAoA}°` : `${optimalAoA}°`})
        </button>
      </div>
    </div>
  );
}
