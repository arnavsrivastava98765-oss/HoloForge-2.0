import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  Download,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  Mic,
  MicOff,
  MousePointer2,
  Play,
  Redo2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PRESETS } from "../constants";
import type { InteractionMode, PresetId, RendererStatus } from "../types";
import type { VoiceStatus } from "../vision/VoiceCommander";
import {
  SpotlightPanel,
  STUDIO_EASE,
  STUDIO_SPRING,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface TopBarProps {
  preset: PresetId;
  interactionMode: InteractionMode;
  fps: number;
  rendererStatus: RendererStatus;
  canUndo: boolean;
  canRedo: boolean;
  muted: boolean;
  isFullscreen: boolean;
  voiceSupported: boolean;
  voiceStatus: VoiceStatus;
  zenMode: boolean;
  onSelectPreset: (preset: PresetId) => void;
  onSetInteractionMode: (mode: InteractionMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleZen: () => void;
  onExportStl: () => void;
  onReplayIntro?: () => void;
}

export function TopBar({
  preset,
  interactionMode,
  fps,
  rendererStatus,
  canUndo,
  canRedo,
  muted,
  isFullscreen,
  voiceSupported,
  voiceStatus,
  zenMode,
  onSelectPreset,
  onSetInteractionMode,
  onUndo,
  onRedo,
  onReset,
  onToggleVoice,
  onToggleMute,
  onToggleFullscreen,
  onToggleZen,
  onExportStl,
  onReplayIntro,
}: TopBarProps) {
  const prefersReduced = useReducedMotion();
  const voiceListening =
    voiceStatus === "listening" || voiceStatus === "starting";
  const engineOnline =
    rendererStatus === "ready" || rendererStatus === "restored";

  return (
    <motion.header
      initial={prefersReduced ? false : { y: -24, opacity: 0 }}
      animate={
        zenMode
          ? { y: -84, opacity: 0, pointerEvents: "none" as const }
          : { y: 0, opacity: 1, pointerEvents: "auto" as const }
      }
      transition={zenMode ? ZEN_SPRING : { duration: 0.48, delay: 0.06, ease: STUDIO_EASE }}
      className="fixed top-3 left-3 right-3 z-30"
    >
      <SpotlightPanel className="flex h-12 items-center justify-between gap-3 rounded-2xl px-3.5">
        {/* Zone 1: Machined Brand Aperture & Static Instrument Status */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.12] bg-[#06070A] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <svg
              viewBox="0 0 28 28"
              className="h-4.5 w-4.5"
              aria-hidden="true"
            >
              <circle
                cx="14"
                cy="14"
                r="10"
                fill="none"
                stroke="rgba(143, 167, 199, 0.35)"
                strokeWidth="1.2"
                strokeDasharray="11 5"
              />
              <circle
                cx="14"
                cy="14"
                r="6"
                fill="none"
                stroke="#DCE6F2"
                strokeWidth="1.5"
                strokeDasharray="15 7"
              />
              <circle cx="14" cy="14" r="2.2" fill="#E59A3C" />
            </svg>
          </div>

          <div className="flex items-baseline gap-2.5 leading-none">
            <span className="font-display text-[13px] font-semibold tracking-[0.14em] text-[#F2F5FA] whitespace-nowrap shrink-0">
              HOLOFORGE
            </span>
            <span
              className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#8A97AA] tabular-nums whitespace-nowrap"
              aria-label="Engine Frame Rate and Status"
            >
              <span
                className={
                  engineOnline ? "text-[#3EC98A]" : "text-[#E59A3C]"
                }
                aria-hidden="true"
              >
                ●
              </span>
              <span className="text-[#CBD5E1]">{fps} FPS</span>
              <span className="text-[#4B5565]" aria-hidden="true">
                ·
              </span>
              <span className="capitalize">{rendererStatus}</span>
            </span>
          </div>
        </div>

        {/* Zone 2: Input Mode & CAD Presets */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
          <LayoutGroup id="top-interaction-mode">
            <div
              className="flex items-center rounded-xl p-0.5 shrink-0 titanium-recess"
              role="group"
              aria-label="Interaction Mode"
            >
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => void onSetInteractionMode("mouse")}
                className={`relative flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 font-sans text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#E59A3C] ${
                  interactionMode === "mouse"
                    ? "text-[#F2F5FA]"
                    : "text-[#8A97AA] hover:text-[#DCE6F2]"
                }`}
              >
                {interactionMode === "mouse" && (
                  <motion.span
                    layoutId="top-mode-pill"
                    transition={STUDIO_SPRING}
                    className="absolute inset-0 rounded-[9px] titanium-carriage"
                  >
                    <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#DCE6F2]/80" />
                  </motion.span>
                )}
                <MousePointer2
                  className={`relative z-10 h-3.5 w-3.5 ${
                    interactionMode === "mouse"
                      ? "text-[#DCE6F2]"
                      : "text-[#647082]"
                  }`}
                />
                <span className="relative z-10">Mouse Studio</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => void onSetInteractionMode("hand")}
                className={`relative flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 font-sans text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#E59A3C] ${
                  interactionMode === "hand"
                    ? "text-[#F2F5FA]"
                    : "text-[#8A97AA] hover:text-[#DCE6F2]"
                }`}
              >
                {interactionMode === "hand" && (
                  <motion.span
                    layoutId="top-mode-pill"
                    transition={STUDIO_SPRING}
                    className="absolute inset-0 rounded-[9px] titanium-carriage"
                  >
                    <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                  </motion.span>
                )}
                <Hand
                  className={`relative z-10 h-3.5 w-3.5 ${
                    interactionMode === "hand"
                      ? "text-[#E59A3C]"
                      : "text-[#647082]"
                  }`}
                />
                <span className="relative z-10">Hand Tracking</span>
              </motion.button>
            </div>
          </LayoutGroup>

          <div className="h-4 w-px bg-white/[0.09] shrink-0" />

          <LayoutGroup id="top-preset-switcher">
            <nav
              className="flex items-center gap-0.5 rounded-xl p-0.5 shrink-0 titanium-recess"
              aria-label="CAD Presets"
            >
              {PRESETS.map((item) => {
                const active = item.id === preset;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => onSelectPreset(item.id)}
                    title={`${item.name} (Hotkey ${item.hotkey})`}
                    className={`relative flex items-center gap-1.5 rounded-[9px] px-2.5 py-1 font-sans text-[11px] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#E59A3C] ${
                      active
                        ? "font-semibold text-[#F2F5FA]"
                        : "font-medium text-[#8A97AA] hover:text-[#DCE6F2]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="top-preset-pill"
                        transition={STUDIO_SPRING}
                        className="absolute inset-0 rounded-[9px] titanium-carriage"
                      >
                        <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                      </motion.span>
                    )}
                    <span
                      className={`relative z-10 font-mono text-[10px] tabular-nums ${
                        active ? "text-[#E59A3C]" : "text-[#586375]"
                      }`}
                    >
                      {item.hotkey}
                    </span>
                    <span className="relative z-10 whitespace-nowrap">
                      {item.shortName}
                    </span>
                  </motion.button>
                );
              })}
            </nav>
          </LayoutGroup>
        </div>

        {/* Zone 3: History, Hardware Utility Controls, Zen Collapse & Primary Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded-xl p-0.5 titanium-recess">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Z)"
              aria-label="Undo"
              className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.07] hover:text-[#F2F5FA] disabled:opacity-25 disabled:pointer-events-none"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Y)"
              aria-label="Redo"
              className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.07] hover:text-[#F2F5FA] disabled:opacity-25 disabled:pointer-events-none"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onReset}
              title="Reset Geometry (R)"
              aria-label="Reset Geometry"
              className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.07] hover:text-[#F2F5FA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </motion.button>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onToggleVoice}
            title={
              voiceSupported
                ? "Toggle Voice Co-Pilot"
                : "Voice Co-Pilot unavailable in this browser"
            }
            aria-label="Toggle Atelier Voice Co-Pilot"
            className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 font-sans text-[11px] font-medium whitespace-nowrap transition ${
              !voiceSupported
                ? "border-white/[0.07] bg-[#07090D] text-[#586375]"
                : voiceListening
                  ? "border-[#3EC98A]/50 bg-[#3EC98A]/12 text-[#DCFCE7]"
                  : "border-white/[0.08] bg-[#07090D] text-[#9AA6B8] hover:border-white/[0.18] hover:text-[#F2F5FA]"
            }`}
          >
            {voiceListening ? (
              <>
                <Mic className="h-3.5 w-3.5 text-[#3EC98A]" />
                <span className="flex items-end gap-[2px] h-3">
                  <span className="voice-bar w-[2px] h-full bg-[#3EC98A] rounded-full" />
                  <span
                    className="voice-bar w-[2px] h-full bg-[#3EC98A] rounded-full"
                    style={{ animationDelay: "0.18s" }}
                  />
                  <span
                    className="voice-bar w-[2px] h-full bg-[#3EC98A] rounded-full"
                    style={{ animationDelay: "0.34s" }}
                  />
                </span>
              </>
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={onToggleMute}
            title={muted ? "Unmute Synthesized Audio" : "Mute Synthesized Audio"}
            aria-label={muted ? "Unmute Audio" : "Mute Audio"}
            className={`rounded-xl border p-1.5 transition ${
              muted
                ? "border-white/[0.07] bg-[#07090D] text-[#586375] hover:text-[#9AA6B8]"
                : "border-white/[0.14] bg-[#141821] text-[#DCE6F2] hover:border-white/[0.24]"
            }`}
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => void onToggleFullscreen()}
            title="Toggle Fullscreen (F)"
            aria-label="Toggle Fullscreen"
            className="rounded-xl border border-white/[0.08] bg-[#07090D] p-1.5 text-[#9AA6B8] transition hover:border-white/[0.18] hover:text-[#F2F5FA]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </motion.button>

          {onReplayIntro && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onReplayIntro}
              title="Replay Opening Sequence"
              aria-label="Replay Opening Sequence"
              className="hidden sm:inline-flex rounded-xl border border-white/[0.08] bg-[#07090D] p-1.5 text-[#9AA6B8] transition hover:border-white/[0.18] hover:text-[#F2F5FA]"
            >
              <Play className="h-3.5 w-3.5" />
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={onToggleZen}
            title="Hide Studio Panels (Zen Focus Mode)"
            aria-label="Hide Studio UI"
            className="flex items-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#0B0E14] px-2.5 py-1.5 font-sans text-[11px] font-medium text-[#CBD5E1] whitespace-nowrap shrink-0 transition hover:border-[#DCE6F2]/30 hover:bg-[#141923] hover:text-[#F2F5FA]"
          >
            <EyeOff className="h-3.5 w-3.5 text-[#8FA7C7]" />
            <span className="hidden xl:inline">Zen</span>
          </motion.button>

          <div className="h-4 w-px bg-white/[0.09] shrink-0" />

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={onExportStl}
            title="Export Watertight Binary .STL (E)"
            className="flex items-center gap-1.5 rounded-xl bg-[#F2F5FA] px-3 py-1.5 font-sans text-[11px] font-semibold tracking-tight text-[#050608] whitespace-nowrap shrink-0 shadow-[0_6px_20px_-6px_rgba(242,245,250,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-[#E59A3C]"
          >
            <Download className="h-3.5 w-3.5 text-[#C2781E]" />
            <span>Export .STL</span>
          </motion.button>
        </div>
      </SpotlightPanel>
    </motion.header>
  );
}
