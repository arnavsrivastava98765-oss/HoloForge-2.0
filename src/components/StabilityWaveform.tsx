import { useId } from "react";
import type { ShakeDriverBreakdown, StabilityGrade } from "../types";

interface StabilityWaveformProps {
  samples: readonly number[];
  grade: StabilityGrade;
  vibrationG: number;
  displacementMm: number;
  autoSteadyActive: boolean;
  drivers: ShakeDriverBreakdown;
  balanceScore: number;
}

const GRADE_STROKE: Record<StabilityGrade, string> = {
  "Rock Solid": "#3EC98A",
  Steady: "#67B7E1",
  "Minor Buffet": "#E59A3C",
  Unstable: "#E05252",
  "Critical Flutter": "#F43F5E",
};

function driverBarColor(percent: number): string {
  if (percent >= 72) return "#E05252";
  if (percent >= 42) return "#E59A3C";
  if (percent >= 18) return "#67B7E1";
  return "#3EC98A";
}

/**
 * Real-time scrolling aerodynamic vibration & flutter seismograph with
 * live Drag, Size, and Balance shake-driver breakdown.
 */
export function StabilityWaveform({
  samples,
  grade,
  vibrationG,
  displacementMm,
  autoSteadyActive,
  drivers,
  balanceScore,
}: StabilityWaveformProps) {
  const gradId = useId();
  const width = 216;
  const height = 40;
  const midY = height / 2;
  const ampY = height * 0.42;

  const stroke = autoSteadyActive ? "#67B7E1" : GRADE_STROKE[grade];
  const count = samples.length;

  let linePath = `M 0 ${midY.toFixed(1)} L ${width} ${midY.toFixed(1)}`;
  let areaPath = `${linePath} L ${width} ${midY.toFixed(1)} L 0 ${midY.toFixed(1)} Z`;
  let lastY = midY;

  if (count >= 2) {
    const pts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const x = (i / (count - 1)) * width;
      const v = Math.max(-1, Math.min(1, samples[i]));
      const y = midY - v * ampY;
      pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
      if (i === count - 1) {
        lastY = y;
      }
    }
    linePath = `M ${pts[0]} L ${pts.slice(1).join(" L ")}`;
    areaPath = `M 0 ${midY.toFixed(1)} L ${pts.join(" L ")} L ${width} ${midY.toFixed(1)} Z`;
  }

  const dragColor = driverBarColor(drivers.dragLoad);
  const sizeColor = drivers.sizeLoad >= 76 ? "#E59A3C" : "#67B7E1";
  const balanceColor =
    drivers.leanDirection === "Balanced"
      ? "#3EC98A"
      : drivers.imbalanceLoad >= 42
        ? "#E05252"
        : "#E59A3C";
  const balanceLabel =
    drivers.leanDirection === "Port"
      ? "‹ Port"
      : drivers.leanDirection === "Stbd"
        ? "Stbd ›"
        : `${Math.round(balanceScore)}%`;

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border border-white/[0.08] bg-[#070A0F]/95 px-2 py-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-9 w-full overflow-visible"
          role="img"
          aria-label="Live Aerodynamic Shake Waveform"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
              <stop offset="50%" stopColor={stroke} stopOpacity="0.06" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.24" />
            </linearGradient>
          </defs>

          {/* Calibrated flutter threshold & center reference hairlines */}
          <line
            x1="0"
            y1={(midY - ampY * 0.65).toFixed(1)}
            x2={width}
            y2={(midY - ampY * 0.65).toFixed(1)}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="2 3"
          />
          <line
            x1="0"
            y1={midY.toFixed(1)}
            x2={width}
            y2={midY.toFixed(1)}
            stroke="rgba(255,255,255,0.12)"
          />
          <line
            x1="0"
            y1={(midY + ampY * 0.65).toFixed(1)}
            x2={width}
            y2={(midY + ampY * 0.65).toFixed(1)}
            stroke="rgba(255,255,255,0.06)"
            strokeDasharray="2 3"
          />

          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={width} cy={lastY} r="2.2" fill={stroke} />
        </svg>
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] tabular-nums">
        <span className="text-[#8A94A6]">
          {autoSteadyActive ? (
            <span className="text-[#67B7E1]">Auto-Steady Locked</span>
          ) : (
            <>
              Shift{" "}
              <span className="font-medium text-[#E2E8F0]">
                {displacementMm.toFixed(1)} mm
              </span>
            </>
          )}
        </span>
        <span className="text-[#8A94A6]">
          Load{" "}
          <span
            className="font-medium"
            style={{ color: vibrationG >= 1.2 ? "#E05252" : "#DCE6F2" }}
          >
            {vibrationG.toFixed(2)} g
          </span>
        </span>
      </div>

      {/* Zero-Pill 3-Column Shake Drivers Strip: Drag / Size / Balance */}
      <div
        className="grid grid-cols-3 border-t border-white/[0.07] pt-2 tabular-nums"
        aria-label="Live Shake Drivers"
      >
        <div className="border-r border-white/[0.07] pr-2">
          <div className="font-sans text-[9px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
            Drag
          </div>
          <div
            className="mt-0.5 font-mono text-[11px] font-semibold leading-tight"
            style={{ color: dragColor }}
          >
            {drivers.dragLoad}%
          </div>
          <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.max(4, drivers.dragLoad)}%`,
                backgroundColor: dragColor,
              }}
            />
          </div>
        </div>

        <div className="border-r border-white/[0.07] px-2">
          <div className="font-sans text-[9px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
            Size
          </div>
          <div
            className="mt-0.5 font-mono text-[11px] font-semibold leading-tight"
            style={{ color: sizeColor }}
          >
            {drivers.sizeMultiplier.toFixed(1)}×
          </div>
          <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.max(8, drivers.sizeLoad)}%`,
                backgroundColor: sizeColor,
              }}
            />
          </div>
        </div>

        <div
          className="pl-2"
          title={`Lateral balance: ${Math.round(balanceScore)}% (${drivers.leanDirection})`}
        >
          <div className="font-sans text-[9px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
            Balance
          </div>
          <div
            className="mt-0.5 truncate font-mono text-[11px] font-semibold leading-tight"
            style={{ color: balanceColor }}
          >
            {balanceLabel}
          </div>
          <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.max(8, Math.round(balanceScore))}%`,
                backgroundColor: balanceColor,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
