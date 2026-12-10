import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  CircleDot,
  Flame,
  FlipHorizontal2,
  Layers,
  MoveUpRight,
  Scissors,
  Sparkles,
  Waves,
  Wind,
  Zap,
} from "lucide-react";
import { SCULPT_TOOLS } from "../constants";
import type {
  BrushSettings,
  SculptTool,
  SlicerSettings,
  VisualMode,
  WindSettings,
} from "../types";
import {
  SpotlightPanel,
  STUDIO_EASE,
  STUDIO_SPRING,
  StudioSlider,
  ZEN_SPRING,
} from "./ui/StudioPrimitives";

interface ControlWingProps {
  brush: BrushSettings;
  visualMode: VisualMode;
  wind: WindSettings;
  slicer: SlicerSettings;
  isOptimizing: boolean;
  optimizeProgress: number;
  zenMode: boolean;
  onSelectTool: (tool: SculptTool) => void;
  onUpdateBrush: (patch: Partial<BrushSettings>) => void;
  onToggleSymmetry: () => void;
  onSetVisualMode: (mode: VisualMode) => void;
  onToggleSlicer: () => void;
  onSetSlicerLayer: (percent: number) => void;
  onUpdateWind: (patch: Partial<WindSettings>) => void;
  onToggleWind: () => void;
  onTriggerOptimize: () => void;
}

const TOOL_ICONS: Record<SculptTool, typeof MoveUpRight> = {
  pull: MoveUpRight,
  carve: Scissors,
  inflate: CircleDot,
  smooth: Waves,
};

export function ControlWing({
  brush,
  visualMode,
  wind,
  slicer,
  isOptimizing,
  optimizeProgress,
  zenMode,
  onSelectTool,
  onUpdateBrush,
  onToggleSymmetry,
  onSetVisualMode,
  onToggleSlicer,
  onSetSlicerLayer,
  onUpdateWind,
  onToggleWind,
  onTriggerOptimize,
}: ControlWingProps) {
  const prefersReduced = useReducedMotion();
  const slicerActive = slicer.enabled || visualMode === "slicer";

  return (
    <motion.aside
      initial={prefersReduced ? false : { x: -28, opacity: 0, scale: 0.985 }}
      animate={
        zenMode
          ? { x: -292, opacity: 0, scale: 0.985, pointerEvents: "none" as const }
          : { x: 0, opacity: 1, scale: 1, pointerEvents: "auto" as const }
      }
      transition={
        zenMode
          ? ZEN_SPRING
          : { duration: 0.52, delay: 0.12, ease: STUDIO_EASE }
      }
      className="fixed left-3 top-[68px] z-20 w-[248px] 2xl:w-[268px]"
      aria-label="Sculpt and Wind Controls"
    >
      <SpotlightPanel className="max-h-[calc(100vh-124px)] overflow-y-auto stark-scroll rounded-2xl p-4 space-y-4">
        {/* Section 1: Sculpting */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
              Sculpting
            </h2>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onToggleSymmetry}
              title="Toggle X-Axis Mirror Symmetry (S)"
              className={`flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-sans text-[11px] font-medium whitespace-nowrap transition ${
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
            <div className="grid grid-cols-2 gap-1.5 rounded-xl p-1 titanium-recess">
              {SCULPT_TOOLS.map((tool) => {
                const active = brush.tool === tool.id;
                const Icon = TOOL_ICONS[tool.id];
                return (
                  <motion.button
                    key={tool.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => onSelectTool(tool.id)}
                    title={tool.hint}
                    className={`relative overflow-hidden rounded-[9px] px-2.5 py-2 text-left font-sans text-[11.5px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#E59A3C] ${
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

          <div className="space-y-2.5 pt-0.5">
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

        {/* Section 2: Surface Inspection */}
        <section className="space-y-2.5 border-t border-white/[0.075] pt-3.5">
          <h2 className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D2DAE6]">
            Surface Inspection
          </h2>

          <LayoutGroup id="control-visual-mode">
            <div className="grid grid-cols-3 gap-1 rounded-xl p-1 titanium-recess">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onSetVisualMode("hologram")}
                className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[11px] font-medium whitespace-nowrap transition-colors ${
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
                className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[11px] font-medium whitespace-nowrap transition-colors ${
                  visualMode === "heatmap"
                    ? "text-[#F2F5FA]"
                    : "text-[#8A97AA] hover:text-[#DCE6F2]"
                }`}
              >
                {visualMode === "heatmap" && (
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
                    visualMode === "heatmap"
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
                className={`relative flex flex-col items-center gap-0.5 rounded-[9px] py-1.5 font-sans text-[11px] font-medium whitespace-nowrap transition-colors ${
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
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Section 3: Wind Tunnel */}
        <section className="space-y-2.5 border-t border-white/[0.075] pt-3.5">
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
              {wind.enabled && (
                <span className="flex items-end gap-[1.5px] h-2.5 ml-0.5" aria-hidden="true">
                  <span className="voice-bar w-[1.5px] h-full bg-[#3EC98A] rounded-full" />
                  <span
                    className="voice-bar w-[1.5px] h-full bg-[#3EC98A] rounded-full"
                    style={{ animationDelay: "0.22s" }}
                  />
                </span>
              )}
            </motion.button>
          </div>

          <div className="space-y-2.5 pt-0.5">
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
              />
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
                  <div className="space-y-2.5 border-t border-white/[0.07] pt-2.5">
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
                              onClick={() => onUpdateWind({ rakeMode: mode.id })}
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
                              <span className="relative z-10">{mode.label}</span>
                            </motion.button>
                          );
                        })}
                      </div>
                    </LayoutGroup>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-sans font-medium text-[#9AA6B8]">
                          Rake Sweep
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#F2F5FA] tabular-nums">
                          {Math.abs(wind.rakeOffset) < 0.02
                            ? "Center"
                            : `${wind.rakeOffset > 0 ? "+" : ""}${Math.round(wind.rakeOffset * 100)}%`}
                        </span>
                      </div>
                      <StudioSlider
                        min={-1}
                        max={1}
                        step={0.05}
                        value={wind.rakeOffset}
                        onChange={(v) => onUpdateWind({ rakeOffset: v })}
                        ariaLabel="Smoke Rake Sweep"
                        accentColor="rgba(103, 183, 225, 0.9)"
                      />
                    </div>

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
      </SpotlightPanel>
    </motion.aside>
  );
}
