import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Sparkles } from "lucide-react";
import type { ExportSummary, HudToast } from "../types";
import { formatBytes } from "../utils/math";
import { KineticDecode, STUDIO_EASE } from "./ui/StudioPrimitives";

interface HudOverlaysProps {
  toast: HudToast | null;
  exportSummary: ExportSummary | null;
  voiceTranscript: string;
  voiceListening: boolean;
}

const TONE_BORDER: Record<HudToast["tone"], string> = {
  cyan: "border-[#DCE6F2]/30",
  emerald: "border-[#3EC98A]/40",
  amber: "border-[#E59A3C]/45",
  violet: "border-[#8FA7C7]/40",
};

const TONE_ICON: Record<HudToast["tone"], string> = {
  cyan: "text-[#DCE6F2]",
  emerald: "text-[#3EC98A]",
  amber: "text-[#E59A3C]",
  violet: "text-[#8FA7C7]",
};

export function HudOverlays({
  toast,
  exportSummary,
  voiceTranscript,
  voiceListening,
}: HudOverlaysProps) {
  return (
    <>
      {/* Top-Center Studio Command Toast */}
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.22, ease: STUDIO_EASE }}
            className="pointer-events-none fixed top-[70px] inset-x-0 z-30 flex justify-center px-4"
            role="status"
            aria-live="polite"
          >
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 titanium-blade ${TONE_BORDER[toast.tone]}`}
            >
              <Sparkles className={`h-3.5 w-3.5 shrink-0 ${TONE_ICON[toast.tone]}`} />
              <div className="flex items-center gap-2 text-[11px] leading-tight">
                <KineticDecode
                  text={toast.title}
                  className="font-display font-semibold tracking-tight text-[#F1F5F9]"
                />
                <span className="text-[#596478]">·</span>
                <span className="font-sans text-[#AEB8C7]">{toast.detail}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Voice Transcript Badge */}
      <AnimatePresence>
        {voiceListening && voiceTranscript && !toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: STUDIO_EASE }}
            className="pointer-events-none fixed top-[70px] inset-x-0 z-20 flex justify-center px-4"
          >
            <div className="rounded-xl border border-[#3EC98A]/35 px-4 py-1.5 font-sans text-xs text-[#D5F5E6] titanium-blade">
              “{voiceTranscript}”
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STL Export Summary Card */}
      <AnimatePresence>
        {exportSummary && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.26, ease: STUDIO_EASE }}
            className="pointer-events-none fixed bottom-14 inset-x-0 z-30 flex justify-center px-4"
          >
            <div className="relative overflow-hidden rounded-2xl border border-[#3EC98A]/35 px-4 py-3 titanium-blade">
              <div className="flex items-center gap-2 font-display text-xs font-semibold text-[#F1F5F9]">
                <CheckCircle2 className="h-4 w-4 text-[#3EC98A]" />
                <span>Hardware Exported · {exportSummary.filename}</span>
              </div>
              <div className="mt-1 flex items-center gap-2.5 font-mono text-[10px] text-[#AEB8C7] tabular-nums">
                <span>{exportSummary.triangleCount.toLocaleString()} tris</span>
                <span className="text-[#596478]">·</span>
                <span>{formatBytes(exportSummary.byteLength)}</span>
                <span className="text-[#596478]">·</span>
                <span>
                  {Math.round(exportSummary.boundsMm.width)}×
                  {Math.round(exportSummary.boundsMm.height)}×
                  {Math.round(exportSummary.boundsMm.depth)} mm
                </span>
                <span className="text-[#596478]">·</span>
                <span className="text-[#DCE6F2]">
                  {exportSummary.massGrams.toFixed(1)} g PLA
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
