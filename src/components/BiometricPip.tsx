import type { RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Camera, EyeOff, Hand } from "lucide-react";
import type { InteractionMode } from "../types";
import type { GestureReadout } from "../vision/GestureController";
import type { HandTrackerStatus } from "../vision/HandTracker";
import {
  SpotlightPanel,
  STUDIO_EASE,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface BiometricPipProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  visible: boolean;
  interactionMode: InteractionMode;
  trackerStatus: HandTrackerStatus;
  trackerMessage: string;
  activeHands: number;
  readout: GestureReadout;
  zenMode: boolean;
  onToggleVisible: () => void;
  onSwitchToMouse: () => void;
  onSwitchToHand: () => void;
}

export function BiometricPip({
  videoRef,
  canvasRef,
  visible,
  interactionMode,
  trackerStatus,
  trackerMessage,
  activeHands,
  readout,
  zenMode,
  onToggleVisible,
  onSwitchToMouse,
  onSwitchToHand,
}: BiometricPipProps) {
  const prefersReduced = useReducedMotion();
  const isRunning = trackerStatus === "running";
  const isLoading =
    trackerStatus === "loading-model" || trackerStatus === "requesting-permission";
  const showExpanded = visible;
  const statusLabel = isRunning ? "Live" : isLoading ? "Loading" : "Standby";

  return (
    <motion.div
      initial={prefersReduced ? false : { y: 18, opacity: 0 }}
      animate={
        zenMode
          ? { x: 292, y: 0, opacity: 0, pointerEvents: "none" as const }
          : { x: 0, y: 0, opacity: 1, pointerEvents: "auto" as const }
      }
      transition={
        zenMode
          ? ZEN_SPRING
          : { duration: 0.52, delay: 0.18, ease: STUDIO_EASE }
      }
      className="fixed right-3 bottom-3 z-20"
      aria-hidden={zenMode}
    >
      {/* Keep video + skeleton canvas mounted at non-zero size so HandTracker decoding stays alive */}
      <SpotlightPanel
        beam={isRunning}
        beamColorFrom="#DCE6F2"
        beamColorTo="#3EC98A"
        className={
          showExpanded
            ? "w-[248px] 2xl:w-[268px] overflow-hidden rounded-2xl transition-all duration-200"
            : "pointer-events-none absolute bottom-0 right-0 h-px w-px overflow-hidden opacity-0"
        }
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2">
          <div className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isRunning
                  ? "bg-[#3EC98A]"
                  : isLoading
                    ? "bg-[#E59A3C]"
                    : "bg-[#64748B]"
              }`}
              aria-hidden="true"
            />
            <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.11em] text-[#D2DAE6]">
              Vision Link
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-[10px] font-medium tabular-nums ${
                isRunning
                  ? "text-[#3EC98A]"
                  : isLoading
                    ? "text-[#E59A3C]"
                    : "text-[#7A8599]"
              }`}
            >
              {statusLabel} · {activeHands}/2
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              title="Minimize Vision PiP"
              aria-label="Minimize Vision PiP"
              className="rounded-md p-0.5 text-[#7A8599] transition hover:bg-white/[0.08] hover:text-[#F1F5F9]"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative h-[132px] 2xl:h-[148px] w-full overflow-hidden bg-[#06080B]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover scale-x-[-1] transition-opacity duration-300 ${
              isRunning
                ? "opacity-90"
                : trackerStatus === "loading-model"
                  ? "opacity-75"
                  : "opacity-15"
            }`}
          />
          <canvas
            ref={canvasRef}
            width={320}
            height={220}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Optical scanner sweep when biometric link is active or initializing */}
          {(isRunning || isLoading) && !prefersReduced && (
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] studio-scan-line"
              style={{
                background:
                  "linear-gradient(90deg, transparent, rgba(220,230,242,0.85), rgba(229,154,60,0.75), transparent)",
                boxShadow: "0 0 12px rgba(220,230,242,0.35)",
              }}
              aria-hidden="true"
            />
          )}

          {/* Machined optical corner registration ticks */}
          <div className="pointer-events-none absolute inset-0 border border-white/[0.05]">
            <div className="absolute left-2 top-2 h-2.5 w-2.5 border-l border-t border-[#DCE6F2]/40" />
            <div className="absolute right-2 top-2 h-2.5 w-2.5 border-r border-t border-[#DCE6F2]/40" />
            <div className="absolute left-2 bottom-2 h-2.5 w-2.5 border-l border-b border-[#DCE6F2]/40" />
            <div className="absolute right-2 bottom-2 h-2.5 w-2.5 border-r border-b border-[#DCE6F2]/40" />
          </div>

          {!isRunning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#06080B]/78 px-3 text-center">
              <Camera className="h-4 w-4 text-[#8FA7C7]" />
              <p className="font-sans text-[11px] leading-snug text-[#AEB8C7]">
                {trackerMessage}
              </p>
              {interactionMode === "mouse" ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={onSwitchToHand}
                  className="whitespace-nowrap rounded-lg border border-white/[0.14] bg-white/[0.06] px-2.5 py-1 font-sans text-[11px] font-medium text-[#F1F5F9] transition hover:border-[#E59A3C]/50 hover:bg-white/[0.11]"
                >
                  Enable Hand Tracking
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={onSwitchToMouse}
                  className="whitespace-nowrap rounded-lg border border-[#E59A3C]/45 bg-[#E59A3C]/14 px-2.5 py-1 font-sans text-[11px] font-medium text-[#F5C57A] transition hover:bg-[#E59A3C]/22"
                >
                  Fallback: Mouse Studio
                </motion.button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 border-t border-white/[0.07] bg-[#07090D] px-3 py-1.5 font-mono text-[10px] tabular-nums">
          <div className="truncate text-[#3EC98A]">L: {readout.left}</div>
          <div className="truncate text-right text-[#E59A3C]">R: {readout.right}</div>
        </div>
      </SpotlightPanel>

      {!showExpanded && (
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.96 }}
          onClick={onToggleVisible}
          className="flex items-center gap-2 rounded-xl px-3 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] titanium-blade transition hover:border-[#DCE6F2]/30"
        >
          <Hand className="h-3.5 w-3.5 text-[#E59A3C]" />
          <span className="whitespace-nowrap">Vision Link</span>
        </motion.button>
      )}
    </motion.div>
  );
}
