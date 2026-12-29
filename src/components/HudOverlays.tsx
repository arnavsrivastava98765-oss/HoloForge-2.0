import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import type { ExportSummary, HudToast } from "../types";
import { formatBytes } from "../utils/math";
import { STUDIO_EASE } from "./ui/StudioPrimitives";

export interface VoiceTypedAnswer {
  id: number;
  question: string;
  answer: string;
}

interface HudOverlaysProps {
  toast: HudToast | null;
  exportSummary: ExportSummary | null;
  voiceTranscript: string;
  voiceListening: boolean;
  voiceStatus?: string;
  voiceMessage?: string;
  voiceSpeaking?: boolean;
  voiceAnswer?: VoiceTypedAnswer | null;
}

function TypewriterText({ text, reduced }: { text: string; reduced: boolean }) {
  const [shown, setShown] = useState(reduced ? text.length : 0);

  useEffect(() => {
    if (reduced) {
      setShown(text.length);
      return undefined;
    }
    setShown(0);
    let idx = 0;
    const timer = window.setInterval(() => {
      idx += 1;
      setShown(idx);
      if (idx >= text.length) {
        window.clearInterval(timer);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [text, reduced]);

  return (
    <span>
      {text.slice(0, shown)}
      {shown < text.length && (
        <span
          className="ml-0.5 inline-block h-[13px] w-[2px] translate-y-[2px] animate-pulse rounded-full"
          style={{ background: "var(--accent)" }}
          aria-hidden="true"
        />
      )}
    </span>
  );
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
  voiceStatus,
  voiceMessage,
  voiceSpeaking,
  voiceAnswer,
}: HudOverlaysProps) {
  const voiceHot = voiceStatus ? voiceStatus === "listening" : voiceListening;
  const voiceError = voiceStatus === "error";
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

      {/* Live Silent Typewriter Answer for Voice Questions */}
      <AnimatePresence mode="wait">
        {voiceAnswer && (
          <motion.div
            key={voiceAnswer.id}
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, y: -8, scale: 0.97, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.2, ease: STUDIO_EASE }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed top-[104px] inset-x-0 z-40 flex justify-center px-4"
          >
            <div className="max-w-[min(520px,calc(100vw-32px))] rounded-2xl px-4 py-2.5 atelier-surface space-y-1">
              <div className="font-mono text-[10px] tracking-[0.06em] text-[var(--ink-muted)] truncate">
                “{voiceAnswer.question}”
              </div>
              <div className="font-sans text-[12.5px] font-medium leading-snug text-[var(--ink-primary)]">
                <TypewriterText
                  text={voiceAnswer.answer}
                  reduced={Boolean(prefersReduced)}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Always-Visible Honest Mic Lifecycle Indicator (even on error or active toast) */}
      <AnimatePresence>
        {(voiceListening || voiceError) && (
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.14, ease: STUDIO_EASE }}
            className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4 ${
              toast ? "top-[106px]" : "top-16"
            }`}
          >
            <div className="flex items-center gap-2 rounded-full px-3.5 py-1 font-mono text-[11px] text-[var(--ink-primary)] atelier-dock max-w-[min(460px,calc(100vw-32px))]">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${voiceSpeaking ? "scale-125" : "animate-pulse"}`}
                style={{
                  background: voiceError
                    ? "var(--signal-bad)"
                    : voiceSpeaking
                      ? "var(--accent)"
                      : voiceHot
                        ? "var(--signal-ok)"
                        : "var(--signal-warn)",
                }}
                aria-hidden="true"
              />
              <span className="truncate">
                {voiceError
                  ? voiceMessage || "Microphone error"
                  : voiceTranscript
                    ? `“${voiceTranscript}”`
                    : voiceSpeaking
                      ? "Hearing you…"
                      : voiceHot
                        ? "Ready — speak now"
                        : "Opening mic…"}
              </span>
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
