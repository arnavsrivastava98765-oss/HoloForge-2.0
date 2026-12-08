import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Activity } from "lucide-react";
import { PRESET_BY_ID } from "../constants";
import type {
  AeroMetricsSnapshot,
  BrushHit,
  PresetId,
  VisualMode,
} from "../types";
import { formatCompact, formatDuration } from "../utils/math";
import { DragSparkline } from "./DragSparkline";
import {
  KineticDecode,
  RollingMetric,
  SpotlightPanel,
  STUDIO_EASE,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface TelemetryWingProps {
  preset: PresetId;
  metrics: AeroMetricsSnapshot;
  sparkline: readonly number[];
  brushHit: BrushHit | null;
  visualMode: VisualMode;
  windEnabled: boolean;
  zenMode: boolean;
}

export function TelemetryWing({
  preset,
  metrics,
  sparkline,
  brushHit,
  visualMode,
  windEnabled,
  zenMode,
}: TelemetryWingProps) {
  const prefersReduced = useReducedMotion();
  const presetMeta = PRESET_BY_ID[preset];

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
            <KineticDecode text={presetMeta.code} />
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
        </div>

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
