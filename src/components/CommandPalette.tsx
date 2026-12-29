import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Camera,
  Check,
  Columns2,
  Download,
  FileImage,
  Flame,
  Layers,
  Link2,
  Play,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  Sun,
  Wind,
  X,
  Zap,
} from "lucide-react";
import {
  CAMERA_PRESETS,
  OPTICAL_FINISHES,
  PRESETS,
  STUDIO_MOODS,
} from "../constants";
import type {
  CameraPresetId,
  FlowVizMode,
  OpticalFinishId,
  PresetId,
  StudioMoodId,
  VisualMode,
} from "../types";
import { STUDIO_EASE, STUDIO_SPRING } from "./ui/StudioPrimitives";

export interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  shortcut?: string;
  active?: boolean;
  swatch?: string;
  Icon: typeof Search;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  preset: PresetId;
  opticalFinish: OpticalFinishId;
  studioMood: StudioMoodId;
  cameraPreset: CameraPresetId;
  windEnabled: boolean;
  flowMode: FlowVizMode;
  visualMode: VisualMode;
  exploded: boolean;
  compareActive: boolean;
  onClose: () => void;
  onSelectPreset: (id: PresetId) => void;
  onSetOpticalFinish: (id: OpticalFinishId) => void;
  onSetStudioMood: (id: StudioMoodId) => void;
  onSetCameraPreset: (id: CameraPresetId) => void;
  onToggleWind: () => void;
  onSetFlowMode: (mode: FlowVizMode) => void;
  onSetVisualMode: (mode: VisualMode) => void;
  onToggleExploded: () => void;
  onToggleCompare: () => void;
  onTriggerOptimize: () => void;
  onExportSpecCard: () => void;
  onCopyShareLink: () => void;
  onExportStl: () => void;
  onExportGlb: () => void;
  onExportSvgRibs: () => void;
  onToggleDrs: () => void;
  onResetMesh: () => void;
  onReplayIntro: () => void;
}

const FLOW_MODES: ReadonlyArray<{ id: FlowVizMode; label: string; hint: string }> = [
  { id: "vapor", label: "Flow: Photographic Vapor", hint: "Silky silver smoke streamlines" },
  { id: "speed", label: "Flow: Speed Map", hint: "Thermal acceleration & stagnation gradient" },
  { id: "vortex", label: "Flow: Vortex Cores", hint: "Highlight helical tip & wake eddies" },
];

export function CommandPalette({
  open,
  preset,
  opticalFinish,
  studioMood,
  cameraPreset,
  windEnabled,
  flowMode,
  visualMode,
  exploded,
  compareActive,
  onClose,
  onSelectPreset,
  onSetOpticalFinish,
  onSetStudioMood,
  onSetCameraPreset,
  onToggleWind,
  onSetFlowMode,
  onSetVisualMode,
  onToggleExploded,
  onToggleCompare,
  onTriggerOptimize,
  onExportSpecCard,
  onCopyShareLink,
  onExportStl,
  onExportGlb,
  onExportSvgRibs,
  onToggleDrs,
  onResetMesh,
  onReplayIntro,
}: CommandPaletteProps) {
  const prefersReduced = useReducedMotion();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const allItems = useMemo<PaletteItem[]>(() => {
    const run = (fn: () => void) => () => {
      inputRef.current?.blur();
      fn();
      onClose();
    };

    const actions: PaletteItem[] = [
      {
        id: "act-wind",
        group: "Actions",
        label: windEnabled ? "Pause Wind Tunnel" : "Start Wind Tunnel",
        hint: windEnabled ? "Return bay to calm state" : "Ignite smoke streamlines",
        shortcut: "W",
        active: windEnabled,
        Icon: Wind,
        onSelect: run(onToggleWind),
      },
      {
        id: "act-compare",
        group: "Actions",
        label: compareActive ? "Exit Split-Screen Compare" : "Split-Screen Compare (Baseline vs Current)",
        hint: "Scissor-clipped live comparison wipe",
        shortcut: "C",
        active: compareActive,
        Icon: Columns2,
        onSelect: run(onToggleCompare),
      },
      {
        id: "act-explode",
        group: "Actions",
        label: exploded ? "Assemble Wing Shell" : "Exploded Rib View",
        hint: "Lift outer aerodynamic skin from structural ribs",
        shortcut: "X",
        active: exploded,
        Icon: Layers,
        onSelect: run(onToggleExploded),
      },
      {
        id: "act-heatmap",
        group: "Actions",
        label: visualMode === "heatmap" ? "Exit Pressure Heatmap" : "Aero Pressure Heatmap",
        hint: "Inspect stagnation & laminar zones",
        shortcut: "H",
        active: visualMode === "heatmap",
        Icon: Flame,
        onSelect: run(() => onSetVisualMode(visualMode === "heatmap" ? "hologram" : "heatmap")),
      },
      {
        id: "act-slicer",
        group: "Actions",
        label: visualMode === "slicer" ? "Exit Layer Slicer" : "3D Print Layer Slicer",
        hint: "Section height cut inspection",
        shortcut: "L",
        active: visualMode === "slicer",
        Icon: Scissors,
        onSelect: run(() => onSetVisualMode(visualMode === "slicer" ? "hologram" : "slicer")),
      },
      {
        id: "act-optimize",
        group: "Actions",
        label: "Auto-Streamline Geometry",
        hint: "Fair leading edge & taper drag",
        shortcut: "Space",
        Icon: Zap,
        onSelect: run(onTriggerOptimize),
      },
      {
        id: "act-speccard",
        group: "Export & Share",
        label: "Export Spec-Sheet Poster PNG",
        hint: "1600×1000 gallery poster with L/D & specs",
        Icon: FileImage,
        onSelect: run(onExportSpecCard),
      },
      {
        id: "act-share",
        group: "Export & Share",
        label: "Copy Shareable Studio Link",
        hint: "Preserves preset, finish, world, AoA & wind",
        Icon: Link2,
        onSelect: run(onCopyShareLink),
      },
      {
        id: "act-stl",
        group: "Export & Share",
        label: "Export Printable STL",
        hint: "Binary STL ready for slicer software",
        shortcut: "E",
        Icon: Download,
        onSelect: run(onExportStl),
      },
      {
        id: "act-glb",
        group: "Export & Share",
        label: "Export 3D GLB (Blender / Unreal)",
        hint: "Compact binary glTF scene",
        Icon: Download,
        onSelect: run(onExportGlb),
      },
      {
        id: "act-svg-ribs",
        group: "Export & Share",
        label: "Export Laser-Cut Airfoil Rib Sheet (SVG)",
        hint: "5 numbered cross-sections + spar holes",
        Icon: FileImage,
        onSelect: run(onExportSvgRibs),
      },
      {
        id: "act-drs",
        group: "Actions",
        label: "Toggle DRS / Flap Articulation",
        hint: "Pitch active flap open or closed",
        Icon: Wind,
        onSelect: run(onToggleDrs),
      },
      {
        id: "act-reset",
        group: "Export & Share",
        label: "Reset Sculpt to Baseline",
        hint: "Restores clean preset geometry",
        shortcut: "R",
        Icon: RotateCcw,
        onSelect: run(onResetMesh),
      },
      {
        id: "act-intro",
        group: "Export & Share",
        label: "Replay Launch Film",
        hint: "28.8s aperture opening reveal",
        Icon: Play,
        onSelect: run(onReplayIntro),
      },
    ];

    const flowItems: PaletteItem[] = FLOW_MODES.map((m) => ({
      id: `flow-${m.id}`,
      group: "Flow Mode",
      label: m.label,
      hint: m.hint,
      active: flowMode === m.id,
      Icon: Wind,
      onSelect: run(() => onSetFlowMode(m.id)),
    }));

    const specimenItems: PaletteItem[] = PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      group: "Specimens",
      label: p.name,
      hint: p.description,
      shortcut: p.hotkey,
      active: preset === p.id,
      Icon: Sparkles,
      onSelect: run(() => onSelectPreset(p.id)),
    }));

    const finishItems: PaletteItem[] = OPTICAL_FINISHES.map((f) => ({
      id: `finish-${f.id}`,
      group: "Optical Finishes",
      label: f.label,
      hint: f.hint,
      active: opticalFinish === f.id,
      swatch: f.swatch,
      Icon: Sparkles,
      onSelect: run(() => onSetOpticalFinish(f.id)),
    }));

    const moodItems: PaletteItem[] = STUDIO_MOODS.map((m) => ({
      id: `mood-${m.id}`,
      group: "Studio Worlds",
      label: m.label,
      hint: m.hint,
      active: studioMood === m.id,
      swatch: m.swatch,
      Icon: Sun,
      onSelect: run(() => onSetStudioMood(m.id)),
    }));

    const camItems: PaletteItem[] = CAMERA_PRESETS.map((c) => ({
      id: `cam-${c.id}`,
      group: "Camera Angles",
      label: `Camera: ${c.label}`,
      hint: c.hint,
      active: cameraPreset === c.id,
      Icon: Camera,
      onSelect: run(() => onSetCameraPreset(c.id)),
    }));

    return [
      ...actions,
      ...flowItems,
      ...specimenItems,
      ...finishItems,
      ...moodItems,
      ...camItems,
    ];
  }, [
    preset,
    opticalFinish,
    studioMood,
    cameraPreset,
    windEnabled,
    flowMode,
    visualMode,
    exploded,
    compareActive,
    onClose,
    onSelectPreset,
    onSetOpticalFinish,
    onSetStudioMood,
    onSetCameraPreset,
    onToggleWind,
    onSetFlowMode,
    onSetVisualMode,
    onToggleExploded,
    onToggleCompare,
    onTriggerOptimize,
    onExportSpecCard,
    onCopyShareLink,
    onExportStl,
    onExportGlb,
    onExportSvgRibs,
    onToggleDrs,
    onResetMesh,
    onReplayIntro,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.hint ?? "").toLowerCase().includes(q),
    );
  }, [allItems, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const id = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
    inputRef.current?.blur();
    return undefined;
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        inputRef.current?.blur();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === "Enter" && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, filtered, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${activeIndex}"]`,
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const grouped = useMemo(() => {
    const map = new Map<string, Array<{ item: PaletteItem; flatIndex: number }>>();
    filtered.forEach((item, flatIndex) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, flatIndex });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Studio Command Spotlight"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReduced ? 0.05 : 0.16, ease: STUDIO_EASE }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[11vh] backdrop-blur-sm"
          style={{ background: "oklch(0.05 0.006 260 / 0.62)" }}
        >
          <motion.div
            initial={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 0, y: -12, scale: 0.97, filter: "blur(6px)" }
            }
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={
              prefersReduced
                ? { opacity: 0 }
                : { opacity: 0, y: -6, scale: 0.98, filter: "blur(3px)" }
            }
            transition={STUDIO_SPRING}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] overflow-hidden rounded-3xl atelier-surface"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-3 border-b border-[var(--divider)] px-5 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to specimen, finish, wind mode, or action…"
                aria-label="Search commands"
                className="w-full bg-transparent font-sans text-[14px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close spotlight"
                className="atelier-icon-btn h-7 w-7 shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Filtered Grouped Results */}
            <div
              ref={listRef}
              className="max-h-[min(56vh,460px)] overflow-y-auto stark-scroll px-2.5 py-2.5"
            >
              {grouped.length === 0 ? (
                <div className="py-10 text-center font-sans text-[13px] text-[var(--ink-muted)]">
                  No studio command matches &ldquo;{query}&rdquo;
                </div>
              ) : (
                grouped.map(([group, entries]) => (
                  <div key={group} className="mb-2.5 last:mb-0">
                    <div className="px-3 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                      {group}
                    </div>
                    <div className="space-y-0.5">
                      {entries.map(({ item, flatIndex }) => {
                        const selected = flatIndex === activeIndex;
                        const Icon = item.Icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-palette-index={flatIndex}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={item.onSelect}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-100 ${
                              selected
                                ? "bg-[var(--surface-active)] text-[var(--ink-primary)]"
                                : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              {item.swatch ? (
                                <span
                                  className="h-4 w-4 shrink-0 rounded-full border border-white/25"
                                  style={{
                                    background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 42%), ${item.swatch}`,
                                  }}
                                />
                              ) : (
                                <Icon
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{
                                    color:
                                      item.active || selected
                                        ? "var(--accent)"
                                        : "var(--ink-muted)",
                                  }}
                                />
                              )}
                              <div className="min-w-0">
                                <div className="truncate font-sans text-[12.5px] font-medium text-[var(--ink-primary)]">
                                  {item.label}
                                </div>
                                {item.hint && (
                                  <div className="truncate font-sans text-[10.5px] text-[var(--ink-muted)]">
                                    {item.hint}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {item.active && (
                                <Check
                                  className="h-3.5 w-3.5"
                                  style={{ color: "var(--signal-ok)" }}
                                />
                              )}
                              {item.shortcut && (
                                <kbd className="rounded-md bg-[var(--surface-recess)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                                  {item.shortcut}
                                </kbd>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Quiet Footer Legend */}
            <div className="flex items-center justify-between border-t border-[var(--divider)] px-5 py-2.5 font-mono text-[10px] text-[var(--ink-muted)]">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Select</span>
                <span>Esc Close</span>
              </div>
              <span>{filtered.length} commands</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
