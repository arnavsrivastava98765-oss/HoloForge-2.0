import { useCallback, useEffect, useState, type DragEvent } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { Eye, Hand, MousePointer2, Upload } from "lucide-react";
import { BiometricPip } from "./components/BiometricPip";
import { BottomBar } from "./components/BottomBar";
import { CommandPalette } from "./components/CommandPalette";
import { CompareSlider } from "./components/CompareSlider";
import { ControlWing } from "./components/ControlWing";
import { HudOverlays } from "./components/HudOverlays";
import { TelemetryWing } from "./components/TelemetryWing";
import { TopBar } from "./components/TopBar";
import { CinematicIntro } from "./components/ui/CinematicIntro";
import { STUDIO_EASE, ZEN_SPRING } from "./components/ui/StudioPrimitives";
import { useHoloForge } from "./hooks/useHoloForge";
import type { ControlTab } from "./types";

interface HoloStudioProps {
  showIntro: boolean;
  onReplayIntro: () => void;
}

function HoloStudio({ showIntro, onReplayIntro }: HoloStudioProps) {
  const { viewportRef, videoRef, pipCanvasRef, state, actions } = useHoloForge();
  const [zenMode, setZenMode] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ControlTab | null>(null);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);
  const [dragHover, setDragHover] = useState(false);

  // Suspend WebGL whenever Replay Intro covers the viewport
  useEffect(() => {
    actions.setRenderingPaused(showIntro);
  }, [actions, showIntro]);

  // Cmd/Ctrl+K opens Spotlight palette; Escape closes open overlays instantly
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setActiveDrawer(null);
        setTelemetryOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleReplayIntro = useCallback((): void => {
    setZenMode(false);
    setActiveDrawer(null);
    setTelemetryOpen(false);
    onReplayIntro();
  }, [onReplayIntro]);

  const handleToggleZen = useCallback((): void => {
    setZenMode((prev) => {
      if (!prev) {
        setActiveDrawer(null);
        setTelemetryOpen(false);
      }
      return !prev;
    });
  }, []);

  const handleToggleDrawer = useCallback(
    (tab: ControlTab): void => {
      setActiveDrawer((prev) => {
        if (prev === tab) return null;
        actions.setActiveTab(tab);
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
          setTelemetryOpen(false);
        }
        return tab;
      });
    },
    [actions],
  );

  const handleToggleTelemetry = useCallback((): void => {
    setTelemetryOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
        setActiveDrawer(null);
      }
      return next;
    });
  }, []);

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      event.preventDefault();
      if (!dragHover) setDragHover(true);
    },
    [dragHover],
  );

  const handleDragLeave = useCallback((event: DragEvent<HTMLElement>): void => {
    if (event.currentTarget === event.target) {
      setDragHover(false);
    }
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLElement>): void => {
      event.preventDefault();
      setDragHover(false);
      const file = event.dataTransfer.files?.[0];
      if (file) {
        void actions.importCadFile(file);
      }
    },
    [actions],
  );

  const voiceListening =
    state.voiceStatus === "listening" || state.voiceStatus === "starting";

  return (
      <main
        data-state={showIntro ? "intro" : "studio"}
        data-zen={zenMode ? "true" : "false"}
        data-finish={state.opticalFinish}
        data-mood={state.studioMood}
        data-stage={state.stageStyle}
        data-theme="dark"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative h-screen w-screen overflow-hidden select-none"
        style={{
          backgroundColor: "var(--surface-canvas)",
          color: "var(--ink-primary)",
        }}
      >
        {/* Full-viewport 3D WebGL Wind Tunnel */}
        <div
          ref={viewportRef}
          onPointerDown={() => {
            if (hintVisible) setHintVisible(false);
          }}
          className="absolute inset-0 z-0 cursor-crosshair touch-none"
          aria-label="HoloForge 3D Viewport"
        />

        {/* Delicate edge scrim melting viewport cleanly into frame */}
        <div
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{ background: "var(--scrim-vignette)" }}
          aria-hidden="true"
        />

        {/* Keep Vision PiP DOM mounted so MediaPipe boots cleanly on demand */}
        <div
          className={
            showIntro
              ? "pointer-events-none opacity-0"
              : "transition-opacity duration-300 opacity-100"
          }
          aria-hidden={showIntro}
        >
          <BiometricPip
            videoRef={videoRef}
            canvasRef={pipCanvasRef}
            visible={state.pipVisible}
            interactionMode={state.interactionMode}
            trackerStatus={state.trackerStatus}
            trackerMessage={state.trackerMessage}
            activeHands={state.activeHands}
            readout={state.gestureReadout}
            zenMode={zenMode}
            onToggleVisible={actions.togglePip}
            onSwitchToMouse={() => void actions.setInteractionMode("mouse")}
            onSwitchToHand={() => void actions.setInteractionMode("hand")}
          />
        </div>

        {/* Minimal Open-Air Atelier Chrome */}
        {!showIntro && (
          <>
            <AnimatePresence>
              {zenMode && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={ZEN_SPRING}
                  whileTap={{ scale: 0.96 }}
                  onClick={handleToggleZen}
                  aria-label="Show studio controls"
                  className="pointer-events-auto fixed top-4 right-5 z-40 inline-flex items-center gap-2 rounded-full pl-3 pr-3.5 py-1.5 font-sans text-[12px] font-medium text-[var(--ink-primary)] atelier-dock"
                >
                  <Eye className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                  <span>Show UI</span>
                </motion.button>
              )}
            </AnimatePresence>

            <TopBar
              preset={state.preset}
              customModel={state.customModel}
              interactionMode={state.interactionMode}
              fps={state.fps}
              rendererStatus={state.rendererStatus}
              canUndo={state.canUndo}
              canRedo={state.canRedo}
              muted={state.muted}
              isFullscreen={state.isFullscreen}
              voiceSupported={state.voiceSupported}
              voiceStatus={state.voiceStatus}
              zenMode={zenMode}
              drawerOpen={activeDrawer !== null}
              onSelectPreset={actions.selectPreset}
              onImportCadFile={(file) => void actions.importCadFile(file)}
              onSetInteractionMode={(mode) =>
                void actions.setInteractionMode(mode)
              }
              onUndo={actions.undo}
              onRedo={actions.redo}
              onReset={actions.resetMesh}
              onToggleVoice={actions.toggleVoice}
              onToggleMute={actions.toggleMute}
              onToggleFullscreen={() => void actions.toggleFullscreen()}
              onExportStl={actions.exportStl}
              onReplayIntro={handleReplayIntro}
              onOpenPalette={() => setPaletteOpen(true)}
            />

            {/* Live Split-Screen Before/After Compare Wipe */}
            <CompareSlider
              active={state.compareActive && !zenMode}
              split01={state.compareSplit}
              metrics={state.metrics}
              baselineMetrics={state.baselineMetrics}
              onSplitChange={actions.setCompareSplit}
              onClose={actions.toggleCompare}
            />

            {/* Single On-Demand Left Drawer (Sculpt / Aero / Studio) */}
            <ControlWing
              open={activeDrawer !== null}
              activeTab={activeDrawer ?? state.activeTab}
              brush={state.brush}
              visualMode={state.visualMode}
              wind={state.wind}
              flowMode={state.flowMode}
              exploded={state.exploded}
              compareActive={state.compareActive}
              slicer={state.slicer}
              wakeSlicer={state.wakeSlicer}
              ghostCompare={state.ghostCompare}
              baselineMetrics={state.baselineMetrics}
              metrics={state.metrics}
              polarSweep={state.polarSweep}
              challengeActive={state.challengeActive}
              challengeEval={state.challengeEval}
              caliper={state.caliper}
              customModel={state.customModel}
              opticalFinish={state.opticalFinish}
              customSurface={state.customSurface}
              studioMood={state.studioMood}
              stageStyle={state.stageStyle}
              cameraPreset={state.cameraPreset}
              turntableActive={state.turntableActive}
              isRecordingClip={state.isRecordingClip}
              isOptimizing={state.isOptimizing}
              optimizeProgress={state.optimizeProgress}
              zenMode={zenMode}
              onClose={() => setActiveDrawer(null)}
              onSetActiveTab={(tab) => {
                actions.setActiveTab(tab);
                setActiveDrawer(tab);
              }}
              onSelectTool={actions.setTool}
              onUpdateBrush={actions.updateBrush}
              onToggleSymmetry={actions.toggleSymmetry}
              onSetVisualMode={actions.setVisualMode}
              onToggleSlicer={actions.toggleSlicer}
              onSetSlicerLayer={actions.setSlicerLayer}
              onUpdateWind={actions.updateWind}
              onToggleWind={actions.toggleWind}
              onToggleWakeSlicer={actions.toggleWakeSlicer}
              onUpdateWakeSlicer={actions.updateWakeSlicer}
              onToggleGhostCompare={actions.toggleGhostCompare}
              onRunPolarSweep={actions.runPolarSweep}
              onToggleChallenge={actions.toggleChallenge}
              onToggleCaliper={actions.toggleCaliper}
              onClearCaliper={actions.clearCaliper}
              onImportCadFile={(file) => void actions.importCadFile(file)}
              onSetOpticalFinish={actions.setOpticalFinish}
              onUpdateCustomSurface={actions.updateCustomSurface}
              onResetCustomSurface={actions.resetCustomSurface}
              onSetStudioMood={actions.setStudioMood}
              onSetStageStyle={actions.setStageStyle}
              onSetCameraPreset={actions.setCameraPreset}
              onToggleTurntable={actions.toggleTurntable}
              onCaptureSnapshot={actions.captureSnapshot}
              onRecordTurntableClip={() => void actions.recordTurntableClip()}
              onTriggerOptimize={actions.triggerOptimize}
              onSetFlowMode={actions.setFlowMode}
              onToggleExploded={actions.toggleExploded}
              onToggleCompare={actions.toggleCompare}
              onExportSpecCard={() => void actions.exportSpecCard()}
              onCopyShareLink={() => void actions.copyShareLink()}
              onExportObj={actions.exportObj}
              onExportGlb={() => void actions.exportGlb()}
              onExportSvgRibs={actions.exportSvgRibs}
              onSetTestMedium={actions.setTestMedium}
              onToggleDrs={actions.toggleDrs}
              onSaveVaultSlot={(slot) => void actions.saveToVaultSlot(slot)}
              onLoadVaultSlot={actions.loadFromVaultSlot}
              testMedium={state.testMedium}
              drsOpen={state.drsOpen}
              lbmSolver={state.lbmSolver}
              cpProfile={state.cpProfile}
              reynoldsLabel={`Re ${(state.diagnostics.reynolds / 1000).toFixed(0)}k`}
              machLabel={`M ${state.diagnostics.mach.toFixed(2)}`}
              vaultSlots={state.vaultSlots}
              onSliderDetent={actions.playSliderDetent}
            />

            {/* Bare Open-Air Lower-Left Readout + On-Demand Right Drawer */}
            <TelemetryWing
              preset={state.preset}
              customModel={state.customModel}
              ghostCompare={state.ghostCompare}
              baselineMetrics={state.baselineMetrics}
              challengeEval={state.challengeEval}
              metrics={state.metrics}
              dynamics={state.dynamics}
              sparkline={state.sparkline}
              brushHit={state.brushHit}
              visualMode={state.visualMode}
              windEnabled={state.wind.enabled}
              aoaDeg={state.wind.angleOfAttackDeg}
              expanded={telemetryOpen}
              hiddenByDrawer={activeDrawer !== null}
              zenMode={zenMode}
              diagnostics={state.diagnostics}
              onToggleExpanded={handleToggleTelemetry}
            />

            {/* Always-Visible Side Input Rail: Both Mouse & Hand Tracker */}
            <AnimatePresence>
              {!zenMode && !telemetryOpen && (
                <motion.div
                  role="group"
                  aria-label="Input control mode"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.2, ease: STUDIO_EASE }}
                  className="pointer-events-auto fixed right-5 top-[64px] md:right-7 md:top-1/2 md:-translate-y-1/2 z-20 flex flex-row md:flex-col gap-1 rounded-full md:rounded-2xl p-1 atelier-dock"
                >
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    aria-pressed={state.interactionMode === "mouse"}
                    onClick={() => void actions.setInteractionMode("mouse")}
                    className={`relative flex items-center gap-2 rounded-xl px-2.5 py-2 md:px-3 font-sans text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                      state.interactionMode === "mouse"
                        ? "bg-[var(--surface-active)] text-[var(--ink-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <MousePointer2
                      className="h-3.5 w-3.5 shrink-0"
                      style={{
                        color:
                          state.interactionMode === "mouse"
                            ? "var(--accent)"
                            : undefined,
                      }}
                    />
                    <span className="hidden sm:inline">Mouse</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    aria-pressed={state.interactionMode === "hand"}
                    onClick={() => void actions.setInteractionMode("hand")}
                    className={`relative flex items-center gap-2 rounded-xl px-2.5 py-2 md:px-3 font-sans text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                      state.interactionMode === "hand"
                        ? "bg-[var(--surface-active)] text-[var(--ink-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        : "text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <Hand
                      className="h-3.5 w-3.5 shrink-0"
                      style={{
                        color:
                          state.interactionMode === "hand"
                            ? "var(--accent)"
                            : undefined,
                      }}
                    />
                    <span className="hidden sm:inline">Hand</span>
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Single Centered Floating Studio Dock */}
            <BottomBar
              interactionMode={state.interactionMode}
              activeDrawer={activeDrawer}
              windEnabled={state.wind.enabled}
              muted={state.muted}
              voiceSupported={state.voiceSupported}
              voiceStatus={state.voiceStatus}
              voiceLang={state.voiceLang}
              cameraPreset={state.cameraPreset}
              zenMode={zenMode}
              onToggleDrawer={handleToggleDrawer}
              onToggleWind={actions.toggleWind}
              onToggleMute={actions.toggleMute}
              onToggleVoice={actions.toggleVoice}
              onSetVoiceLang={actions.setVoiceLang}
              onSetCameraPreset={actions.setCameraPreset}
            />

            {/* Single Discreet Maker Signature (Bottom-Right) */}
            <motion.button
              type="button"
              initial={{ opacity: 0 }}
              animate={
                zenMode
                  ? { opacity: 0, pointerEvents: "none" as const }
                  : { opacity: 0.72, pointerEvents: "auto" as const }
              }
              whileHover={{ opacity: 1 }}
              transition={{ duration: 0.3, ease: STUDIO_EASE }}
              onClick={handleReplayIntro}
              aria-label="by-Arnavvv — replay opening reveal"
              className="fixed bottom-6 right-7 z-20 hidden sm:inline-flex items-baseline font-serif italic text-[16px] leading-none tracking-wide text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded-sm"
            >
              by-Arnavvv
            </motion.button>

            {/* Ephemeral First-Visit Micro-Hint Pill (fades cleanly on first touch/drag) */}
            <AnimatePresence>
              {hintVisible && !zenMode && !activeDrawer && !telemetryOpen && !state.compareActive && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 0.72, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.25, delay: 0.6, ease: STUDIO_EASE }}
                  className="pointer-events-none fixed left-1/2 bottom-[74px] -translate-x-1/2 z-20 hidden md:flex items-center gap-3 rounded-full px-3.5 py-1 atelier-dock font-mono text-[10px] tracking-[0.06em] text-[var(--ink-secondary)] whitespace-nowrap"
                >
                  <span>Left-drag sculpt</span>
                  <span className="opacity-30">·</span>
                  <span>Right-drag orbit</span>
                  <span className="opacity-30">·</span>
                  <span>⌘K Spotlight</span>
                  <span className="opacity-30">·</span>
                  <span>C Compare</span>
                  <span className="opacity-30">·</span>
                  <span>X Explode</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Studio Command Spotlight (Cmd/Ctrl+K) */}
            <CommandPalette
              open={paletteOpen}
              preset={state.preset}
              opticalFinish={state.opticalFinish}
              studioMood={state.studioMood}
              cameraPreset={state.cameraPreset}
              windEnabled={state.wind.enabled}
              flowMode={state.flowMode}
              visualMode={state.visualMode}
              exploded={state.exploded}
              compareActive={state.compareActive}
              onClose={() => setPaletteOpen(false)}
              onSelectPreset={actions.selectPreset}
              onSetOpticalFinish={actions.setOpticalFinish}
              onSetStudioMood={actions.setStudioMood}
              onSetCameraPreset={actions.setCameraPreset}
              onToggleWind={actions.toggleWind}
              onSetFlowMode={actions.setFlowMode}
              onSetVisualMode={actions.setVisualMode}
              onToggleExploded={actions.toggleExploded}
              onToggleCompare={actions.toggleCompare}
              onTriggerOptimize={actions.triggerOptimize}
              onExportSpecCard={() => void actions.exportSpecCard()}
              onCopyShareLink={() => void actions.copyShareLink()}
              onExportStl={actions.exportStl}
              onExportGlb={() => void actions.exportGlb()}
              onExportSvgRibs={actions.exportSvgRibs}
              onToggleDrs={actions.toggleDrs}
              onResetMesh={actions.resetMesh}
              onReplayIntro={handleReplayIntro}
            />

            {/* Screen-reader live region for mode/metric announcements */}
            <div aria-live="polite" aria-atomic="true" className="sr-only">
              {state.ariaLiveMessage}
            </div>

            <HudOverlays
              toast={state.toast}
              exportSummary={state.exportSummary}
              voiceTranscript={state.voiceTranscript}
              voiceListening={voiceListening}
              voiceStatus={state.voiceStatus}
              voiceMessage={state.voiceMessage}
              voiceSpeaking={state.voiceSpeaking}
              voiceAnswer={state.voiceAnswer}
            />

            {/* Drag-and-Drop CAD Import Overlay */}
            <AnimatePresence>
              {dragHover && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: STUDIO_EASE }}
                  className="pointer-events-none fixed inset-6 z-50 flex flex-col items-center justify-center rounded-3xl atelier-surface"
                  style={{ border: "1.5px dashed var(--accent)" }}
                >
                  <Upload className="h-8 w-8" style={{ color: "var(--accent)" }} />
                  <p className="mt-3 font-sans text-[16px] font-semibold tracking-tight text-[var(--ink-primary)]">
                    Drop .STL or .OBJ to inspect
                  </p>
                  <p className="mt-1 font-sans text-[12px] text-[var(--ink-secondary)]">
                    Centers automatically onto the wind-tunnel bay
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>
  );
}

/**
 * Zero-WebGL root shell: mounts ONLY the 60fps intro video on initial open so
 * Three.js shader/PMREM compilation NEVER freezes frame 0. Mounts HoloStudio cleanly
 * once the intro finishes or the user enters the studio (or immediately on ?autostart=1).
 */
export function App() {
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === "undefined") return true;
    return !new URLSearchParams(window.location.search).has("autostart");
  });
  const [studioMounted, setStudioMounted] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).has("autostart");
  });
  const [introRunId, setIntroRunId] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = "dark";
    root.classList.add("dark");
  }, []);

  const handleIntroComplete = useCallback((): void => {
    setShowIntro(false);
    setStudioMounted(true);
  }, []);

  const handleReplayIntro = useCallback((): void => {
    setIntroRunId((n) => n + 1);
    setShowIntro(true);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {studioMounted && (
        <HoloStudio showIntro={showIntro} onReplayIntro={handleReplayIntro} />
      )}
      <AnimatePresence>
        {showIntro && (
          <CinematicIntro
            key={`intro-${introRunId}`}
            onComplete={handleIntroComplete}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;
