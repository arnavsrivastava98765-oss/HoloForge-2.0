import { useId } from "react";
import type { StabilityGrade } from "../types";

interface StabilityWaveformProps {
  samples: readonly number[];
  grade: StabilityGrade;
  vibrationG: number;
  displacementMm: number;
  autoSteadyActive: boolean;
}

const GRADE_STROKE: Record<StabilityGrade, string> = {
  "Rock Solid": "#3EC98A",
  Steady: "#67B7E1",
  "Minor Buffet": "#E59A3C",
  Unstable: "#E05252",
  "Critical Flutter": "#F43F5E",
};

/**
 * Real-time scrolling aerodynamic vibration & flutter seismograph.
 * Zero-pill, hairline-framed aerospace oscilloscope synced to live 6-DOF shake.
 */
export function StabilityWaveform({
  samples,
  grade,
  vibrationG,
  displacementMm,
  autoSteadyActive,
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

  return (
    <div className="space-y-1.5">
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
            style={{ color: vibrationG >= 1.25 ? "#E05252" : "#DCE6F2" }}
          >
            {vibrationG.toFixed(2)} g
          </span>
        </span>
      </div>
    </div>
  );
}
