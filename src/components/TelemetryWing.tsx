import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Activity, AlertTriangle } from "lucide-react";
import { PRESET_BY_ID } from "../constants";
import type {
  AeroChallengeEvaluation,
  AeroDynamicsSnapshot,
  AeroMetricsSnapshot,
  BaselineMetrics,
  BrushHit,
  CustomModelMeta,
  FlowRegime,
  PresetId,
  StabilityGrade,
  VisualMode,
} from "../types";
import { formatCompact, formatDuration } from "../utils/math";
import { DragSparkline } from "./DragSparkline";
import { StabilityWaveform } from "./StabilityWaveform";
import {
  KineticDecode,
  RollingMetric,
  SpotlightPanel,
  STUDIO_EASE,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface TelemetryWingProps {
  preset: PresetId;
  customModel: CustomModelMeta | null;
  ghostCompare: boolean;
  baselineMetrics: BaselineMetrics | null;
  challengeEval: AeroChallengeEvaluation | null;
  metrics: AeroMetricsSnapshot;
  dynamics: AeroDynamicsSnapshot;
  sparkline: readonly number[];
  brushHit: BrushHit | null;
  visualMode: VisualMode;
  windEnabled: boolean;
  zenMode: boolean;
}

const REGIME_COLOR: Record<FlowRegime, string> = {
  Laminar: "text-[#3EC98A]",
  Transitional: "text-[#67B7E1]",
  Turbulent: "text-[#E59A3C]",
  Separated: "text-[#E05252]",
};

const STABILITY_COLOR: Record<StabilityGrade, string> = {
  "Rock Solid": "text-[#3EC98A]",
  Steady: "text-[#67B7E1]",
  "Minor Buffet": "text-[#E59A3C]",
  Unstable: "text-[#E05252]",
  "Critical Flutter": "text-[#F43F5E]",
};

export function TelemetryWing({
  preset,
  customModel,
  ghostCompare,
  baselineMetrics,
  challengeEval,
  metrics,
  dynamics,
  sparkline,
  brushHit,
  visualMode,
  windEnabled,
  zenMode,
}: TelemetryWingProps) {
  const prefersReduced = useReducedMotion();
  const presetMeta = PRESET_BY_ID[preset];
  const specimenCode = customModel
    ? `CAD-${customModel.format.toUpperCase()}`
    : presetMeta.code;
  const deltaCd = baselineMetrics
    ? metrics.dragCoefficient - baselineMetrics.dragCoefficient
    : 0;
  const deltaLd = baselineMetrics
    ? metrics.liftToDragRatio - baselineMetrics.liftToDragRatio
    : 0;
  const turbulenceScale = Math.min(1, Math.max(0.04, metrics.turbulenceIndex / 100));

  return (
    <motion.aside
      initial={prefersReduced ? false : { x: 28, opacity: 0, scale: 0.985 }}
      animate={
        zenMode
          ? { x: 292, opacity: 0, scale: 0.985, pointerEvents: "none" as const }
          : { x: 0, opacity: 1, scale: 1, pointerEvents: "auto" as const }
      }
      transition={
        zenMode
          ? ZEN_SPRING
          : { duration: 0.52, delay: 0.14, ease: STUDIO_EASE }
      }
      className="fixed right-3 top-[68px] z-20 w-[248px] 2xl:w-[268px]"
      aria-label="Aerodynamic and Print Telemetry"
      aria-hidden={zenMode}
    >
      <SpotlightPanel className="max-h-[calc(100vh-294px)] overflow-y-auto stark-scroll rounded-2xl p-3.5 space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
            <Activity className="h-3.5 w-3.5 text-[#E59A3C]" />
            <span>Aero Telemetry</span>
          </h2>
          <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#8FA7C7] uppercase">
            <KineticDecode text={specimenCode} />
          </span>
        </div>

        {/* Hero KPI: Drag Coefficient & L/D Efficiency + Oscilloscope */}
        <div className="space-y-3 border-t border-white/[0.07] pt-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <div className="font-sans text-[10px] font-medium uppercase tracking-[0.1em] text-[#7A8599]">
                Drag Coeff
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <RollingMetric
                  value={metrics.dragCoefficient}
                  decimals={3}
                  className="font-mono text-[30px] leading-none font-semibold tracking-tight text-[#F1F5F9]"
                />
                <span className="font-mono text-[10px] font-medium text-[#7A8599]">
                  Cd
                </span>
              </div>
            </div>

            <div className="text-right">
              <div className="font-sans text-[10px] font-medium uppercase tracking-[0.1em] text-[#7A8599]">
                L/D Ratio
              </div>
              <div className="mt-1 flex items-baseline justify-end gap-0.5">
                <RollingMetric
                  value={metrics.liftToDragRatio}
                  decimals={2}
                  className="font-mono text-[20px] leading-none font-semibold text-[#3EC98A]"
                />
              </div>
            </div>
          </div>

          <DragSparkline values={sparkline} />

          {ghostCompare && baselineMetrics && (
            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[#8A97AA]">
              <span>Baseline Δ</span>
              <span className={deltaCd <= 0 ? "text-[#3EC98A]" : "text-[#E05252]"}>
                {deltaCd >= 0 ? "+" : ""}
                {deltaCd.toFixed(3)} Cd
              </span>
              <span className={deltaLd >= 0 ? "text-[#3EC98A]" : "text-[#E59A3C]"}>
                {deltaLd >= 0 ? "+" : ""}
                {deltaLd.toFixed(2)} L/D
              </span>
            </div>
          )}

          {challengeEval && (
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-2 font-mono text-[10px]">
              <span className="text-[#8A97AA] uppercase tracking-[0.08em]">
                Challenge Grade
              </span>
              <span className="font-bold text-[#E59A3C]">
                {challengeEval.grade} · {Math.round(challengeEval.overallProgress * 100)}%
              </span>
            </div>
          )}
        </div>

        {/* Live Structural Stability, Shake Waveform & Turbulence — Revealed When Wind Tunnel Is Active */}
        <AnimatePresence initial={false}>
          {windEnabled && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.24, ease: STUDIO_EASE }}
              className="overflow-hidden"
            >
              <div className="space-y-2.5 border-t border-white/[0.07] pt-3">
                {/* Structural Stability Score & Grade */}
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="font-sans text-[10px] font-medium uppercase tracking-[0.09em] text-[#7A8599]">
                      Stability
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-1 font-mono text-[20px] leading-none font-semibold text-[#F1F5F9] tabular-nums">
                      <RollingMetric value={metrics.stabilityScore} decimals={0} />
                      <span className="text-[10px] font-normal text-[#7A8599]">%</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-sans text-[10px] font-medium uppercase tracking-[0.09em] text-[#7A8599]">
                      Aero Status
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-[11.5px] font-semibold tracking-tight whitespace-nowrap ${STABILITY_COLOR[metrics.stabilityGrade]}`}
                    >
                      {metrics.stabilityGrade}
                    </div>
                  </div>
                </div>

                {/* Live Scrolling Vibration & Flutter Waveform + Shake Drivers */}
                <StabilityWaveform
                  samples={dynamics.shakeHistory}
                  grade={metrics.stabilityGrade}
                  vibrationG={dynamics.vibrationG}
                  displacementMm={dynamics.dragDisplacementMm}
                  autoSteadyActive={dynamics.autoSteadyActive}
                  drivers={dynamics.drivers}
                  balanceScore={metrics.balanceScore}
                />

                {/* Conditional Structural Flutter / Imbalance Alert */}
                <AnimatePresence initial={false}>
                  {dynamics.flutterWarning && (
                    <motion.div
                      initial={{ opacity: 0, y: -2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -2 }}
                      transition={{ duration: 0.18, ease: STUDIO_EASE }}
                      role="status"
                      className="flex items-center gap-2 rounded-lg border border-[#E05252]/40 bg-[#E05252]/10 px-2.5 py-1.5 text-[#FCA5A5]"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#E05252]" />
                      <div className="min-w-0 font-sans text-[10px] leading-tight">
                        <span className="font-semibold text-[#FECACA]">
                          {metrics.stabilityGrade === "Critical Flutter"
                            ? "Critical Flutter"
                            : dynamics.drivers.imbalanceLoad >= 28 &&
                                dynamics.drivers.leanDirection !== "Balanced"
                              ? `Unbalanced (${dynamics.drivers.leanDirection})`
                              : "High Drag Buffet"}
                        </span>
                        <span className="mx-1 text-[#E05252]/70">·</span>
                        <span className="text-[#FCA5A5]/90">
                          {dynamics.drivers.imbalanceLoad >= 28 &&
                          dynamics.drivers.leanDirection !== "Balanced"
                            ? "Mirror or smooth uneven drag"
                            : "Streamline nose or lower speed"}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Turbulence & Drag Force Summary */}
                <div className="space-y-2 border-t border-white/[0.07] pt-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
                        Turbulence
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[#F1F5F9] tabular-nums">
                        <RollingMetric value={metrics.turbulenceIndex} decimals={0} />%
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[11px] font-semibold tracking-tight ${REGIME_COLOR[metrics.flowRegime]}`}
                    >
                      {metrics.flowRegime}
                    </span>
                  </div>

                  {/* Calibrated Turbulence Gauge */}
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <motion.div
                      className="h-full w-full origin-left rounded-full"
                      animate={{ scaleX: turbulenceScale }}
                      transition={{ duration: 0.3, ease: STUDIO_EASE }}
                      style={{
                        background:
                          "linear-gradient(90deg, #67B7E1 0%, #3EC98A 32%, #E59A3C 68%, #E05252 100%)",
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 border-t border-white/[0.07] pt-2">
                    <div className="border-r border-white/[0.07] pr-2.5">
                      <div className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
                        Drag Force
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1 font-mono text-[12.5px] font-semibold text-[#F1F5F9] tabular-nums">
                        <RollingMetric value={metrics.dragForceNewtons} decimals={2} />
                        <span className="text-[10px] font-normal text-[#7A8599]">N</span>
                      </div>
                    </div>
                    <div className="pl-3">
                      <div className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
                        Wake Shear
                      </div>
                      <div className="mt-0.5 flex items-baseline gap-1 font-mono text-[12.5px] font-semibold text-[#DCE6F2] tabular-nums">
                        <RollingMetric value={metrics.wakeIntensity * 100} decimals={0} />
                        <span className="text-[10px] font-normal text-[#7A8599]">%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Surface & Fabrication Metrics — Crisp 1px Hairline Architectural Grid */}
        <div className="border-t border-white/[0.07] pt-3">
          <div className="grid grid-cols-2 border-y border-white/[0.07]">
            <MetricCell
              label="Area"
              value={formatCompact(metrics.frontalAreaCm2, 1)}
              unit="cm²"
              className="border-b border-r border-white/[0.07] pr-2.5 pb-2.5 pt-2"
            />
            <MetricCell
              label="Volume"
              value={formatCompact(metrics.volumeCm3, 1)}
              unit="cm³"
              className="border-b border-white/[0.07] pl-3 pb-2.5 pt-2"
            />
            <MetricCell
              label="PLA Mass"
              value={formatCompact(metrics.massGrams, 1)}
              unit="g"
              className="border-r border-white/[0.07] pr-2.5 pt-2.5 pb-2"
            />
            <MetricCell
              label="Print Time"
              value={formatDuration(metrics.printTimeMinutes)}
              className="pl-3 pt-2.5 pb-2"
            />
          </div>
        </div>

        {/* CAD Geometry Specs */}
        <div className="space-y-1.5 text-[11px] tabular-nums">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[#7A8599]">Dimensions</span>
            <span className="font-mono text-[11px] font-medium text-[#E2E8F0]">
              {Math.round(metrics.boundsMm.width)}×
              {Math.round(metrics.boundsMm.height)}×
              {Math.round(metrics.boundsMm.depth)}{" "}
              <span className="text-[#7A8599]">mm</span>
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[#7A8599]">Triangles</span>
            <span className="font-mono text-[11px] font-medium text-[#DCE6F2]">
              {metrics.triangleCount.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[#7A8599]">Surface Probe</span>
            <span className="font-mono text-[11px] text-[#AEB8C7]">
              {brushHit
                ? `${brushHit.point.x.toFixed(2)}, ${brushHit.point.y.toFixed(2)}`
                : "Hover Mesh"}
            </span>
          </div>
        </div>

        {/* Synced Aerospace Thermal / Flow Spectrum */}
        <AnimatePresence initial={false}>
          {(visualMode === "heatmap" || windEnabled) && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -4 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -4 }}
              transition={{ duration: 0.24, ease: STUDIO_EASE }}
              className="overflow-hidden"
            >
              <div className="space-y-1.5 border-t border-white/[0.07] pt-3">
                {windEnabled ? (
                  <>
                    <div className="flex justify-between font-sans text-[9.5px] font-medium text-[#8A94A6]">
                      <span>Laminar</span>
                      <span>Suction</span>
                      <span>Compress</span>
                      <span>Vortex</span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full border border-white/[0.08]"
                      style={{
                        background:
                          "linear-gradient(90deg, #5EB8E5 0%, #3EC98A 34%, #E59A3C 68%, #E05252 100%)",
                      }}
                    />
                  </>
                ) : (
                  <>
                    <div className="flex justify-between font-sans text-[10px] font-medium text-[#8A94A6]">
                      <span>Wake</span>
                      <span>Laminar</span>
                      <span>Stagnation</span>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full border border-white/[0.08]"
                      style={{
                        background:
                          "linear-gradient(90deg, #0E1420 0%, #2B4D78 28%, #6396B5 54%, #E59A3C 78%, #E05252 100%)",
                      }}
                    />
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </SpotlightPanel>
    </motion.aside>
  );
}

function MetricCell({
  label,
  value,
  unit,
  className = "",
}: {
  label: string;
  value: string;
  unit?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="truncate font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[#7A8599]">
        {label}
      </div>
      <div className="mt-0.5 flex items-baseline gap-1 font-mono text-[13px] font-semibold text-[#F1F5F9] tabular-nums">
        <span className="truncate">{value}</span>
        {unit && (
          <span className="shrink-0 text-[10px] font-normal text-[#7A8599]">
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}
