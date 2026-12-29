import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, ArrowUpRight, X } from "lucide-react";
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
  DRAWER_SPRING,
  RollingMetric,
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
  aoaDeg: number;
  expanded: boolean;
  hiddenByDrawer?: boolean;
  zenMode: boolean;
  diagnostics?: { drawCalls: number; dpr: number; reynolds: number; mach: number };
  onToggleExpanded: () => void;
}

const REGIME_TONE: Record<FlowRegime, string> = {
  Laminar: "var(--signal-ok)",
  Transitional: "var(--ink-primary)",
  Turbulent: "var(--signal-warn)",
  Separated: "var(--signal-bad)",
};

const STABILITY_TONE: Record<StabilityGrade, string> = {
  "Rock Solid": "var(--signal-ok)",
  Steady: "var(--ink-primary)",
  "Minor Buffet": "var(--signal-warn)",
  Unstable: "var(--signal-bad)",
  "Critical Flutter": "var(--signal-bad)",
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
  aoaDeg,
  expanded,
  hiddenByDrawer = false,
  zenMode,
  diagnostics,
  onToggleExpanded,
}: TelemetryWingProps) {
  const prefersReduced = useReducedMotion();
  const presetMeta = PRESET_BY_ID[preset];
  const specimenLabel = customModel ? customModel.name : presetMeta.name;
  const deltaCd = baselineMetrics
    ? metrics.dragCoefficient - baselineMetrics.dragCoefficient
    : 0;
  const deltaLd = baselineMetrics
    ? metrics.liftToDragRatio - baselineMetrics.liftToDragRatio
    : 0;

  return (
    <>
      {/* Open-air lower-left hero readout (zero card, zero box clutter) */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 10, filter: "blur(4px)" }}
        animate={
          zenMode || hiddenByDrawer
            ? { opacity: 0, y: 10, filter: "blur(0px)", pointerEvents: "none" as const }
            : { opacity: 1, y: 0, filter: "blur(0px)", pointerEvents: "auto" as const }
        }
        transition={
          zenMode
            ? ZEN_SPRING
            : { duration: 0.22, ease: STUDIO_EASE }
        }
        className="pointer-events-none fixed left-5 bottom-20 z-20 md:left-7 md:bottom-7"
        aria-hidden={zenMode || hiddenByDrawer}
      >
        <div className="flex items-baseline gap-2 leading-none">
          <RollingMetric
            value={metrics.liftToDragRatio}
            decimals={2}
            className="font-mono text-[32px] md:text-[38px] font-medium tracking-[-0.03em] text-[var(--ink-primary)]"
          />
          <span className="font-sans text-[12px] font-medium text-[var(--ink-muted)]">
            L/D
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-3 font-mono text-[11.5px] text-[var(--ink-secondary)] tabular-nums">
          <span>{metrics.dragCoefficient.toFixed(3)} Cd</span>
          <span className="opacity-35" aria-hidden="true">·</span>
          <span>{aoaDeg >= 0 ? `${aoaDeg}°` : `${aoaDeg}°`} AoA</span>
          {windEnabled && dynamics.flutterWarning && (
            <AlertTriangle
              className="h-3.5 w-3.5"
              style={{ color: "var(--signal-bad)" }}
              aria-label="Flutter warning"
            />
          )}
        </div>

        <button
          type="button"
          onClick={onToggleExpanded}
          className="pointer-events-auto mt-2 inline-flex items-center gap-1 font-sans text-[11.5px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded-sm"
        >
          <span>{expanded ? "Hide telemetry" : "Telemetry"}</span>
          <ArrowUpRight className="h-3 w-3" />
        </button>
      </motion.div>

      {/* On-demand right slide-over Telemetry Drawer */}
      <AnimatePresence>
        {expanded && !zenMode && (
          <motion.aside
            role="dialog"
            aria-label="Aerodynamic and Print Telemetry"
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, x: 24, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, x: 14, filter: "blur(2px)" }}
            transition={DRAWER_SPRING}
            className="atelier-drawer-shell fixed right-4 top-[68px] bottom-[84px] z-30 w-[min(292px,calc(100vw-32px))] overflow-y-auto stark-scroll rounded-3xl p-4 atelier-surface space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-sans text-[14px] font-semibold tracking-tight text-[var(--ink-primary)]">
                  Telemetry
                </h2>
                <p className="truncate font-sans text-[11.5px] text-[var(--ink-muted)]">
                  {specimenLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleExpanded}
                aria-label="Close telemetry drawer"
                className="atelier-icon-btn h-7 w-7 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* KPI Pair */}
            <div className="grid grid-cols-2 gap-3 border-t border-[var(--divider)] pt-3">
              <div>
                <div className="font-sans text-[11px] text-[var(--ink-muted)]">
                  Drag coeff
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <RollingMetric
                    value={metrics.dragCoefficient}
                    decimals={3}
                    className="font-mono text-[22px] font-medium text-[var(--ink-primary)]"
                  />
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    Cd
                  </span>
                </div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-[var(--ink-muted)]">
                  Lift coeff
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <RollingMetric
                    value={metrics.liftCoefficient ?? 0}
                    decimals={3}
                    className="font-mono text-[22px] font-medium text-[var(--ink-primary)]"
                  />
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    Cl
                  </span>
                </div>
              </div>
            </div>

            <DragSparkline values={sparkline} />

            {ghostCompare && baselineMetrics && (
              <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--ink-secondary)]">
                <span className="font-sans">Baseline Δ</span>
                <span
                  style={{
                    color: deltaCd <= 0 ? "var(--signal-ok)" : "var(--signal-bad)",
                  }}
                >
                  {deltaCd >= 0 ? "+" : ""}
                  {deltaCd.toFixed(3)} Cd
                </span>
                <span
                  style={{
                    color: deltaLd >= 0 ? "var(--signal-ok)" : "var(--signal-warn)",
                  }}
                >
                  {deltaLd >= 0 ? "+" : ""}
                  {deltaLd.toFixed(2)} L/D
                </span>
              </div>
            )}

            {/* Flow & Stability */}
            <div className="space-y-1.5 border-t border-[var(--divider)] pt-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-muted)]">Flow regime</span>
                <span
                  className="font-medium"
                  style={{ color: REGIME_TONE[metrics.flowRegime] }}
                >
                  {metrics.flowRegime}
                </span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-muted)]">Stability</span>
                <span
                  className="font-medium font-mono tabular-nums"
                  style={{ color: STABILITY_TONE[metrics.stabilityGrade] }}
                >
                  {Math.round(metrics.stabilityScore)}/100 · {metrics.stabilityGrade}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--ink-muted)]">Turbulence</span>
                  <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                    {Math.round(metrics.turbulenceIndex)}%
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(0, Math.round(metrics.turbulenceIndex)))}%`,
                      background:
                        metrics.turbulenceIndex > 65
                          ? "var(--signal-bad)"
                          : metrics.turbulenceIndex > 35
                            ? "var(--signal-warn)"
                            : "var(--signal-ok)",
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-muted)]">Drag force</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {metrics.dragForceNewtons.toFixed(2)} N
                </span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[var(--ink-muted)]">Balance</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {metrics.balanceScore.toFixed(0)}% · {dynamics.drivers.leanDirection}
                </span>
              </div>
              <StabilityWaveform
                samples={dynamics.shakeHistory}
                grade={metrics.stabilityGrade}
                vibrationG={dynamics.vibrationG}
                displacementMm={dynamics.dragDisplacementMm}
                autoSteadyActive={dynamics.autoSteadyActive}
                drivers={dynamics.drivers}
                balanceScore={metrics.balanceScore}
              />
            </div>

            {challengeEval && (
              <div className="space-y-1.5 border-t border-[var(--divider)] pt-4 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ink-muted)]">Challenge</span>
                  <span className="font-mono font-medium text-[var(--ink-primary)]">
                    {challengeEval.grade} · {Math.round(challengeEval.overallProgress * 100)}%
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ink-secondary)]">
                  Target ≤ {challengeEval.target.targetCd.toFixed(3)} Cd, ≥{" "}
                  {challengeEval.target.targetLd.toFixed(1)} L/D
                </p>
              </div>
            )}

            {/* Physical & Print Spec */}
            <div className="space-y-1.5 border-t border-[var(--divider)] pt-3 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Frontal area</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {metrics.frontalAreaCm2.toFixed(1)} cm²
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Volume</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {metrics.volumeCm3.toFixed(1)} cm³
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Mass (PLA)</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {metrics.massGrams.toFixed(1)} g
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Print estimate</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {formatDuration(metrics.printTimeMinutes)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Envelope</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {Math.round(metrics.boundsMm.width)}×
                  {Math.round(metrics.boundsMm.height)}×
                  {Math.round(metrics.boundsMm.depth)} mm
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--ink-muted)]">Mesh</span>
                <span className="font-mono text-[var(--ink-primary)] tabular-nums">
                  {formatCompact(metrics.triangleCount)} tris · {visualMode}
                </span>
              </div>
              {diagnostics && (
                <div className="flex items-center justify-between border-t border-[var(--divider)] pt-2 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                  <span>Re {(diagnostics.reynolds / 1000).toFixed(0)}k · M {diagnostics.mach.toFixed(2)}</span>
                  <span>{diagnostics.drawCalls} dc · {diagnostics.dpr.toFixed(1)}×</span>
                </div>
              )}
            </div>

            {brushHit && (
              <div className="border-t border-[var(--divider)] pt-3 font-mono text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                Cursor {brushHit.point.x.toFixed(2)}, {brushHit.point.y.toFixed(2)},{" "}
                {brushHit.point.z.toFixed(2)}
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
