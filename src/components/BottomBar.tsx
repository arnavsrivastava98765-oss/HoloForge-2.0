import { useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import {
  Camera,
  Keyboard,
  Mic,
  MicOff,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from "lucide-react";
import { CAMERA_PRESETS, HOTKEY_HINTS } from "../constants";
import type { CameraPresetId, ControlTab, InteractionMode } from "../types";
import { VOICE_EXAMPLES } from "../utils/voiceIntent";
import type { VoiceLang, VoiceStatus } from "../vision/VoiceCommander";
import {
  STUDIO_EASE,
  STUDIO_SPRING,
  Tooltip,
  TooltipGroup,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface BottomBarProps {
  interactionMode: InteractionMode;
  activeDrawer: ControlTab | null;
  windEnabled: boolean;
  muted: boolean;
  voiceSupported: boolean;
  voiceStatus: VoiceStatus;
  voiceLang: VoiceLang;
  cameraPreset: CameraPresetId;
  zenMode: boolean;
  onToggleDrawer: (tab: ControlTab) => void;
  onToggleWind: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onSetVoiceLang: (lang: VoiceLang) => void;
  onSetCameraPreset: (preset: CameraPresetId) => void;
}

const DOCK_TABS: ReadonlyArray<{
  id: ControlTab;
  label: string;
  Icon: typeof Wrench;
}> = [
  { id: "sculpt", label: "Sculpt", Icon: Wrench },
  { id: "aero", label: "Aero", Icon: SlidersHorizontal },
  { id: "studio", label: "Studio", Icon: Sparkles },
];

export function BottomBar({
  interactionMode,
  activeDrawer,
  windEnabled,
  muted,
  voiceSupported,
  voiceStatus,
  voiceLang,
  cameraPreset,
  zenMode,
  onToggleDrawer,
  onToggleWind,
  onToggleMute,
  onToggleVoice,
  onSetVoiceLang,
  onSetCameraPreset,
}: BottomBarProps) {
  const voiceListening =
    voiceStatus === "listening" || voiceStatus === "starting";
  const prefersReduced = useReducedMotion();
  const [camOpen, setCamOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [voiceGuideOpen, setVoiceGuideOpen] = useState(false);
  const camRef = useRef<HTMLDivElement | null>(null);
  const keysRef = useRef<HTMLDivElement | null>(null);
  const voiceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!camOpen && !keysOpen && !voiceGuideOpen) return;
    const onDown = (e: PointerEvent): void => {
      if (camOpen && camRef.current && !camRef.current.contains(e.target as Node)) {
        setCamOpen(false);
      }
      if (keysOpen && keysRef.current && !keysRef.current.contains(e.target as Node)) {
        setKeysOpen(false);
      }
      if (voiceGuideOpen && voiceRef.current && !voiceRef.current.contains(e.target as Node)) {
        setVoiceGuideOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        setCamOpen(false);
        setKeysOpen(false);
        setVoiceGuideOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [camOpen, keysOpen, voiceGuideOpen]);

  return (
    <TooltipGroup>
      <div
        className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4 md:bottom-6"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        <motion.nav
          aria-label="Studio Dock"
          initial={
            prefersReduced
              ? false
              : { opacity: 0, y: 12, filter: "blur(4px)" }
          }
          animate={
            zenMode
              ? { opacity: 0, y: 24, filter: "blur(0px)", pointerEvents: "none" as const }
              : { opacity: 1, y: 0, filter: "blur(0px)", pointerEvents: "auto" as const }
          }
          transition={
            zenMode
              ? ZEN_SPRING
              : { duration: 0.36, delay: 0.08, ease: STUDIO_EASE }
          }
          className="pointer-events-auto flex max-w-[calc(100vw-20px)] items-center gap-0.5 sm:gap-1 rounded-full p-1 sm:p-1.5 atelier-dock"
        >
          <LayoutGroup id="atelier-dock-tabs">
            {DOCK_TABS.map(({ id, label, Icon }) => {
              const active = activeDrawer === id;
              return (
                <motion.button
                  key={id}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onToggleDrawer(id)}
                  aria-pressed={active}
                  className={`relative inline-flex h-8 items-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:pl-3 sm:pr-3.5 font-sans text-[11.5px] sm:text-[12px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                    active
                      ? "text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="dock-active-pill"
                      transition={STUDIO_SPRING}
                      className="absolute inset-0 rounded-full titanium-carriage"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10 whitespace-nowrap">{label}</span>
                </motion.button>
              );
            })}
          </LayoutGroup>

          <span className="mx-0.5 sm:mx-1 h-4 w-px bg-[var(--divider)]" aria-hidden="true" />

          {/* Wind Toggle */}
          <Tooltip side="top" label={windEnabled ? "Pause wind (W)" : "Start wind (W)"}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onToggleWind}
              aria-pressed={windEnabled}
              aria-label="Toggle wind tunnel smoke"
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2 sm:pl-3 sm:pr-3.5 font-sans text-[12px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                windEnabled
                  ? "bg-[var(--accent-soft)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Wind
                className="h-3.5 w-3.5"
                style={windEnabled ? { color: "var(--accent)" } : undefined}
              />
              <span className="hidden sm:inline">Wind</span>
            </motion.button>
          </Tooltip>

          <span className="hidden sm:block mx-0.5 h-4 w-px bg-[var(--divider)]" aria-hidden="true" />

          {/* Compact Bottom Voice & Audio Section */}
          <div
            role="group"
            aria-label="Audio and voice options"
            className="flex items-center gap-0.5"
          >
            <Tooltip side="top" label={muted ? "Turn audio on" : "Audio on (click to mute)"}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={onToggleMute}
                aria-pressed={!muted}
                aria-label={muted ? "Turn studio audio on" : "Mute studio audio"}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2 sm:px-2.5 font-sans text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  !muted
                    ? "text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {muted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                )}
                <span className="hidden lg:inline">{muted ? "Muted" : "Audio"}</span>
              </motion.button>
            </Tooltip>

            {voiceSupported && (
              <div ref={voiceRef} className="relative">
                <Tooltip side="top" label={voiceListening ? "Stop voice (100+ commands)" : "Voice Co-Pilot (100+ commands)"}>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      onToggleVoice();
                      if (!voiceListening) setVoiceGuideOpen(true);
                      else setVoiceGuideOpen(false);
                    }}
                    aria-pressed={voiceListening}
                    aria-label={voiceListening ? "Stop voice commands" : "Start voice commands"}
                    className={`inline-flex h-8 items-center gap-1 rounded-full px-2 sm:px-2.5 font-sans text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                      voiceListening
                        ? "bg-[var(--surface-active)] text-[var(--signal-ok)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {voiceListening ? (
                      <Mic className="h-3.5 w-3.5" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden lg:inline">Voice</span>
                  </motion.button>
                </Tooltip>

                <AnimatePresence>
                  {voiceGuideOpen && (
                    <motion.div
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 3, scale: 0.97 }}
                      transition={STUDIO_SPRING}
                      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-[min(320px,calc(100vw-24px))] rounded-2xl p-3.5 atelier-surface space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-[12px] font-semibold text-[var(--ink-primary)]">
                          Voice Co-Pilot
                        </span>
                        <div className="flex items-center gap-0.5 rounded-full bg-[var(--surface-recess)] p-0.5">
                          {(
                            [
                              { id: "en-US", label: "US" },
                              { id: "en-IN", label: "IN" },
                              { id: "en-GB", label: "UK" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onSetVoiceLang(opt.id)}
                              className={`rounded-full px-1.5 py-0.5 font-mono text-[9.5px] transition ${
                                voiceLang === opt.id
                                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        {VOICE_EXAMPLES.map((g) => (
                          <div key={g.group}>
                            <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                              {g.group}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {g.phrases.map((p) => (
                                <span
                                  key={p}
                                  className="rounded-md bg-[var(--surface-recess)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--ink-secondary)]"
                                >
                                  “{p}”
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>

          <span className="hidden sm:block mx-0.5 h-4 w-px bg-[var(--divider)]" aria-hidden="true" />

          {/* Camera Angles Popover */}
          <div ref={camRef} className="relative">
            <Tooltip side="top" label="Camera angles">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setKeysOpen(false);
                  setCamOpen((v) => !v);
                }}
                aria-expanded={camOpen}
                aria-label="Camera angles"
                className={`atelier-icon-btn h-8 w-8 ${
                  camOpen ? "bg-[var(--surface-active)] text-[var(--ink-primary)]" : ""
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
              </motion.button>
            </Tooltip>

            <AnimatePresence>
              {camOpen && (
                <motion.div
                  initial={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 0, y: 6, scale: 0.96, filter: "blur(4px)" }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: 3, scale: 0.97, filter: "blur(2px)" }}
                  transition={STUDIO_SPRING}
                  style={{ transformOrigin: "bottom center" }}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-[196px] rounded-2xl p-1.5 atelier-surface"
                >
                  {CAMERA_PRESETS.map((cam) => {
                    const active = cam.id === cameraPreset;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => {
                          onSetCameraPreset(cam.id);
                          setCamOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-[10px] px-3 py-1.5 text-left font-sans text-[12px] transition-colors duration-150 ${
                          active
                            ? "bg-[var(--surface-active)] font-medium text-[var(--ink-primary)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        <span>{cam.label}</span>
                        {active && (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: "var(--accent)" }}
                          />
                        )}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Hotkeys Popover */}
          <div ref={keysRef} className="relative hidden md:block">
            <Tooltip side="top" label="Controls & hotkeys">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => {
                  setCamOpen(false);
                  setKeysOpen((v) => !v);
                }}
                aria-expanded={keysOpen}
                aria-label="Keyboard shortcuts"
                className={`atelier-icon-btn h-8 w-8 ${
                  keysOpen ? "bg-[var(--surface-active)] text-[var(--ink-primary)]" : ""
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
              </motion.button>
            </Tooltip>

            <AnimatePresence>
              {keysOpen && (
                <motion.div
                  initial={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 0, y: 6, scale: 0.96, filter: "blur(4px)" }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: 3, scale: 0.97, filter: "blur(2px)" }}
                  transition={STUDIO_SPRING}
                  style={{ transformOrigin: "bottom right" }}
                  className="absolute bottom-full right-0 mb-3 w-[240px] rounded-2xl p-3 atelier-surface"
                >
                  <p className="font-sans text-[11px] font-medium text-[var(--ink-primary)]">
                    {interactionMode === "mouse"
                      ? "Left-drag sculpt · Right-drag orbit · Scroll zoom"
                      : "Open palm turn · R-pinch sculpt · L-fist mirror"}
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[var(--divider)] pt-2.5">
                    {HOTKEY_HINTS.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[var(--ink-secondary)]">
                          {item.label}
                        </span>
                        <kbd className="rounded bg-[var(--surface-recess)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-primary)]">
                          {item.key}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.nav>
      </div>
    </TooltipGroup>
  );
}
