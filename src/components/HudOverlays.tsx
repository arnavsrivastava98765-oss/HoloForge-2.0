import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import type { ExportSummary, HudToast } from "../types";
import { formatBytes } from "../utils/math";
import { STUDIO_EASE } from "./ui/StudioPrimitives";

interface HudOverlaysProps {
  toast: HudToast | null;
  exportSummary: ExportSummary | null;
  voiceTranscript: string;
  voiceListening: boolean;
}

const TONE_DOT: Record<HudToast["tone"], string> = {
  cyan: "var(--ink-primary)",
  emerald: "var(--signal-ok)",
  amber: "var(--signal-warn)",
  violet: "var(--steel)",
};

export function HudOverlays({
  toast,
  exportSummary,
  voiceTranscript,
  voiceListening,
}: HudOverlaysProps) {
  const prefersReduced = useReducedMotion();

  return (
    <>
      {/* Subtle Top-Center Notification Pill */}
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, y: -8, scale: 0.97, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, scale: 0.98, filter: "blur(2px)" }}
            transition={{ duration: 0.2, ease: STUDIO_EASE }}
            className="pointer-events-none fixed top-16 inset-x-0 z-40 flex justify-center px-4"
            role="status"
            aria-live="polite"
          >
            <div className="flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] atelier-dock">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: TONE_DOT[toast.tone] }}
                aria-hidden="true"
              />
              <span className="font-medium text-[var(--ink-primary)]">
                {toast.title}
              </span>
              <span className="text-[var(--ink-muted)]">{toast.detail}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice Transcript */}
      <AnimatePresence>
        {voiceListening && voiceTranscript && !toast && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.18, ease: STUDIO_EASE }}
            className="pointer-events-none fixed top-16 inset-x-0 z-30 flex justify-center px-4"
          >
            <div className="rounded-full px-4 py-1.5 font-sans text-[12px] text-[var(--ink-primary)] atelier-dock">
              “{voiceTranscript}”
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STL Export Confirmation */}
      <AnimatePresence>
        {exportSummary && (
          <motion.div
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, y: 10, scale: 0.97, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 5, scale: 0.98 }}
            transition={{ duration: 0.22, ease: STUDIO_EASE }}
            className="pointer-events-none fixed bottom-20 inset-x-0 z-40 flex justify-center px-4"
          >
            <div className="rounded-2xl px-4 py-2.5 atelier-surface">
              <div className="flex items-center gap-2 font-sans text-[12px] font-medium text-[var(--ink-primary)]">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--signal-ok)" }}
                />
                <span>Exported {exportSummary.filename}</span>
              </div>
              <div className="mt-1 flex items-center gap-2.5 font-mono text-[10.5px] text-[var(--ink-secondary)] tabular-nums">
                <span>{exportSummary.triangleCount.toLocaleString()} tris</span>
                <span className="opacity-35">·</span>
                <span>{formatBytes(exportSummary.byteLength)}</span>
                <span className="opacity-35">·</span>
                <span>
                  {Math.round(exportSummary.boundsMm.width)}×
                  {Math.round(exportSummary.boundsMm.height)}×
                  {Math.round(exportSummary.boundsMm.depth)} mm
                </span>
                <span className="opacity-35">·</span>
                <span className="text-[var(--ink-primary)]">
                  {exportSummary.massGrams.toFixed(1)} g
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
