import { useRef } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  Activity,
  AlignHorizontalJustifyCenter,
  Camera,
  CircleDot,
  Columns2,
  FileImage,
  Flame,
  FlipHorizontal2,
  Ghost,
  Layers,
  Link2,
  Minus,
  MoveUpRight,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trophy,
  Upload,
  Video,
  Waves,
  Wind,
  X,
  Zap,
} from "lucide-react";
import {
  CAMERA_PRESETS,
  CUSTOM_TINT_CHIPS,
  OPTICAL_FINISHES,
  SCULPT_TOOLS,
  STAGE_STYLES,
  STUDIO_MOODS,
  TEST_MEDIUMS,
} from "../constants";
import type { ChordPressureSample, LbmSolver } from "../engine/LbmSolver";
import type {
  AeroChallengeEvaluation,
  AeroMetricsSnapshot,
  BaselineMetrics,
  BrushSettings,
  CaliperState,
  CameraPresetId,
  ControlTab,
  CustomModelMeta,
  FlowVizMode,
  OpticalFinishId,
  PolarSweepResult,
  SculptTool,
  SlicerSettings,
  StageStyleId,
  StudioCustomSurface,
  StudioMoodId,
  TestMediumId,
  VisualMode,
  WakeSlicerSettings,
  WindSettings,
} from "../types";
import type { VaultEntry, VaultSlotId } from "../utils/designVault";
import { CfdSliceCanvas } from "./CfdSliceCanvas";
import { PolarCurveChart } from "./PolarCurveChart";
import { PressureCurveChart } from "./PressureCurveChart";
import {
  DRAWER_SPRING,
  SpotlightPanel,
  STUDIO_EASE,
  STUDIO_SPRING,
  StudioSlider,
} from "./ui/StudioPrimitives";

interface ControlWingProps {
  open: boolean;
  activeTab: ControlTab;
  brush: BrushSettings;
  visualMode: VisualMode;
  wind: WindSettings;
  flowMode: FlowVizMode;
  exploded: boolean;
  compareActive: boolean;
  slicer: SlicerSettings;
  wakeSlicer: WakeSlicerSettings;
  ghostCompare: boolean;
  baselineMetrics: BaselineMetrics | null;
  metrics: AeroMetricsSnapshot;
  polarSweep: PolarSweepResult | null;
  challengeActive: boolean;
  challengeEval: AeroChallengeEvaluation | null;
  caliper: CaliperState;
  customModel: CustomModelMeta | null;
  opticalFinish: OpticalFinishId;
  customSurface: StudioCustomSurface;
  studioMood: StudioMoodId;
  stageStyle: StageStyleId;
  cameraPreset: CameraPresetId;
  turntableActive: boolean;
  isRecordingClip: boolean;
  isOptimizing: boolean;
  optimizeProgress: number;
  zenMode: boolean;
  onClose: () => void;
  onSetActiveTab: (tab: ControlTab) => void;
  onSelectTool: (tool: SculptTool) => void;
  onUpdateBrush: (patch: Partial<BrushSettings>) => void;
  onToggleSymmetry: () => void;
  onSetVisualMode: (mode: VisualMode) => void;
  onToggleSlicer: () => void;
  onSetSlicerLayer: (percent: number) => void;
  onUpdateWind: (patch: Partial<WindSettings>) => void;
  onToggleWind: () => void;
  onToggleWakeSlicer: () => void;
  onUpdateWakeSlicer: (patch: Partial<WakeSlicerSettings>) => void;
  onToggleGhostCompare: () => void;
  onRunPolarSweep: () => void;
  onToggleChallenge: () => void;
  onToggleCaliper: () => void;
  onClearCaliper: () => void;
  onImportCadFile: (file: File) => void;
  onSetOpticalFinish: (finish: OpticalFinishId) => void;
  onUpdateCustomSurface: (patch: Partial<StudioCustomSurface>) => void;
  onResetCustomSurface: () => void;
  onSetStudioMood: (mood: StudioMoodId) => void;
  onSetStageStyle: (style: StageStyleId) => void;
  onSetCameraPreset: (preset: CameraPresetId) => void;
  onToggleTurntable: () => void;
  onCaptureSnapshot: () => void;
  onRecordTurntableClip: () => void;
  onTriggerOptimize: () => void;
  onSetFlowMode: (mode: FlowVizMode) => void;
  onToggleExploded: () => void;
  onToggleCompare: () => void;
  onExportSpecCard: () => void;
  onCopyShareLink: () => void;
  onExportObj: () => void;
  onExportGlb: () => void;
  onExportSvgRibs: () => void;
  onSetTestMedium: (medium: TestMediumId) => void;
  onToggleDrs: () => void;
  onSaveVaultSlot: (slot: VaultSlotId) => void;
  onLoadVaultSlot: (slot: VaultSlotId) => void;
  testMedium: TestMediumId;
  drsOpen: boolean;
  lbmSolver: LbmSolver | null;
  cpProfile: readonly ChordPressureSample[];
  reynoldsLabel: string;
  machLabel: string;
  vaultSlots: Partial<Record<VaultSlotId, VaultEntry>>;
  onSliderDetent?: (norm01: number) => void;
}

const TOOL_ICONS: Record<SculptTool, typeof MoveUpRight> = {
  pull: MoveUpRight,
  carve: Scissors,
  inflate: CircleDot,
  smooth: Waves,
  crease: AlignHorizontalJustifyCenter,
  flatten: Minus,
};

const WORKSPACE_TABS: readonly { id: ControlTab; label: string }[] = [
  { id: "sculpt", label: "Sculpt" },
  { id: "aero", label: "Aero Lab" },
  { id: "studio", label: "Studio" },
];

const GRADE_STYLE: Record<string, string> = {
  "S-Spec": "border-[#3EC98A]/55 bg-[#3EC98A]/18 text-[#6EE7B7]",
  A: "border-[#67B7E1]/50 bg-[#67B7E1]/15 text-[#BAE6FD]",
  B: "border-[#E59A3C]/50 bg-[#E59A3C]/15 text-[#FDE68A]",
  C: "border-white/[0.14] bg-white/[0.04] text-[#9AA6B8]",
};

export function ControlWing({
  open,
  activeTab,
  brush,
  visualMode,
  wind,
  flowMode,
  exploded,
  compareActive,
  slicer,
  wakeSlicer,
  ghostCompare,
  baselineMetrics,
  metrics,
  polarSweep,
  challengeActive,
  challengeEval,
  caliper,
  customModel,
  opticalFinish,
  customSurface,
  studioMood,
  stageStyle,
  cameraPreset,
  turntableActive,
  isRecordingClip,
  isOptimizing,
  optimizeProgress,
  zenMode,
  onClose,
  onSetActiveTab,
  onSelectTool,
  onUpdateBrush,
  onToggleSymmetry,
  onSetVisualMode,
  onToggleSlicer,
  onSetSlicerLayer,
  onUpdateWind,
  onToggleWind,
  onToggleWakeSlicer,
  onUpdateWakeSlicer,
  onToggleGhostCompare,
  onRunPolarSweep,
  onToggleChallenge,
  onToggleCaliper,
  onClearCaliper,
  onImportCadFile,
  onSetOpticalFinish,
  onUpdateCustomSurface,
  onResetCustomSurface,
  onSetStudioMood,
  onSetStageStyle,
  onSetCameraPreset,
  onToggleTurntable,
  onCaptureSnapshot,
  onRecordTurntableClip,
  onTriggerOptimize,
  onSetFlowMode,
  onToggleExploded,
  onToggleCompare,
  onExportSpecCard,
  onCopyShareLink,
  onExportObj,
  onExportGlb,
  onExportSvgRibs,
  onSetTestMedium,
  onToggleDrs,
  onSaveVaultSlot,
  onLoadVaultSlot,
  testMedium,
  drsOpen,
  lbmSolver,
  cpProfile,
  reynoldsLabel,
  machLabel,
  vaultSlots,
  onSliderDetent,
}: ControlWingProps) {
  const prefersReduced = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const slicerActive = slicer.enabled || visualMode === "slicer";
  const isSurfaceCustomized =
    customSurface.customColorEnabled ||
    Math.abs(customSurface.opacityMultiplier - 1) > 0.005 ||
    Math.abs(customSurface.glowMultiplier - 1) > 0.005 ||
    Math.abs(customSurface.frostMultiplier - 1) > 0.005;

  const deltaCd = baselineMetrics
    ? metrics.dragCoefficient - baselineMetrics.dragCoefficient
    : 0;
  const deltaLd = baselineMetrics
    ? metrics.liftToDragRatio - baselineMetrics.liftToDragRatio
    : 0;

  return (
    <AnimatePresence>
      {open && !zenMode && (
        <motion.aside
          key="control-drawer"
          role="dialog"
          initial={
            prefersReduced
              ? { opacity: 1 }
              : { opacity: 0, x: -24, filter: "blur(4px)" }
          }
          animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, x: -14, filter: "blur(2px)" }}
          transition={DRAWER_SPRING}
          className="fixed left-4 top-[72px] bottom-24 z-30 w-[min(296px,calc(100vw-32px))]"
          aria-label="HoloForge Studio Controls"
        >
          <SpotlightPanel className="atelier-drawer-shell flex h-full max-h-full flex-col overflow-hidden rounded-3xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2 shrink-0">
              <h2 className="font-sans text-[14px] font-semibold tracking-tight text-[var(--ink-primary)]">
                {activeTab === "sculpt"
                  ? "Sculpt & CAD"
                  : activeTab === "aero"
                    ? "Aero Lab"
                    : "Studio"}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="atelier-icon-btn h-7 w-7"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto stark-scroll px-4 pb-5 pt-1 space-y-3.5">
              {/* Clean 3-Tab Studio Workspace Switcher */}
              <LayoutGroup id="control-workspace-tabs">
                <div
                  role="tablist"
                  aria-label="Workspace Tabs"
                  className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess"
                >
                  {WORKSPACE_TABS.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onSetActiveTab(tab.id)}
                        className={`relative rounded-[9px] py-1.5 font-sans text-[11px] font-semibold tracking-tight whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                          active
                            ? "text-[var(--ink-primary)]"
                            : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="workspace-tab-carriage"
                            transition={STUDIO_SPRING}
                            className="absolute inset-0 rounded-[9px] titanium-carriage"
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>

        {/* ================= TAB 1: SCULPT & CAD ================= */}
        {activeTab === "sculpt" && (
          <div className="space-y-3.5">
            {/* Precision 6-Brush CAD Sculpting */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  CAD Brushes
                </h2>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={onToggleSymmetry}
                  title="Toggle X-Axis Mirror Symmetry (S)"
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    brush.symmetry
                      ? "border-[#8FA7C7]/55 bg-[#8FA7C7]/16 text-[#F2F5FA]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <FlipHorizontal2
                    className={`h-3 w-3 ${
                      brush.symmetry ? "text-[#DCE6F2]" : "text-[#647082]"
                    }`}
                  />
                  <span>Mirror {brush.symmetry ? "On" : "Off"}</span>
                </motion.button>
              </div>

              <LayoutGroup id="control-sculpt-tool">
                <div className="grid grid-cols-2 gap-1 rounded-xl p-1 titanium-recess">
                  {SCULPT_TOOLS.map((tool) => {
                    const active = brush.tool === tool.id && !caliper.enabled;
                    const Icon = TOOL_ICONS[tool.id];
                    return (
                      <motion.button
                        key={tool.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          if (caliper.enabled) onToggleCaliper();
                          onSelectTool(tool.id);
                        }}
                        title={tool.hint}
                        className={`relative overflow-hidden rounded-[9px] px-2.5 py-1.5 text-left font-sans text-[11px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#E59A3C] ${
                          active
                            ? "text-[#F2F5FA] font-semibold"
                            : "text-[#8A97AA] font-medium hover:text-[#DCE6F2]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="sculpt-tool-pill"
                            transition={STUDIO_SPRING}
                            className="absolute inset-0 rounded-[9px] titanium-carriage"
                          >
                            <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                          </motion.span>
                        )}
                        <div className="relative z-10 flex items-center gap-1.5">
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? "text-[#E59A3C]" : "text-[#647082]"
                            }`}
                          />
                          <span>{tool.label}</span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </LayoutGroup>

              <div className="space-y-2 pt-0.5">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Brush Radius
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                      {brush.radius.toFixed(2)}
                    </span>
                  </div>
                  <StudioSlider
                    min={0.12}
                    max={0.75}
                    step={0.01}
                    value={brush.radius}
                    onChange={(v) => onUpdateBrush({ radius: v })}
                    ariaLabel="Brush Radius"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Strength
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                      {Math.round(brush.strength * 100)}%
                    </span>
                  </div>
                  <StudioSlider
                    min={0.04}
                    max={0.32}
                    step={0.01}
                    value={brush.strength}
                    onChange={(v) => onUpdateBrush({ strength: v })}
                    ariaLabel="Brush Strength"
                  />
                </div>
              </div>
            </section>

            {/* 3D Laser Caliper Measurement */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Laser Caliper
                </h2>
                <button
                  type="button"
                  onClick={onToggleCaliper}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    caliper.enabled
                      ? "border-[#48D6FF]/55 bg-[#48D6FF]/15 text-[#E0F7FF]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Ruler
                    className={`h-3 w-3 ${
                      caliper.enabled ? "text-[#48D6FF]" : "text-[#647082]"
                    }`}
                  />
                  <span>{caliper.enabled ? "Measuring" : "Measure"}</span>
                </button>
              </div>

              {(caliper.enabled || caliper.distanceMm !== null) && (
                <div className="rounded-xl border border-white/[0.08] bg-[#07090D] p-2.5 space-y-1.5">
                  {caliper.distanceMm !== null && caliper.deltaMm ? (
                    <>
                      <div className="flex items-baseline justify-between">
                        <span className="font-sans text-[10px] uppercase tracking-[0.08em] text-[#7A8599]">
                          Span A → B
                        </span>
                        <span className="font-mono text-[14px] font-semibold text-[#48D6FF] tabular-nums">
                          {caliper.distanceMm.toFixed(1)}{" "}
                          <span className="text-[10px] text-[#7A8599]">mm</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#9AA6B8] tabular-nums">
                        <span>ΔX {caliper.deltaMm.width.toFixed(1)}</span>
                        <span>ΔY {caliper.deltaMm.height.toFixed(1)}</span>
                        <span>ΔZ {caliper.deltaMm.depth.toFixed(1)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="font-sans text-[10.5px] leading-snug text-[#8A97AA]">
                      {caliper.pointA
                        ? "Pin A locked. Click a second surface point for Pin B."
                        : "Left-click two points on the 3D hologram to measure exact mm."}
                    </p>
                  )}

                  {(caliper.pointA || caliper.pointB) && (
                    <button
                      type="button"
                      onClick={onClearCaliper}
                      className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] py-1 font-sans text-[10px] font-medium text-[#9AA6B8] hover:text-[#F8FAFC] transition"
                    >
                      Clear Pins
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Surface Inspection */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                Surface Inspection
              </h2>

              <LayoutGroup id="control-visual-mode">
                <div className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onSetVisualMode("hologram")}
                    className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                      visualMode === "hologram" && !slicerActive
                        ? "text-[#F2F5FA]"
                        : "text-[#8A97AA] hover:text-[#DCE6F2]"
                    }`}
                  >
                    {visualMode === "hologram" && !slicerActive && (
                      <motion.span
                        layoutId="visual-mode-pill"
                        transition={STUDIO_SPRING}
                        className="absolute inset-0 rounded-[9px] titanium-carriage"
                      >
                        <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#DCE6F2]" />
                      </motion.span>
                    )}
                    <Sparkles
                      className={`relative z-10 h-3.5 w-3.5 ${
                        visualMode === "hologram" && !slicerActive
                          ? "text-[#DCE6F2]"
                          : "text-[#647082]"
                      }`}
                    />
                    <span className="relative z-10">Holo</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onSetVisualMode("heatmap")}
                    title="Aero Pressure Heatmap (H)"
                    className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                      visualMode === "heatmap" && !slicerActive
                        ? "text-[#F2F5FA]"
                        : "text-[#8A97AA] hover:text-[#DCE6F2]"
                    }`}
                  >
                    {visualMode === "heatmap" && !slicerActive && (
                      <motion.span
                        layoutId="visual-mode-pill"
                        transition={STUDIO_SPRING}
                        className="absolute inset-0 rounded-[9px] titanium-carriage"
                      >
                        <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#E05252]" />
                      </motion.span>
                    )}
                    <Flame
                      className={`relative z-10 h-3.5 w-3.5 ${
                        visualMode === "heatmap" && !slicerActive
                          ? "text-[#E59A3C]"
                          : "text-[#647082]"
                      }`}
                    />
                    <span className="relative z-10">Thermal</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={onToggleSlicer}
                    title="Slicer Layer Preview (L)"
                    className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                      slicerActive
                        ? "text-[#F2F5FA]"
                        : "text-[#8A97AA] hover:text-[#DCE6F2]"
                    }`}
                  >
                    {slicerActive && (
                      <motion.span
                        layoutId="visual-mode-pill"
                        transition={STUDIO_SPRING}
                        className="absolute inset-0 rounded-[9px] titanium-carriage"
                      >
                        <span className="absolute inset-x-3 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                      </motion.span>
                    )}
                    <Layers
                      className={`relative z-10 h-3.5 w-3.5 ${
                        slicerActive ? "text-[#E59A3C]" : "text-[#647082]"
                      }`}
                    />
                    <span className="relative z-10">Slicer</span>
                  </motion.button>
                </div>
              </LayoutGroup>

              <AnimatePresence initial={false}>
                {slicerActive && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, y: -4 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -4 }}
                    transition={{ duration: 0.22, ease: STUDIO_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="pt-1.5">
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-sans font-medium text-[#9AA6B8]">
                          Layer Cut Height
                        </span>
                        <span className="font-mono font-semibold text-[#E59A3C] tabular-nums">
                          {slicer.layerPercent}%
                        </span>
                      </div>
                      <StudioSlider
                        min={0}
                        max={100}
                        step={1}
                        value={slicer.layerPercent}
                        onChange={onSetSlicerLayer}
                        ariaLabel="Slicer Layer Height"
                        accentColor="rgba(229, 154, 60, 0.92)"
                        ticks={[25, 50, 75]}
                        onDetent={onSliderDetent}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* Custom STL / OBJ CAD Importer */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".stl,.obj"
                className="hidden"
                onChange={(ev) => {
                  const file = ev.target.files?.[0];
                  if (file) {
                    onImportCadFile(file);
                    ev.target.value = "";
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.10] bg-[#0B0E14] px-3 py-2 font-sans text-[11px] font-medium text-[#DCE6F2] transition hover:border-[#E59A3C]/50 hover:text-[#F8FAFC]"
              >
                <Upload className="h-3.5 w-3.5 text-[#E59A3C]" />
                <span>Import .STL / .OBJ Mesh</span>
              </button>
              <p className="text-center font-sans text-[10px] text-[#7A8599]">
                {customModel
                  ? `Active: ${customModel.name} (${customModel.format.toUpperCase()})`
                  : "Or drag & drop any .STL / .OBJ onto the 3D stage"}
              </p>
            </section>
          </div>
        )}

        {/* ================= TAB 2: AERO LAB ================= */}
        {activeTab === "aero" && (
          <div className="space-y-3.5">
            {/* Wind Tunnel Controls */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Wind Tunnel
                </h2>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={onToggleWind}
                  title="Toggle Wind Tunnel (W)"
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-sans text-[11px] font-medium whitespace-nowrap transition ${
                    wind.enabled
                      ? "border-[#3EC98A]/50 bg-[#3EC98A]/14 text-[#DCFCE7]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Wind
                    className={`h-3 w-3 ${
                      wind.enabled ? "text-[#3EC98A]" : "text-[#647082]"
                    }`}
                  />
                  <span>{wind.enabled ? "Active" : "Standby"}</span>
                </motion.button>
              </div>

              <div className="space-y-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Airflow Velocity
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                      {wind.speedKmh}{" "}
                      <span className="text-[10px] text-[#647082]">km/h</span>
                    </span>
                  </div>
                  <StudioSlider
                    min={20}
                    max={300}
                    step={5}
                    value={wind.speedKmh}
                    onChange={(v) => onUpdateWind({ speedKmh: v })}
                    ariaLabel="Wind Speed"
                    accentColor={
                      wind.enabled ? "rgba(62, 201, 138, 0.9)" : undefined
                    }
                    ticks={[100, 150, 200, 250]}
                    onDetent={onSliderDetent}
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Angle of Attack
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                      {wind.angleOfAttackDeg > 0
                        ? `+${wind.angleOfAttackDeg}°`
                        : `${wind.angleOfAttackDeg}°`}
                    </span>
                  </div>
                  <StudioSlider
                    min={-20}
                    max={20}
                    step={1}
                    value={wind.angleOfAttackDeg}
                    onChange={(v) => onUpdateWind({ angleOfAttackDeg: v })}
                    ariaLabel="Angle of Attack"
                    ticks={
                      polarSweep
                        ? [-10, 0, polarSweep.optimalAoA, 10]
                        : [-10, 0, 10]
                    }
                    onDetent={onSliderDetent}
                  />
                </div>

                {/* Flow Streamline Visualization Mode */}
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-sans font-semibold uppercase tracking-[0.1em] text-[#7A8599]">
                      Flow Mode
                    </span>
                    <span className="font-mono text-[#9AA6B8] capitalize">
                      {flowMode}
                    </span>
                  </div>
                  <LayoutGroup id="wind-flow-mode">
                    <div
                      className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess"
                      role="group"
                      aria-label="Flow Visualization Mode"
                    >
                      {(
                        [
                          { id: "vapor", label: "Vapor" },
                          { id: "speed", label: "Speed" },
                          { id: "vortex", label: "Vortex" },
                        ] as const
                      ).map((mode) => {
                        const active = flowMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => onSetFlowMode(mode.id)}
                            className={`relative rounded-[8px] py-1 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                              active
                                ? "text-[#F2F5FA]"
                                : "text-[#8A97AA] hover:text-[#DCE6F2]"
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="flow-mode-pill"
                                transition={STUDIO_SPRING}
                                className="absolute inset-0 rounded-[8px] titanium-carriage"
                              >
                                <span className="absolute inset-x-2.5 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                              </motion.span>
                            )}
                            <span className="relative z-10">{mode.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                </div>

                <AnimatePresence initial={false}>
                  {wind.enabled && (
                    <motion.div
                      initial={{ opacity: 0, height: 0, y: -4 }}
                      animate={{ opacity: 1, height: "auto", y: 0 }}
                      exit={{ opacity: 0, height: 0, y: -4 }}
                      transition={{ duration: 0.24, ease: STUDIO_EASE }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2 border-t border-white/[0.07] pt-2">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-sans font-semibold uppercase tracking-[0.1em] text-[#7A8599]">
                            Smoke Rake
                          </span>
                          <span className="font-mono text-[#67B7E1]">
                            {wind.rakeMode === "vertical"
                              ? "Chord Sheet"
                              : wind.rakeMode === "grid"
                                ? "Full Matrix"
                                : "Tip Vortices"}
                          </span>
                        </div>

                        <LayoutGroup id="wind-rake-mode">
                          <div
                            className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess"
                            role="group"
                            aria-label="Smoke Rake Pattern"
                          >
                            {(
                              [
                                { id: "vertical", label: "Vertical" },
                                { id: "grid", label: "Grid" },
                                { id: "wingtip", label: "Wingtip" },
                              ] as const
                            ).map((mode) => {
                              const active = wind.rakeMode === mode.id;
                              return (
                                <motion.button
                                  key={mode.id}
                                  type="button"
                                  whileTap={{ scale: 0.96 }}
                                  onClick={() =>
                                    onUpdateWind({ rakeMode: mode.id })
                                  }
                                  className={`relative rounded-[8px] py-1 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                                    active
                                      ? "text-[#F2F5FA]"
                                      : "text-[#8A97AA] hover:text-[#DCE6F2]"
                                  }`}
                                >
                                  {active && (
                                    <motion.span
                                      layoutId="wind-rake-pill"
                                      transition={STUDIO_SPRING}
                                      className="absolute inset-0 rounded-[8px] titanium-carriage"
                                    >
                                      <span className="absolute inset-x-2.5 top-0 h-[1.5px] rounded-full bg-[#3EC98A]" />
                                    </motion.span>
                                  )}
                                  <span className="relative z-10">
                                    {mode.label}
                                  </span>
                                </motion.button>
                              );
                            })}
                          </div>
                        </LayoutGroup>

                        <div>
                          <div className="mb-1 flex items-center justify-between text-[11px]">
                            <span className="font-sans font-medium text-[#9AA6B8]">
                              Smoke Density
                            </span>
                            <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                              {Math.round(wind.smokeDensity * 100)}%
                            </span>
                          </div>
                          <StudioSlider
                            min={0.3}
                            max={1}
                            step={0.05}
                            value={wind.smokeDensity}
                            onChange={(v) => onUpdateWind({ smokeDensity: v })}
                            ariaLabel="Smoke Density"
                            accentColor="rgba(62, 201, 138, 0.9)"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </section>

            {/* Wake Cross-Section Slicer & Baseline Ghost Comparison */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                CFD Diagnostics
              </h2>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onToggleWakeSlicer}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    wakeSlicer.enabled
                      ? "border-[#3EC98A]/50 bg-[#3EC98A]/14 text-[#DCFCE7]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3 shrink-0" />
                  <span>Wake Slicer</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleGhostCompare}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    ghostCompare
                      ? "border-[#48C8F5]/55 bg-[#48C8F5]/14 text-[#E0F7FF]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Ghost className="h-3 w-3 shrink-0" />
                  <span>Ghost Mesh</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCompare}
                  title="Live split-screen compare (C)"
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    compareActive
                      ? "border-[#E59A3C]/55 bg-[#E59A3C]/14 text-[#FDE68A]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Columns2 className="h-3 w-3 shrink-0" />
                  <span>Compare (C)</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleExploded}
                  title="Explode outer shell from internal ribs (X)"
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    exploded
                      ? "border-[#E59A3C]/55 bg-[#E59A3C]/14 text-[#FDE68A]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>Explode (X)</span>
                </button>
              </div>

              {/* Active DRS Flap & Ambient Fluid Medium (Reynolds / Hydrofoil) */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7A8599]">
                    Test Medium
                  </span>
                  <button
                    type="button"
                    onClick={onToggleDrs}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[9.5px] font-medium transition ${
                      drsOpen
                        ? "border-[#E59A3C]/60 bg-[#E59A3C]/18 text-[#FDE68A]"
                        : "border-white/[0.10] bg-[#080A0E] text-[#8A97AA] hover:text-[#DCE6F2]"
                    }`}
                  >
                    {drsOpen ? "DRS OPEN" : "DRS CLOSED"}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {TEST_MEDIUMS.map((m) => {
                    const active = testMedium === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSetTestMedium(m.id)}
                        title={m.label}
                        className={`rounded-lg border px-2 py-1 font-mono text-[9.5px] transition ${
                          active
                            ? "border-[#E59A3C]/55 bg-[#161B24] text-[#F8FAFC]"
                            : "border-white/[0.07] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.16]"
                        }`}
                      >
                        {m.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live 2D D2Q9 LBM CFD Vorticity Canvas + Virtual Wake Probe FFT */}
              <CfdSliceCanvas
                solver={lbmSolver}
                active={open && activeTab === "aero"}
                speedKmh={wind.speedKmh}
                aoaDeg={wind.angleOfAttackDeg}
                drsOpen={drsOpen}
                reynoldsLabel={reynoldsLabel}
                machLabel={machLabel}
              />

              {/* Aerospace Chordwise Cp Pressure Distribution */}
              <PressureCurveChart samples={cpProfile} />

              {wakeSlicer.enabled && (
                <div className="pt-1">
                  <div className="mb-1 flex items-center justify-between text-[10.5px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Wake Station X
                    </span>
                    <span className="font-mono text-[#3EC98A] tabular-nums">
                      {wakeSlicer.station < -0.2
                        ? "Upstream"
                        : wakeSlicer.station < 0.25
                          ? "Mid-Chord"
                          : "Trailing Wake"}{" "}
                      ({wakeSlicer.station >= 0 ? "+" : ""}
                      {Math.round(wakeSlicer.station * 100)}%)
                    </span>
                  </div>
                  <StudioSlider
                    min={-1}
                    max={1}
                    step={0.05}
                    value={wakeSlicer.station}
                    onChange={(v) => onUpdateWakeSlicer({ station: v })}
                    ariaLabel="Wake Slicer Station"
                    accentColor="rgba(62, 201, 138, 0.92)"
                  />
                </div>
              )}

              {ghostCompare && baselineMetrics && (
                <div className="flex items-center justify-between rounded-xl border border-[#48C8F5]/25 bg-[#48C8F5]/[0.06] px-2.5 py-1.5 font-mono text-[10px] tabular-nums">
                  <span className="text-[#9AA6B8]">vs Base</span>
                  <span
                    className={
                      deltaCd <= 0 ? "text-[#3EC98A]" : "text-[#E05252]"
                    }
                  >
                    ΔCd {deltaCd >= 0 ? "+" : ""}
                    {deltaCd.toFixed(3)}
                  </span>
                  <span
                    className={
                      deltaLd >= 0 ? "text-[#3EC98A]" : "text-[#E59A3C]"
                    }
                  >
                    ΔL/D {deltaLd >= 0 ? "+" : ""}
                    {deltaLd.toFixed(2)}
                  </span>
                </div>
              )}
            </section>

            {/* Automated AoA Polar Curve Sweep */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  AoA Polar Curve
                </h2>
                <button
                  type="button"
                  onClick={onRunPolarSweep}
                  className="flex items-center gap-1 rounded-lg border border-[#E59A3C]/45 bg-[#E59A3C]/12 px-2 py-0.5 font-sans text-[10.5px] font-medium text-[#FDE68A] hover:border-[#E59A3C]/75 transition whitespace-nowrap"
                >
                  <Activity className="h-3 w-3 text-[#E59A3C]" />
                  <span>{polarSweep ? "Re-Sweep" : "Run Sweep"}</span>
                </button>
              </div>

              {polarSweep ? (
                <PolarCurveChart
                  sweep={polarSweep}
                  activeAoA={wind.angleOfAttackDeg}
                  onSelectAoA={(aoaDeg) =>
                    onUpdateWind({ angleOfAttackDeg: aoaDeg })
                  }
                />
              ) : (
                <p className="font-sans text-[10.5px] leading-snug text-[#7A8599]">
                  Sweep -5° to +15° AoA to chart optimal L/D efficiency & stall onset.
                </p>
              )}
            </section>

            {/* Open-Ended Aero Optimization Challenge */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Aero Challenge
                </h2>
                <button
                  type="button"
                  onClick={onToggleChallenge}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    challengeActive
                      ? "border-[#E59A3C]/55 bg-[#E59A3C]/14 text-[#FDE68A]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <Trophy className="h-3 w-3" />
                  <span>{challengeActive ? "Active" : "Enable"}</span>
                </button>
              </div>

              {challengeActive && challengeEval && (
                <div className="rounded-xl border border-white/[0.08] bg-[#07090D] p-2.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-sans text-[11px] font-semibold text-[#F1F5F9] truncate">
                        {challengeEval.target.title}
                      </div>
                      <p className="mt-0.5 font-sans text-[9.5px] leading-snug text-[#8A97AA]">
                        {challengeEval.target.brief}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] font-bold ${GRADE_STYLE[challengeEval.grade]}`}
                    >
                      {challengeEval.grade}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div>
                      <div className="flex justify-between font-mono text-[9.5px] text-[#9AA6B8]">
                        <span>Drag Target ≤ {challengeEval.target.targetCd.toFixed(2)}</span>
                        <span>{Math.round(challengeEval.cdProgress * 100)}%</span>
                      </div>
                      <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-[#3EC98A] transition-all duration-300"
                          style={{
                            width: `${Math.round(challengeEval.cdProgress * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-mono text-[9.5px] text-[#9AA6B8]">
                        <span>L/D Efficiency</span>
                        <span>{Math.round(challengeEval.ldProgress * 100)}%</span>
                      </div>
                      <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-[#E59A3C] transition-all duration-300"
                          style={{
                            width: `${Math.round(challengeEval.ldProgress * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-0.5 font-mono text-[9.5px]">
                      <span className="text-[#7A8599]">
                        Stability ≥ {challengeEval.target.minStability}%
                      </span>
                      <span
                        className={
                          challengeEval.stabilityMet
                            ? "text-[#3EC98A]"
                            : "text-[#E05252]"
                        }
                      >
                        {challengeEval.stabilityMet ? "PASS" : "LOW"}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Auto-Streamline Calibrated Solver Action */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.012 }}
              whileTap={{ scale: 0.975 }}
              onClick={onTriggerOptimize}
              disabled={isOptimizing}
              title="Auto-Streamline (Space)"
              className="relative w-full overflow-hidden rounded-xl border border-[#E59A3C]/45 bg-gradient-to-b from-[#E59A3C]/18 to-[#E59A3C]/08 px-3 py-2.5 font-display text-[12px] font-semibold tracking-tight text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,226,184,0.22),0_10px_24px_-12px_rgba(229,154,60,0.3)] transition hover:border-[#E59A3C]/75 hover:from-[#E59A3C]/24 disabled:cursor-wait"
            >
              {!isOptimizing && (
                <span
                  className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#FDE6C4]/18 to-transparent studio-shimmer-bar"
                  aria-hidden="true"
                />
              )}
              {isOptimizing && (
                <span
                  className="absolute inset-y-0 left-0 bg-[#E59A3C]/32 transition-all duration-75"
                  style={{ width: `${Math.round(optimizeProgress * 100)}%` }}
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-2 whitespace-nowrap">
                <Zap className="h-3.5 w-3.5 text-[#E59A3C]" />
                <span>
                  {isOptimizing
                    ? `Streamlining ${Math.round(optimizeProgress * 100)}%`
                    : "Auto-Streamline"}
                </span>
              </span>
            </motion.button>
          </div>
        )}

        {/* ================= TAB 3: STUDIO & MATERIALS ================= */}
        {activeTab === "studio" && (
          <div className="space-y-3.5">
            {/* 10 Bespoke Optical PBR Material Finishes */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Optical Material
                </h2>
                <span className="font-mono text-[9.5px] text-[#8A97AA]">
                  10 PBR
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {OPTICAL_FINISHES.map((finish) => {
                  const active =
                    opticalFinish === finish.id &&
                    !customSurface.customColorEnabled;
                  const baseSelected = opticalFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      onClick={() => onSetOpticalFinish(finish.id)}
                      title={`${finish.label} — ${finish.hint}`}
                      className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition ${
                        active
                          ? "border-[#E59A3C]/65 bg-[#161B24] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,228,186,0.16)]"
                          : baseSelected
                            ? "border-[#E59A3C]/35 bg-[#12161E] text-[#E2E8F0]"
                            : "border-white/[0.07] bg-[#080A0E] text-[#9AA6B8] hover:border-white/[0.16] hover:text-[#E2E8F0]"
                      }`}
                    >
                      <span
                        className="h-[18px] w-[18px] shrink-0 rounded-full border border-white/25 shadow-[inset_0_-2px_4px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.5)]"
                        style={{
                          borderRadius: "9999px",
                          background: `radial-gradient(circle at 30% 26%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.12) 28%, rgba(0,0,0,0) 58%), ${finish.swatch}`,
                        }}
                      />
                      <span className="min-w-0 flex-1 font-sans text-[10.5px] font-semibold leading-tight truncate">
                        {finish.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Live Surface Customizer (Color Pickers + Tint Chips + Glass/Glow/Frost) */}
            <section className="space-y-2.5 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Surface Customizer
                </h2>
                {isSurfaceCustomized && (
                  <button
                    type="button"
                    onClick={onResetCustomSurface}
                    title="Reset custom colors and optical sliders"
                    className="flex items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.04] px-1.5 py-0.5 font-sans text-[9.5px] font-medium text-[#CBD5E1] hover:border-[#E59A3C]/50 hover:text-[#F8FAFC] transition"
                  >
                    <RotateCcw className="h-2.5 w-2.5 text-[#E59A3C]" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Dual Live Color Pickers */}
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.09] bg-[#080A0E] px-2 py-1.5 transition hover:border-white/[0.20]">
                  <span
                    className="relative h-4 w-4 shrink-0 overflow-hidden rounded-md border border-white/30 shadow-inner"
                    style={{ background: customSurface.baseTintHex }}
                  >
                    <input
                      type="color"
                      aria-label="Hologram Base Tint Color"
                      value={customSurface.baseTintHex}
                      onChange={(e) =>
                        onUpdateCustomSurface({
                          customColorEnabled: true,
                          baseTintHex: e.target.value,
                        })
                      }
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-sans text-[10px] font-medium text-[#DCE6F2] leading-tight">
                      Base Tint
                    </div>
                    <div className="font-mono text-[8.5px] uppercase text-[#7A8599] leading-tight">
                      {customSurface.baseTintHex}
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.09] bg-[#080A0E] px-2 py-1.5 transition hover:border-white/[0.20]">
                  <span
                    className="relative h-4 w-4 shrink-0 overflow-hidden rounded-md border border-white/30 shadow-inner"
                    style={{ background: customSurface.rimAccentHex }}
                  >
                    <input
                      type="color"
                      aria-label="Hologram Rim Accent Color"
                      value={customSurface.rimAccentHex}
                      onChange={(e) =>
                        onUpdateCustomSurface({
                          customColorEnabled: true,
                          rimAccentHex: e.target.value,
                        })
                      }
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-sans text-[10px] font-medium text-[#DCE6F2] leading-tight">
                      Rim Glow
                    </div>
                    <div className="font-mono text-[8.5px] uppercase text-[#7A8599] leading-tight">
                      {customSurface.rimAccentHex}
                    </div>
                  </div>
                </label>
              </div>

              {/* 6 Quick Curated Tint Chips */}
              <div className="grid grid-cols-6 gap-1">
                {CUSTOM_TINT_CHIPS.map((chip) => {
                  const chipActive =
                    customSurface.customColorEnabled &&
                    customSurface.baseTintHex.toLowerCase() ===
                      chip.baseHex.toLowerCase();
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      title={`Apply ${chip.label} live tint`}
                      aria-label={`Apply ${chip.label} tint`}
                      onClick={() =>
                        onUpdateCustomSurface({
                          customColorEnabled: true,
                          baseTintHex: chip.baseHex,
                          rimAccentHex: chip.rimHex,
                        })
                      }
                      className={`h-5 rounded-lg border transition ${
                        chipActive
                          ? "border-[#F8FAFC] scale-[1.04]"
                          : "border-white/20 hover:border-white/55"
                      }`}
                      style={{
                        background: `linear-gradient(135deg, ${chip.baseHex}, ${chip.rimHex})`,
                      }}
                    />
                  );
                })}
              </div>

              {/* Glass Opacity, Rim Glow & Surface Frost Sliders */}
              <div className="space-y-2 pt-0.5">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10.5px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Glass Opacity
                    </span>
                    <span className="font-mono text-[10.5px] font-medium text-[#F2F5FA] tabular-nums">
                      {Math.round(customSurface.opacityMultiplier * 100)}%
                    </span>
                  </div>
                  <StudioSlider
                    min={0.35}
                    max={1.45}
                    step={0.05}
                    value={customSurface.opacityMultiplier}
                    onChange={(v) =>
                      onUpdateCustomSurface({ opacityMultiplier: v })
                    }
                    ariaLabel="Glass Opacity"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[10.5px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Rim Glow
                    </span>
                    <span className="font-mono text-[10.5px] font-medium text-[#F2F5FA] tabular-nums">
                      {Math.round(customSurface.glowMultiplier * 100)}%
                    </span>
                  </div>
                  <StudioSlider
                    min={0.3}
                    max={1.8}
                    step={0.05}
                    value={customSurface.glowMultiplier}
                    onChange={(v) =>
                      onUpdateCustomSurface({ glowMultiplier: v })
                    }
                    ariaLabel="Rim Glow Intensity"
                    accentColor="rgba(229, 154, 60, 0.92)"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[10.5px]">
                    <span className="font-sans font-medium text-[#9AA6B8]">
                      Surface Frost
                    </span>
                    <span className="font-mono text-[10.5px] font-medium text-[#F2F5FA] tabular-nums">
                      {Math.round(customSurface.frostMultiplier * 100)}%
                    </span>
                  </div>
                  <StudioSlider
                    min={0}
                    max={1.6}
                    step={0.05}
                    value={customSurface.frostMultiplier}
                    onChange={(v) =>
                      onUpdateCustomSurface({ frostMultiplier: v })
                    }
                    ariaLabel="Surface Frost"
                  />
                </div>
              </div>
            </section>

            {/* 7 HDR Studio Lighting Worlds */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Studio World
                </h2>
                <Sun className="h-3.5 w-3.5 text-[#E59A3C]" />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {STUDIO_MOODS.map((mood, idx) => {
                  const active = studioMood === mood.id;
                  const isSpanFull =
                    STUDIO_MOODS.length % 2 === 1 &&
                    idx === STUDIO_MOODS.length - 1;
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      onClick={() => onSetStudioMood(mood.id)}
                      title={`${mood.label} — ${mood.hint}`}
                      className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition ${
                        isSpanFull ? "col-span-2" : ""
                      } ${
                        active
                          ? "border-[#E59A3C]/60 bg-[#171C26] text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                          : "border-white/[0.07] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.16] hover:text-[#DCE6F2]"
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25 shadow-[inset_0_-1.5px_3px_rgba(0,0,0,0.45)]"
                        style={{
                          background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 50%), ${mood.swatch}`,
                        }}
                      />
                      <span className="font-sans text-[10.5px] font-medium truncate">
                        {isSpanFull ? mood.label : mood.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3 Switchable Projector Stage Architectures */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Stage Design
                </h2>
                <span className="font-mono text-[9.5px] text-[#8A97AA]">
                  Base Rig
                </span>
              </div>

              <LayoutGroup id="studio-stage-style">
                <div
                  className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess"
                  role="group"
                  aria-label="Projector Stage Design"
                >
                  {STAGE_STYLES.map((style) => {
                    const active = stageStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => onSetStageStyle(style.id)}
                        title={style.hint}
                        className={`relative rounded-[8px] py-1.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                          active
                            ? "text-[#F8FAFC]"
                            : "text-[#8A97AA] hover:text-[#DCE6F2]"
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="stage-style-pill"
                            transition={STUDIO_SPRING}
                            className="absolute inset-0 rounded-[8px] titanium-carriage"
                          >
                            <span className="absolute inset-x-2.5 top-0 h-[1.5px] rounded-full bg-[#E59A3C]" />
                          </motion.span>
                        )}
                        <span className="relative z-10">{style.label}</span>
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
            </section>

            {/* Cinema Camera Presets & Turntable */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Cinema Camera
                </h2>
                <button
                  type="button"
                  onClick={onToggleTurntable}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                    turntableActive
                      ? "border-[#E59A3C]/55 bg-[#E59A3C]/16 text-[#FDE68A]"
                      : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                  }`}
                >
                  <RotateCw
                    className={`h-3 w-3 ${turntableActive ? "animate-spin" : ""}`}
                  />
                  <span>Turntable</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {CAMERA_PRESETS.map((cam) => {
                  const active = cameraPreset === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSetCameraPreset(cam.id)}
                      title={cam.hint}
                      className={`rounded-xl border px-2.5 py-1.5 text-left font-sans text-[10.5px] font-medium whitespace-nowrap transition ${
                        active
                          ? "border-[#E59A3C]/50 bg-[#151922] text-[#F8FAFC]"
                          : "border-white/[0.08] bg-[#080A0E] text-[#8A97AA] hover:border-white/[0.18] hover:text-[#DCE6F2]"
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Studio HD Capture & 5s Turntable Showreel */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                Studio Capture
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onCaptureSnapshot}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0C1018] px-2.5 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] hover:border-[#E59A3C]/55 hover:text-[#F8FAFC] transition whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5 text-[#E59A3C]" />
                  <span>HD Photo</span>
                </button>

                <button
                  type="button"
                  disabled={isRecordingClip}
                  onClick={onRecordTurntableClip}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E59A3C]/40 bg-[#E59A3C]/12 px-2.5 py-2 font-sans text-[11px] font-medium text-[#FDE68A] hover:border-[#E59A3C]/70 transition whitespace-nowrap disabled:opacity-60"
                >
                  <Video className="h-3.5 w-3.5 text-[#E59A3C]" />
                  <span>{isRecordingClip ? "Rec 5s…" : "5s Reel"}</span>
                </button>

                <button
                  type="button"
                  onClick={onExportSpecCard}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0C1018] px-2.5 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] hover:border-[#E59A3C]/55 hover:text-[#F8FAFC] transition whitespace-nowrap"
                >
                  <FileImage className="h-3.5 w-3.5 text-[#E59A3C]" />
                  <span>Spec Card</span>
                </button>

                <button
                  type="button"
                  onClick={onCopyShareLink}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0C1018] px-2.5 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] hover:border-[#E59A3C]/55 hover:text-[#F8FAFC] transition whitespace-nowrap"
                >
                  <Link2 className="h-3.5 w-3.5 text-[#E59A3C]" />
                  <span>Copy Link</span>
                </button>

                <button
                  type="button"
                  onClick={onExportGlb}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0C1018] px-2.5 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] hover:border-[#E59A3C]/55 hover:text-[#F8FAFC] transition whitespace-nowrap"
                >
                  <span>GLB 3D</span>
                </button>

                <button
                  type="button"
                  onClick={onExportObj}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#0C1018] px-2.5 py-2 font-sans text-[11px] font-medium text-[#E2E8F0] hover:border-[#E59A3C]/55 hover:text-[#F8FAFC] transition whitespace-nowrap"
                >
                  <span>OBJ Mesh</span>
                </button>

                <button
                  type="button"
                  onClick={onExportSvgRibs}
                  className="col-span-2 flex items-center justify-center gap-1.5 rounded-xl border border-[#E59A3C]/35 bg-[#E59A3C]/10 px-2.5 py-2 font-sans text-[11px] font-medium text-[#FDE68A] hover:border-[#E59A3C]/65 transition whitespace-nowrap"
                >
                  <span>Laser-Cut Rib Sheet (SVG)</span>
                </button>
              </div>
            </section>

            {/* Local IndexedDB Design Vault Slots (A / B / C) */}
            <section className="space-y-2 border-t border-white/[0.075] pt-3">
              <div className="flex items-center justify-between">
                <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
                  Design Vault
                </h2>
                <span className="font-mono text-[9.5px] text-[#8A97AA]">
                  Local A/B/C
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["A", "B", "C"] as const).map((slot) => {
                  const entry = vaultSlots[slot];
                  return (
                    <div
                      key={slot}
                      className="rounded-xl border border-white/[0.08] bg-[#080A0E] p-1.5 space-y-1 text-center"
                    >
                      <div className="font-mono text-[10px] font-semibold text-[#F8FAFC]">
                        Slot {slot}
                      </div>
                      <div className="font-mono text-[9px] text-[#8A97AA] tabular-nums">
                        {entry ? `${entry.liftToDrag.toFixed(2)} L/D` : "Empty"}
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onSaveVaultSlot(slot)}
                          className="flex-1 rounded bg-white/[0.08] py-0.5 font-sans text-[9px] font-medium text-[#DCE6F2] hover:bg-[#E59A3C]/25"
                        >
                          Save
                        </button>
                        {entry && (
                          <button
                            type="button"
                            onClick={() => onLoadVaultSlot(slot)}
                            className="flex-1 rounded bg-[#E59A3C]/20 py-0.5 font-sans text-[9px] font-medium text-[#FDE68A] hover:bg-[#E59A3C]/35"
                          >
                            Load
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
            </div>
          </SpotlightPanel>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
