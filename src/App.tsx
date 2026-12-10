import { useCallback, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { AlertTriangle, Eye } from "lucide-react";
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

  const voiceListening =
    state.voiceStatus === "listening" || state.voiceStatus === "starting";
  const presetMeta = PRESET_BY_ID[state.preset];

  return (
    <MotionConfig reducedMotion="user">
      <main
        data-state={showIntro ? "intro" : "studio"}
        data-zen={zenMode ? "true" : "false"}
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
                      <KineticDecode text={presetMeta.code} /> · Aerodynamic Specimen
                    </span>
                    <h1 className="mt-0.5 font-display text-[15px] font-semibold tracking-tight text-[#F1F5F9]/92">
                      <KineticDecode text={presetMeta.name} />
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
              brush={state.brush}
              visualMode={state.visualMode}
              wind={state.wind}
              slicer={state.slicer}
              isOptimizing={state.isOptimizing}
              optimizeProgress={state.optimizeProgress}
              zenMode={zenMode}
              onSelectTool={actions.setTool}
              onUpdateBrush={actions.updateBrush}
              onToggleSymmetry={actions.toggleSymmetry}
              onSetVisualMode={actions.setVisualMode}
              onToggleSlicer={actions.toggleSlicer}
              onSetSlicerLayer={actions.setSlicerLayer}
              onUpdateWind={actions.updateWind}
              onToggleWind={actions.toggleWind}
              onTriggerOptimize={actions.triggerOptimize}
            />

            <TelemetryWing
              preset={state.preset}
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
          </>
        )}
      </main>
    </MotionConfig>
  );
}

export default App;
