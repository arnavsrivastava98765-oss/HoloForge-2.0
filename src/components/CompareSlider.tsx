import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { GripVertical, X } from "lucide-react";
import type { AeroMetricsSnapshot, BaselineMetrics } from "../types";
import { STUDIO_EASE } from "./ui/StudioPrimitives";

interface CompareSliderProps {
  active: boolean;
  split01: number;
  metrics: AeroMetricsSnapshot;
  baselineMetrics: BaselineMetrics | null;
  onSplitChange: (nextSplit01: number) => void;
  onClose: () => void;
}

export function CompareSlider({
  active,
  split01,
  metrics,
  baselineMetrics,
  onSplitChange,
  onClose,
}: CompareSliderProps) {
  const prefersReduced = useReducedMotion();
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback(
    (clientX: number): void => {
      const w = Math.max(1, window.innerWidth);
      const next = Math.max(0.08, Math.min(0.92, clientX / w));
      onSplitChange(next);
    },
    [onSplitChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent): void => {
      if (!draggingRef.current) return;
      updateFromClientX(e.clientX);
    };
    const onUp = (): void => {
      draggingRef.current = false;
      setDragging(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragging, updateFromClientX]);

  const deltaCd = baselineMetrics
    ? metrics.dragCoefficient - baselineMetrics.dragCoefficient
    : 0;
  const deltaLd = baselineMetrics
    ? metrics.liftToDragRatio - baselineMetrics.liftToDragRatio
    : 0;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: STUDIO_EASE }}
          className="pointer-events-none fixed inset-0 z-[15]"
        >
          {/* Vertical Razor Titanium Hairline */}
          <div
            className="absolute inset-y-0 w-px"
            style={{
              left: `${split01 * 100}%`,
              background:
                "linear-gradient(180deg, transparent 0%, oklch(0.95 0.01 255 / 0.55) 14%, oklch(0.95 0.01 255 / 0.85) 50%, oklch(0.95 0.01 255 / 0.55) 86%, transparent 100%)",
            }}
          />

          {/* Interactive Draggable Center Handle */}
          <button
            type="button"
            role="slider"
            aria-label="Before and after split comparison position"
            aria-valuemin={8}
            aria-valuemax={92}
            aria-valuenow={Math.round(split01 * 100)}
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
              setDragging(true);
              updateFromClientX(e.clientX);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                onSplitChange(Math.max(0.08, split01 - 0.03));
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                onSplitChange(Math.min(0.92, split01 + 0.03));
              }
            }}
            style={{ left: `${split01 * 100}%` }}
            className={`pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-11 w-7 cursor-ew-resize items-center justify-center rounded-full atelier-dock text-[var(--ink-primary)] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              dragging ? "scale-105" : "hover:scale-105"
            }`}
          >
            <GripVertical className="h-4 w-4 opacity-80" />
          </button>

          {/* Left Tag: Baseline Geometry */}
          <div className="pointer-events-none fixed left-5 top-[106px] md:left-7 md:top-[112px] flex items-center gap-2 rounded-full px-3 py-1 atelier-dock font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#98a9be]" aria-hidden="true" />
            <span>Baseline</span>
            {baselineMetrics && (
              <span className="text-[var(--ink-muted)] tabular-nums">
                {baselineMetrics.liftToDragRatio.toFixed(2)} L/D
              </span>
            )}
          </div>

          {/* Right Tag: Current Sculpt + Live Δ */}
          <div className="pointer-events-auto fixed right-5 top-[106px] md:right-7 md:top-[112px] flex items-center gap-2.5 rounded-full pl-3 pr-1.5 py-1 atelier-dock font-mono text-[10.5px] tabular-nums">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
            <span className="uppercase tracking-[0.12em] text-[var(--ink-primary)]">
              Current
            </span>
            {baselineMetrics && (
              <>
                <span
                  style={{
                    color: deltaCd <= 0 ? "var(--signal-ok)" : "var(--signal-bad)",
                  }}
                >
                  ΔCd {deltaCd >= 0 ? "+" : ""}
                  {deltaCd.toFixed(3)}
                </span>
                <span
                  style={{
                    color: deltaLd >= 0 ? "var(--signal-ok)" : "var(--signal-warn)",
                  }}
                >
                  ΔL/D {deltaLd >= 0 ? "+" : ""}
                  {deltaLd.toFixed(2)}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit split comparison"
              className="atelier-icon-btn h-5 w-5"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
