import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ChevronDown,
  Download,
  Hand,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MousePointer2,
  Play,
  Redo2,
  RotateCcw,
  Search,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PRESETS, PRESET_BY_ID } from "../constants";
import type {
  CustomModelMeta,
  InteractionMode,
  PresetId,
  RendererStatus,
} from "../types";
import {
  STUDIO_EASE,
  STUDIO_SPRING,
  Tooltip,
  TooltipGroup,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";
import type { VoiceStatus } from "../vision/VoiceCommander";

interface TopBarProps {
  preset: PresetId;
  customModel: CustomModelMeta | null;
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
  drawerOpen?: boolean;
  onSelectPreset: (preset: PresetId) => void;
  onImportCadFile: (file: File) => void;
  onSetInteractionMode: (mode: InteractionMode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onExportStl: () => void;
  onReplayIntro?: () => void;
  onOpenPalette?: () => void;
}

export function TopBar({
  preset,
  customModel,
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
  drawerOpen = false,
  onSelectPreset,
  onImportCadFile,
  onSetInteractionMode,
  onUndo,
  onRedo,
  onReset,
  onToggleVoice,
  onToggleMute,
  onToggleFullscreen,
  onExportStl,
  onReplayIntro,
  onOpenPalette,
}: TopBarProps) {
  const prefersReduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const voiceListening =
    voiceStatus === "listening" || voiceStatus === "starting";
  const engineOnline =
    rendererStatus === "ready" || rendererStatus === "restored";
  const activeName = customModel ? customModel.name : PRESET_BY_ID[preset].name;

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <TooltipGroup>
      <motion.header
        initial={prefersReduced ? false : { opacity: 0, y: -10, filter: "blur(4px)" }}
        animate={
          zenMode
            ? { opacity: 0, y: -24, filter: "blur(0px)", pointerEvents: "none" as const }
            : { opacity: 1, y: 0, filter: "blur(0px)", pointerEvents: "auto" as const }
        }
        transition={
          zenMode
            ? ZEN_SPRING
            : { duration: 0.36, delay: 0.04, ease: STUDIO_EASE }
        }
        className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-4 px-5 py-4 md:px-7 md:py-5"
      >
        {/* Left: Bare Wordmark + Clean Specimen Selector Popover */}
        <div className="pointer-events-auto flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={onReplayIntro}
            className="group flex items-center gap-2.5 whitespace-nowrap shrink-0 text-[var(--ink-primary)] transition-opacity duration-150 hover:opacity-80 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-4 rounded-sm"
            aria-label="HoloForge — Replay launch reveal"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r="9"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.45"
                strokeWidth="1.35"
                strokeDasharray="10 4.5"
              />
              <circle cx="12" cy="12" r="2.6" fill="var(--accent)" />
            </svg>
            <span className="font-display text-[11px] sm:text-[13px] font-semibold tracking-[0.15em] sm:tracking-[0.22em]">
              HOLOFORGE
            </span>
          </button>

          <span className="hidden sm:block h-3.5 w-px bg-[var(--divider)]" aria-hidden="true" />

          {/* Specimen Popover */}
          <div ref={menuRef} className="relative hidden sm:block">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-1.5 rounded-full pl-3 pr-2.5 py-1.5 font-sans text-[13px] font-medium text-[var(--ink-secondary)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <span className="max-w-[180px] truncate">{activeName}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 opacity-65 transition-transform duration-150 ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </motion.button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  role="menu"
                  initial={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 0, y: -6, scale: 0.96, filter: "blur(4px)" }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, y: -3, scale: 0.97, filter: "blur(2px)" }}
                  transition={STUDIO_SPRING}
                  style={{ transformOrigin: "top left" }}
                  className="absolute left-0 top-full mt-2 w-[264px] rounded-2xl p-1.5 atelier-surface"
                >
                  {PRESETS.map((item) => {
                    const active = !customModel && item.id === preset;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          onSelectPreset(item.id);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-[11px] px-3 py-2 text-left transition-colors duration-150 ${
                          active
                            ? "bg-[var(--surface-active)] text-[var(--ink-primary)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-sans text-[12.5px] font-medium">
                            {item.name}
                          </div>
                          <div className="truncate font-sans text-[10.5px] text-[var(--ink-muted)]">
                            {item.description}
                          </div>
                        </div>
                        <kbd className="ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                          {item.hotkey}
                        </kbd>
                      </button>
                    );
                  })}

                  <div className="my-1.5 h-px bg-[var(--divider)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      fileRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2 rounded-[11px] px-3 py-2 font-sans text-[12px] font-medium text-[var(--ink-primary)] transition-colors duration-150 hover:bg-[var(--surface-hover)]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                    <span>Import STL or OBJ</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {onOpenPalette && (
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Open command spotlight (Ctrl+K)"
              className="hidden md:inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 font-sans text-[11px] font-medium text-[var(--ink-muted)] transition-colors duration-150 hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Search className="h-3 w-3 opacity-75" />
              <kbd className="font-mono text-[10px] opacity-80">⌘K</kbd>
            </button>
          )}
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".stl,.obj"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportCadFile(file);
            e.target.value = "";
          }}
        />

        {/* Small Always-Visible Main-Screen Import Model Pill (top-left, below wordmark) */}
        <AnimatePresence>
          {!zenMode && !drawerOpen && (
            <motion.button
              type="button"
              initial={prefersReduced ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: STUDIO_EASE }}
              whileTap={{ scale: 0.96 }}
              onClick={() => fileRef.current?.click()}
              aria-label="Import your own 3D model (.STL or .OBJ)"
              className="pointer-events-auto fixed left-5 top-[58px] md:left-7 md:top-[64px] z-20 inline-flex h-7 items-center gap-1.5 rounded-full pl-2.5 pr-3 font-sans text-[11px] font-medium text-[var(--ink-secondary)] atelier-dock transition-colors duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Upload className="h-3 w-3" style={{ color: "var(--accent)" }} />
              <span className="sm:hidden">Import</span>
              <span className="hidden sm:inline">Import model</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Right: Quiet Floating Utility Cluster */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-full px-1.5 py-1 atelier-dock shrink-0">
          <span
            className="hidden lg:inline-flex items-center gap-1.5 pl-2.5 pr-1.5 font-mono text-[10.5px] text-[var(--ink-muted)] tabular-nums"
            aria-label="Frame Rate"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                background: engineOnline ? "var(--signal-ok)" : "var(--signal-warn)",
              }}
              aria-hidden="true"
            />
            <span>{fps}</span>
          </span>

          {(canUndo || canRedo) && (
            <div className="hidden sm:flex items-center">
              <Tooltip label="Undo (Ctrl+Z)">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  aria-label="Undo"
                  className="atelier-icon-btn h-7 w-7 disabled:opacity-30"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip label="Redo (Ctrl+Y)">
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={onRedo}
                  aria-label="Redo"
                  className="atelier-icon-btn h-7 w-7 disabled:opacity-30"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>
          )}

          <Tooltip
            label={
              interactionMode === "mouse"
                ? "Switch to hand tracking"
                : "Switch to mouse"
            }
          >
            <button
              type="button"
              onClick={() =>
                onSetInteractionMode(
                  interactionMode === "mouse" ? "hand" : "mouse",
                )
              }
              aria-label={
                interactionMode === "mouse"
                  ? "Enable hand tracking"
                  : "Switch to mouse"
              }
              className={`atelier-icon-btn h-7 gap-1.5 px-2.5 font-sans text-[11.5px] font-medium ${
                interactionMode === "hand"
                  ? "bg-[var(--surface-active)] text-[var(--ink-primary)]"
                  : ""
              }`}
            >
              {interactionMode === "mouse" ? (
                <MousePointer2 className="h-3.5 w-3.5" />
              ) : (
                <Hand className="h-3.5 w-3.5 text-[var(--accent)]" />
              )}
              <span className="hidden md:inline">
                {interactionMode === "mouse" ? "Mouse" : "Hand"}
              </span>
            </button>
          </Tooltip>

          <Tooltip label="Reset mesh">
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset mesh"
              className="atelier-icon-btn hidden sm:inline-flex h-7 w-7"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          {voiceSupported && (
            <Tooltip label={voiceListening ? "Stop voice" : "Voice commands"}>
              <button
                type="button"
                onClick={onToggleVoice}
                aria-label="Toggle voice commands"
                className={`atelier-icon-btn hidden sm:inline-flex h-7 w-7 ${
                  voiceListening ? "text-[var(--signal-ok)]" : ""
                }`}
              >
                {voiceListening ? (
                  <Mic className="h-3.5 w-3.5" />
                ) : (
                  <MicOff className="h-3.5 w-3.5" />
                )}
              </button>
            </Tooltip>
          )}

          <Tooltip label={muted ? "Unmute audio" : "Mute audio"}>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label="Toggle audio"
              className="atelier-icon-btn h-7 w-7"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>

          <Tooltip label="Replay intro">
            <button
              type="button"
              onClick={onReplayIntro}
              aria-label="Replay intro"
              className="atelier-icon-btn hidden md:inline-flex h-7 w-7"
            >
              <Play className="ml-px h-3 w-3" />
            </button>
          </Tooltip>

          <Tooltip label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label="Toggle fullscreen"
              className="atelier-icon-btn hidden sm:inline-flex h-7 w-7"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>

          <span className="mx-0.5 h-3.5 w-px bg-[var(--divider)]" aria-hidden="true" />

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={onExportStl}
            aria-label="Export STL"
            className="inline-flex h-7 items-center gap-1.5 rounded-full pl-3 pr-2.5 font-sans text-[11.5px] font-semibold transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            style={{
              background: "var(--ink-primary)",
              color: "var(--surface-canvas)",
            }}
          >
            <span>STL</span>
            <Download className="h-3 w-3" />
          </motion.button>
        </div>
      </motion.header>
    </TooltipGroup>
  );
}
