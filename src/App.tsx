import { useCallback, useState, type DragEvent } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { AlertTriangle, Eye, Upload } from "lucide-react";
import { BiometricPip } from "./components/BiometricPip";
import { BottomBar } from "./components/BottomBar";
import { ControlWing } from "./components/ControlWing";
import { HudOverlays } from "./components/HudOverlays";
import { TelemetryWing } from "./components/TelemetryWing";
import { TopBar } from "./components/TopBar";
import { CinematicIntro } from "./components/ui/CinematicIntro";
import { LiveCodeEcho } from "./components/ui/LiveCodeEcho";
import { StudioCursor } from "./components/ui/StudioCursor";
import {
  CockpitCalibrationLayer,
  KineticDecode,
  STUDIO_EASE,
  ZEN_SPRING,
} from "./components/ui/StudioPrimitives";
import { PRESET_BY_ID } from "./constants";
import { useHoloForge } from "./hooks/useHoloForge";

export function App() {
  const { viewportRef, videoRef, pipCanvasRef, state, actions } = useHoloForge();
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === "undefined") return true;
    return !new URLSearchParams(window.location.search).has("autostart");
  });
  const [introRunId, setIntroRunId] = useState(0);
  const [zenMode, setZenMode] = useState(false);
  const [dragHover, setDragHover] = useState(false);

  const handleIntroComplete = useCallback(
    (skipped = false): void => {
      setShowIntro(false);
      if (!skipped) {
        actions.replayIntro();
      }
    },
    [actions],
  );

  const handleReplayIntro = useCallback((): void => {
    setZenMode(false);
    setIntroRunId((n) => n + 1);
    setShowIntro(true);
  }, []);

  const handleToggleZen = useCallback((): void => {
    setZenMode((prev) => !prev);
  }, []);

  const handleDragOver = useCallback((event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    if (!dragHover) setDragHover(true);
  }, [dragHover]);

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
  const presetMeta = PRESET_BY_ID[state.preset];
  const specimenCode = state.customModel
    ? `CUSTOM ${state.customModel.format.toUpperCase()}`
    : presetMeta.code;
  const specimenTitle = state.customModel
    ? state.customModel.name
    : presetMeta.name;

  return (
    <MotionConfig reducedMotion="user">
      <main
        data-state={showIntro ? "intro" : "studio"}
        data-zen={zenMode ? "true" : "false"}
        data-finish={state.opticalFinish}
        data-mood={state.studioMood}
        data-stage={state.stageStyle}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative h-screen w-screen overflow-hidden bg-[#050608] text-[#F1F5F9] select-none"
      >
        {/* Global Precision Optical Crosshair Cursor */}
        <StudioCursor
          activeTool={state.brush.tool}
          brushRadius={state.brush.radius}
          interactionMode={state.interactionMode}
          introActive={showIntro}
        />

        {/* Sculpted Cool-Graphite Overhead Studio Softbox Atmosphere */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 56% at 50% 42%, rgba(200, 216, 236, 0.068) 0%, rgba(14, 18, 26, 0.42) 48%, #050608 100%)",
          }}
        />
        <div className="pointer-events-none absolute inset-0 studio-dot-matrix" />
        <div className="pointer-events-none absolute inset-0 studio-grain" />

        {/* Full-viewport 3D WebGL Holographic Canvas (warms up silently behind Screen 1) */}
        <div
          ref={viewportRef}
          className="absolute inset-0 z-0 cursor-crosshair"
          aria-label="HoloForge 3D Viewport"
        />

        {/* Screen 1: Dedicated Signature Opening Showcase */}
        <AnimatePresence>
          {showIntro && (
            <CinematicIntro
              key={`intro-${introRunId}`}
              onComplete={handleIntroComplete}
            />
          )}
        </AnimatePresence>

        {/* Keep Vision PiP DOM (<video>/<canvas>) mounted from t=0 so HoloEngine boots immediately */}
        <div
          className={
            showIntro
              ? "pointer-events-none opacity-0"
              : "transition-opacity duration-500 opacity-100"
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

        {/* Screen 2: HoloForge Studio Cockpit (Revealed cleanly after Screen 1 exits) */}
        {!showIntro && (
          <>
            {/* Swiss Specimen Caption when Toast is idle and not in Zen Mode */}
            <AnimatePresence>
              {!zenMode &&
                !state.toast &&
                !(voiceListening && state.voiceTranscript) && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.28, ease: STUDIO_EASE }}
                    className="pointer-events-none fixed top-[72px] inset-x-0 z-10 hidden md:flex flex-col items-center text-center"
                  >
                    <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#7A8599]">
                      <KineticDecode text={specimenCode} /> · Aerodynamic Specimen
                    </span>
                    <h1 className="mt-0.5 font-display text-[15px] font-semibold tracking-tight text-[#F1F5F9]/92">
                      <KineticDecode text={specimenTitle} />
                    </h1>
                    {state.wind.enabled && state.dynamics.flutterWarning && (
                      <div className="mt-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.08em] text-[#FCA5A5] uppercase">
                        <AlertTriangle className="h-3 w-3 text-[#E05252]" />
                        <span>
                          {state.metrics.stabilityGrade} ·{" "}
                          {state.dynamics.vibrationG.toFixed(2)} g ·{" "}
                          {state.dynamics.dragDisplacementMm.toFixed(0)} mm pushback
                        </span>
                      </div>
                    )}
                  </motion.div>
                )}
            </AnimatePresence>

            {/* Live Typed-Code Command Stream beneath Specimen Caption */}
            <LiveCodeEcho
              preset={state.preset}
              brush={state.brush}
              visualMode={state.visualMode}
              wind={state.wind}
              slicer={state.slicer}
              metrics={state.metrics}
              isOptimizing={state.isOptimizing}
              exportSummary={state.exportSummary}
              suppressed={showIntro || zenMode}
            />

            {/* Floating Restore Button when Zen Collapse is Active */}
            <AnimatePresence>
              {zenMode && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: -12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -12, scale: 0.96 }}
                  transition={ZEN_SPRING}
                  whileTap={{ scale: 0.96 }}
                  onClick={handleToggleZen}
                  aria-label="Show Studio UI"
                  className="pointer-events-auto fixed top-3 right-3 z-40 inline-flex items-center gap-2 rounded-xl px-3.5 py-2 font-sans text-[11px] font-semibold text-[#F1F5F9] titanium-blade hover:border-[#E59A3C]/50"
                >
                  <Eye className="h-3.5 w-3.5 text-[#E59A3C]" />
                  <span className="whitespace-nowrap">Show Studio UI</span>
                </motion.button>
              )}
            </AnimatePresence>

            {/* Subtle Permanent Studio Maker Signature Badge (Bottom-Left) */}
            <motion.button
              type="button"
              initial={{ opacity: 0, x: -16 }}
              animate={
                zenMode
                  ? { opacity: 0, x: -120, pointerEvents: "none" as const }
                  : { opacity: 1, x: 0, pointerEvents: "auto" as const }
              }
              transition={zenMode ? ZEN_SPRING : { duration: 0.45, delay: 0.24, ease: STUDIO_EASE }}
              onClick={handleReplayIntro}
              title="HoloForge by-Arnavvv — Click to replay opening showcase"
              aria-hidden={zenMode}
              className="fixed bottom-3 left-3 z-20 hidden lg:inline-flex items-baseline rounded-xl px-3 py-1.5 titanium-blade transition hover:border-[#E59A3C]/40"
            >
              <span className="font-serif italic text-[16px] leading-none tracking-wide text-[#DCE6F2] transition hover:text-[#E59A3C]">
                by-Arnavvv
              </span>
            </motion.button>

            {/* Calibration brackets & optical boot sweep synced with Screen 2 reveal */}
            <CockpitCalibrationLayer
              key={`cal-${introRunId}`}
              zenMode={zenMode}
            />

            <TopBar
              preset={state.preset}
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
              onSelectPreset={actions.selectPreset}
              onSetInteractionMode={(mode) =>
                void actions.setInteractionMode(mode)
              }
              onUndo={actions.undo}
              onRedo={actions.redo}
              onReset={actions.resetMesh}
              onToggleVoice={actions.toggleVoice}
              onToggleMute={actions.toggleMute}
              onToggleFullscreen={() => void actions.toggleFullscreen()}
              onToggleZen={handleToggleZen}
              onExportStl={actions.exportStl}
              onReplayIntro={handleReplayIntro}
            />

            <ControlWing
              activeTab={state.activeTab}
              brush={state.brush}
              visualMode={state.visualMode}
              wind={state.wind}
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
              onSetActiveTab={actions.setActiveTab}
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
            />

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
              zenMode={zenMode}
            />

            <BottomBar
              interactionMode={state.interactionMode}
              pipVisible={state.pipVisible}
              zenMode={zenMode}
            />

            <HudOverlays
              toast={state.toast}
              exportSummary={state.exportSummary}
              voiceTranscript={state.voiceTranscript}
              voiceListening={voiceListening}
            />

            {/* Optical Drag-and-Drop CAD Import Overlay */}
            <AnimatePresence>
              {dragHover && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none fixed inset-6 z-50 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#E59A3C]/70 bg-[#050608]/78"
                >
                  <Upload className="h-9 w-9 text-[#E59A3C]" />
                  <p className="mt-3 font-display text-[17px] font-semibold tracking-tight text-[#F8FAFC]">
                    Drop .STL or .OBJ to Holograph
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#9AA6B8]">
                    Auto-welds vertices · Centers onto projector · Wraps in active optical material
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>
    </MotionConfig>
  );
}

export default App;
