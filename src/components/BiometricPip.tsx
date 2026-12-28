import type { RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Camera, EyeOff } from "lucide-react";
import type { InteractionMode } from "../types";
import type { GestureReadout } from "../vision/GestureController";
import type { HandTrackerStatus } from "../vision/HandTracker";
import { STUDIO_EASE, ZEN_SPRING } from "./ui/StudioPrimitives";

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
    trackerStatus === "loading-model" ||
    trackerStatus === "requesting-permission";
  // Only show the camera card when hand tracking is actually active/initializing
  const showExpanded =
    visible && (interactionMode === "hand" || isRunning || isLoading);
  const statusLabel = isRunning ? "Live" : isLoading ? "Starting" : "Standby";

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 12 }}
      animate={
        zenMode
          ? { opacity: 0, y: 16, pointerEvents: "none" as const }
          : { opacity: 1, y: 0, pointerEvents: "auto" as const }
      }
      transition={
        zenMode ? ZEN_SPRING : { duration: 0.28, ease: STUDIO_EASE }
      }
      className="fixed right-5 bottom-16 z-20 md:right-7 md:bottom-14"
      aria-hidden={zenMode || !showExpanded}
    >
      {/* Keep video + skeleton canvas mounted so MediaPipe stays ready */}
      <div
        className={
          showExpanded
            ? "w-[236px] overflow-hidden rounded-2xl atelier-surface"
            : "pointer-events-none fixed bottom-0 right-0 h-px w-px overflow-hidden opacity-0"
        }
      >
        <div className="flex items-center justify-between border-b border-[var(--divider)] px-3 py-2">
          <div className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background: isRunning
                  ? "var(--signal-ok)"
                  : isLoading
                    ? "var(--signal-warn)"
                    : "var(--ink-muted)",
              }}
              aria-hidden="true"
            />
            <span className="font-sans text-[11px] font-medium text-[var(--ink-primary)]">
              Hand tracking
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
              {statusLabel} {activeHands}/2
            </span>
            <button
              type="button"
              onClick={onToggleVisible}
              aria-label="Hide camera preview"
              className="atelier-icon-btn h-5 w-5"
            >
              <EyeOff className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="relative h-[132px] w-full overflow-hidden bg-black">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`h-full w-full object-cover scale-x-[-1] transition-opacity duration-300 ${
              isRunning ? "opacity-90" : isLoading ? "opacity-65" : "opacity-20"
            }`}
          />
          <canvas
            ref={canvasRef}
            width={320}
            height={220}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {!isRunning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 px-3 text-center">
              <Camera className="h-4 w-4 text-white/60" />
              <p className="font-sans text-[11px] leading-snug text-white/75">
                {trackerMessage}
              </p>
              <button
                type="button"
                onClick={interactionMode === "mouse" ? onSwitchToHand : onSwitchToMouse}
                className="rounded-full bg-white/12 px-2.5 py-1 font-sans text-[10.5px] font-medium text-white transition hover:bg-white/20"
              >
                {interactionMode === "mouse" ? "Enable camera" : "Use mouse"}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1 px-3 py-1.5 font-mono text-[10px] tabular-nums text-[var(--ink-secondary)]">
          <div className="truncate">L {readout.left}</div>
          <div className="truncate text-right">R {readout.right}</div>
        </div>
      </div>
    </motion.div>
  );
}
