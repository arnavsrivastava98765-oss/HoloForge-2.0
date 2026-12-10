import { useCallback, useEffect, useRef, useState } from "react";
import { AudioEngine } from "../audio/AudioEngine";
import { PRESETS, PRESET_BY_ID } from "../constants";
import { HoloEngine } from "../engine/HoloEngine";
import type {
  AeroDynamicsSnapshot,
  AeroMetricsSnapshot,
  BrushHit,
  BrushSettings,
  ExportSummary,
  HudToast,
  InteractionMode,
  PresetId,
  RendererStatus,
  SculptTool,
  SlicerSettings,
  VisualMode,
  WindSettings,
} from "../types";
import { formatBytes } from "../utils/math";
import { GestureController, type GestureReadout } from "../vision/GestureController";
import {
  HandTracker,
  type HandTrackerStatus,
  type HandTrackingFrame,
  type Handedness,
} from "../vision/HandTracker";
import {
  VoiceCommander,
  type VoiceCommand,
  type VoiceStatus,
} from "../vision/VoiceCommander";

const INITIAL_BRUSH: BrushSettings = {
  tool: "pull",
  radius: 0.32,
  strength: 0.12,
  symmetry: false,
};

const INITIAL_WIND: WindSettings = {
  enabled: false,
  speedKmh: 120,
  angleOfAttackDeg: 3,
  rakeMode: "vertical",
  rakeOffset: 0,
  smokeDensity: 0.85,
};

const INITIAL_SLICER: SlicerSettings = {
  enabled: false,
  layerPercent: 52,
};

const INITIAL_METRICS: AeroMetricsSnapshot = {
  dragCoefficient: 0,
  liftToDragRatio: 0,
  frontalAreaCm2: 0,
  volumeCm3: 0,
  massGrams: 0,
  printTimeMinutes: 0,
  triangleCount: 0,
  boundsMm: { width: 0, height: 0, depth: 0 },
  turbulenceIndex: 0,
  flowRegime: "Laminar",
  dragForceNewtons: 0,
  wakeIntensity: 0,
  stabilityScore: 100,
  stabilityGrade: "Rock Solid",
  asymmetrySigned: 0,
  balanceScore: 100,
  dragDelta: 0,
  sampledAt: 0,
};

const INITIAL_DYNAMICS: AeroDynamicsSnapshot = {
  dragDisplacementMm: 0,
  vibrationG: 0,
  pitchDeg: 0,
  rollDeg: 0,
  yawDeg: 0,
  flutterWarning: false,
  autoSteadyActive: false,
  shakeHistory: [],
  drivers: {
    dragLoad: 0,
    sizeLoad: 38,
    imbalanceLoad: 0,
    sizeMultiplier: 1,
    leanDirection: "Balanced",
  },
};

const INITIAL_READOUT: GestureReadout = {
  left: "STANDBY",
  right: "STANDBY",
  leftCharge: 0,
  rightCharge: 0,
  dualPinch: false,
  sculpting: false,
};

export interface HoloForgeState {
  preset: PresetId;
  interactionMode: InteractionMode;
  visualMode: VisualMode;
  brush: BrushSettings;
  wind: WindSettings;
  slicer: SlicerSettings;
  metrics: AeroMetricsSnapshot;
  dynamics: AeroDynamicsSnapshot;
  sparkline: number[];
  brushHit: BrushHit | null;
  fps: number;
  rendererStatus: RendererStatus;
  canUndo: boolean;
  canRedo: boolean;
  isOptimizing: boolean;
  optimizeProgress: number;
  muted: boolean;
  isFullscreen: boolean;
  trackerStatus: HandTrackerStatus;
  trackerMessage: string;
  gestureReadout: GestureReadout;
  pipVisible: boolean;
  activeHands: number;
  voiceSupported: boolean;
  voiceStatus: VoiceStatus;
  voiceMessage: string;
  voiceTranscript: string;
  toast: HudToast | null;
  exportSummary: ExportSummary | null;
}

export function useHoloForge() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const engineRef = useRef<HoloEngine | null>(null);
  const trackerRef = useRef<HandTracker | null>(null);
  const gestureRef = useRef<GestureController | null>(null);
  const voiceRef = useRef<VoiceCommander | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef(0);

  const [preset, setPresetState] = useState<PresetId>("drone-wing");
  const [interactionMode, setInteractionModeState] =
    useState<InteractionMode>("mouse");
  const [visualMode, setVisualModeState] = useState<VisualMode>("hologram");
  const [brush, setBrushState] = useState<BrushSettings>(INITIAL_BRUSH);
  const [wind, setWindState] = useState<WindSettings>(INITIAL_WIND);
  const [slicer, setSlicerState] = useState<SlicerSettings>(INITIAL_SLICER);

  const [metrics, setMetrics] = useState<AeroMetricsSnapshot>(INITIAL_METRICS);
  const [dynamics, setDynamics] =
    useState<AeroDynamicsSnapshot>(INITIAL_DYNAMICS);
  const [sparkline, setSparkline] = useState<number[]>([]);
  const [brushHit, setBrushHit] = useState<BrushHit | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [rendererStatus, setRendererStatus] =
    useState<RendererStatus>("initializing");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState(0);

  const [muted, setMutedState] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [trackerStatus, setTrackerStatus] =
    useState<HandTrackerStatus>("idle");
  const [trackerMessage, setTrackerMessage] = useState(
    "Switch to Hand Tracking to enable MediaPipe",
  );
  const [gestureReadout, setGestureReadout] =
    useState<GestureReadout>(INITIAL_READOUT);
  const [pipVisible, setPipVisible] = useState(true);
  const [activeHands, setActiveHands] = useState(0);

  const [voiceSupported] = useState(() => VoiceCommander.isSupported());
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>(
    VoiceCommander.isSupported() ? "idle" : "unsupported",
  );
  const [voiceMessage, setVoiceMessage] = useState(
    VoiceCommander.isSupported()
      ? "Voice co-pilot ready"
      : "SpeechRecognition unsupported in this browser",
  );
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [toast, setToast] = useState<HudToast | null>(null);
  const [exportSummary, setExportSummary] = useState<ExportSummary | null>(
    null,
  );

  const brushRef = useRef(brush);
  brushRef.current = brush;
  const windRef = useRef(wind);
  windRef.current = wind;
  const visualModeRef = useRef(visualMode);
  visualModeRef.current = visualMode;
  const slicerRef = useRef(slicer);
  slicerRef.current = slicer;

  const pushToast = useCallback(
    (title: string, detail: string, tone: HudToast["tone"] = "cyan"): void => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const nextId = ++toastIdRef.current;
      setToast({ id: nextId, title, detail, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === nextId ? null : current));
      }, 3200);
    },
    [],
  );

  const selectPreset = useCallback(
    (nextPreset: PresetId): void => {
      audioRef.current?.playTick();
      setPresetState(nextPreset);
      engineRef.current?.setPreset(nextPreset);
      gestureRef.current?.setCurrentScale(1);
      const meta = PRESET_BY_ID[nextPreset];
      pushToast("PRESET LOADED", `${meta.name} (${meta.code})`, "cyan");
    },
    [pushToast],
  );

  const updateBrush = useCallback((patch: Partial<BrushSettings>): void => {
    setBrushState((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setBrush(next);
      return next;
    });
  }, []);

  const setTool = useCallback(
    (tool: SculptTool): void => {
      audioRef.current?.playTick();
      updateBrush({ tool });
    },
    [updateBrush],
  );

  const toggleSymmetry = useCallback((): void => {
    audioRef.current?.playTick();
    setBrushState((prev) => {
      const next = { ...prev, symmetry: !prev.symmetry };
      engineRef.current?.setBrush(next);
      pushToast(
        "X-AXIS SYMMETRY",
        next.symmetry ? "Mirror sculpting engaged" : "Mirror plane disengaged",
        "violet",
      );
      return next;
    });
  }, [pushToast]);

  const setVisualMode = useCallback(
    (mode: VisualMode): void => {
      audioRef.current?.playTick();
      setVisualModeState(mode);
      engineRef.current?.setVisualMode(mode);

      if (mode === "slicer") {
        setSlicerState((prev) => {
          const next = { ...prev, enabled: true };
          engineRef.current?.setSlicer(next);
          return next;
        });
      }
    },
    [],
  );

  const toggleHeatmap = useCallback((): void => {
    const next: VisualMode =
      visualModeRef.current === "heatmap" ? "hologram" : "heatmap";
    setVisualMode(next);
    pushToast(
      next === "heatmap" ? "AERO PRESSURE HEATMAP" : "HOLOGRAM DISPLAY",
      next === "heatmap"
        ? "Stagnation & laminar surface gradients active"
        : "Translucent Fresnel scanline core active",
      next === "heatmap" ? "amber" : "cyan",
    );
  }, [pushToast, setVisualMode]);

  const toggleSlicer = useCallback((): void => {
    audioRef.current?.playTick();
    setSlicerState((prev) => {
      const enabled = !prev.enabled;
      const next = { ...prev, enabled };
      engineRef.current?.setSlicer(next);
      if (enabled) {
        setVisualModeState("slicer");
        engineRef.current?.setVisualMode("slicer");
      } else if (visualModeRef.current === "slicer") {
        setVisualModeState("hologram");
        engineRef.current?.setVisualMode("hologram");
      }
      pushToast(
        "SLICER PREVIEW",
        enabled
          ? `Layer cross-section active (${next.layerPercent}%)`
          : "Full hologram restored",
        "cyan",
      );
      return next;
    });
  }, [pushToast]);

  const setSlicerLayer = useCallback((layerPercent: number): void => {
    setSlicerState((prev) => {
      const next = { ...prev, enabled: true, layerPercent };
      engineRef.current?.setSlicer(next);
      return next;
    });
  }, []);

  const updateWind = useCallback((patch: Partial<WindSettings>): void => {
    setWindState((prev) => {
      const next = { ...prev, ...patch };
      engineRef.current?.setWind(next);
      audioRef.current?.updateWind(next.enabled, next.speedKmh);
      return next;
    });
  }, []);

  const toggleWind = useCallback((): void => {
    audioRef.current?.playTick();
    setWindState((prev) => {
      const next = { ...prev, enabled: !prev.enabled };
      engineRef.current?.setWind(next);
      audioRef.current?.updateWind(next.enabled, next.speedKmh);
      pushToast(
        "WIND TUNNEL",
        next.enabled
          ? `Flow active at ${next.speedKmh} km/h (${next.angleOfAttackDeg}° AoA)`
          : "Airflow emitters standby",
        "emerald",
      );
      return next;
    });
  }, [pushToast]);

  const triggerOptimize = useCallback((): void => {
    const started = engineRef.current?.optimize() ?? false;
    if (!started) {
      return;
    }
    audioRef.current?.playOptimizeSweep();
    pushToast(
      "STARK AUTO-STREAMLINE",
      "Running aerodynamic fairing & drag taper pass",
      "cyan",
    );
  }, [pushToast]);

  const undo = useCallback((): void => {
    const ok = engineRef.current?.undo() ?? false;
    if (ok) {
      audioRef.current?.playTick();
    }
  }, []);

  const redo = useCallback((): void => {
    const ok = engineRef.current?.redo() ?? false;
    if (ok) {
      audioRef.current?.playTick();
    }
  }, []);

  const resetMesh = useCallback((): void => {
    audioRef.current?.playTick();
    engineRef.current?.reset();
    pushToast("GEOMETRY RESET", "Restored clean preset mesh", "cyan");
  }, [pushToast]);

  const exportStl = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) {
      return;
    }
    try {
      const summary = engine.exportStl();
      audioRef.current?.playExport();
      setExportSummary(summary);
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
      exportTimerRef.current = window.setTimeout(() => {
        setExportSummary(null);
      }, 6500);

      pushToast(
        "STL EXPORT READY",
        `${summary.filename} (${formatBytes(summary.byteLength)})`,
        "emerald",
      );
    } catch (unknownError) {
      const message =
        unknownError instanceof Error
          ? unknownError.message
          : "STL export failed.";
      pushToast("EXPORT ERROR", message, "amber");
    }
  }, [pushToast]);

  const toggleMute = useCallback((): void => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }
    const nextMuted = !audio.isMuted;
    audio.setMuted(nextMuted);
    setMutedState(nextMuted);
  }, []);

  const toggleFullscreen = useCallback(async (): Promise<void> => {
    audioRef.current?.playTick();
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        return;
      }
      await document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } catch {
      // Fullscreen may be blocked outside user gesture.
    }
  }, []);

  const togglePip = useCallback((): void => {
    audioRef.current?.playTick();
    setPipVisible((prev) => !prev);
  }, []);

  const stopHandTracking = useCallback((): void => {
    trackerRef.current?.stop();
    gestureRef.current?.reset();
    engineRef.current?.hideHandReticle("left");
    engineRef.current?.hideHandReticle("right");
    engineRef.current?.endExternalStroke();
    engineRef.current?.clearPendingCameraMotion();
    setActiveHands(0);
    setGestureReadout(INITIAL_READOUT);

    const canvas = pipCanvasRef.current;
    if (canvas) {
      HandTracker.drawOverlay(canvas, null);
    }
  }, []);

  const setInteractionMode = useCallback(
    async (mode: InteractionMode): Promise<void> => {
      audioRef.current?.playTick();

      if (mode === "mouse") {
        stopHandTracking();
        engineRef.current?.setMouseStudioEnabled(true);
        setInteractionModeState("mouse");
        pushToast(
          "MOUSE STUDIO",
          "Left-drag sculpt · Right-drag orbit · Scroll zoom",
          "cyan",
        );
        return;
      }

      if (!HandTracker.isSupported()) {
        setTrackerStatus("unavailable");
        setTrackerMessage("No webcam interface available.");
        setInteractionModeState("mouse");
        engineRef.current?.setMouseStudioEnabled(true);
        pushToast(
          "WEBCAM UNAVAILABLE",
          "Remaining in Mouse Studio fail-safe mode",
          "amber",
        );
        return;
      }

      setInteractionModeState("hand");
      setPipVisible(true);
      engineRef.current?.setMouseStudioEnabled(false);
      engineRef.current?.clearPendingCameraMotion();

      const started = await trackerRef.current?.start();
      if (!started) {
        engineRef.current?.setMouseStudioEnabled(true);
        setInteractionModeState("mouse");
        pushToast(
          "CAMERA FALLBACK",
          "Mouse Studio active — camera denied or unavailable",
          "amber",
        );
      } else {
        audioRef.current?.playChime();
        pushToast(
          "BIOMETRIC LINK ONLINE",
          "Purple closer/back zooms · Palm turns · Blue pinch sculpts · 2-Pinch scales",
          "cyan",
        );
      }
    },
    [pushToast, stopHandTracking],
  );

  const toggleVoice = useCallback((): void => {
    audioRef.current?.playTick();
    const voice = voiceRef.current;
    if (!voice) {
      return;
    }

    if (!VoiceCommander.isSupported()) {
      pushToast(
        "VOICE UNSUPPORTED",
        "Browser SpeechRecognition API not available",
        "amber",
      );
      return;
    }

    if (voice.isListening) {
      voice.stop();
      pushToast("VOICE CO-PILOT", "Microphone muted", "cyan");
    } else {
      const ok = voice.start();
      if (ok) {
        pushToast(
          "VOICE CO-PILOT ACTIVE",
          "Try: 'wind tunnel', 'heatmap', 'optimize', 'export'",
          "emerald",
        );
      }
    }
  }, [pushToast]);

  // Keep latest voice/gesture callbacks accessible without rebuilding engine.
  const actionsRef = useRef({
    toggleSymmetry,
    toggleWind,
    toggleHeatmap,
    toggleSlicer,
    triggerOptimize,
    exportStl,
    undo,
    redo,
    resetMesh,
    selectPreset,
    toggleFullscreen,
    pushToast,
  });
  actionsRef.current = {
    toggleSymmetry,
    toggleWind,
    toggleHeatmap,
    toggleSlicer,
    triggerOptimize,
    exportStl,
    undo,
    redo,
    resetMesh,
    selectPreset,
    toggleFullscreen,
    pushToast,
  };

  // Mount Three.js engine, AudioEngine, HandTracker, GestureController & Voice.
  useEffect(() => {
    const host = viewportRef.current;
    const video = videoRef.current;
    if (!host || !video) {
      return;
    }

    const audio = new AudioEngine();
    audioRef.current = audio;

    const engine = new HoloEngine(host, "drone-wing", {
      onMetrics: (nextMetrics) => {
        setMetrics(nextMetrics);
        if (engineRef.current) {
          setSparkline([...engineRef.current.getSparkline()]);
        } else {
          setSparkline((prev) =>
            prev.length === 0 ? [nextMetrics.dragCoefficient] : prev,
          );
        }
      },
      onBrushHit: (hit) => setBrushHit(hit),
      onFps: (nextFps) => setFps(nextFps),
      onDynamics: (nextDynamics) => setDynamics(nextDynamics),
      onHistoryChange: (undoAvailable, redoAvailable) => {
        setCanUndo(undoAvailable);
        setCanRedo(redoAvailable);
      },
      onOptimizeProgress: (progress, running) => {
        setOptimizeProgress(progress);
        setIsOptimizing(running);
        if (!running && progress >= 1) {
          audioRef.current?.playChime();
          const current = engineRef.current;
          if (current) {
            actionsRef.current.pushToast(
              "STREAMLINE COMPLETE",
              `Drag coefficient updated to ${current
                .getMetrics()
                .dragCoefficient.toFixed(3)}`,
              "emerald",
            );
          }
        }
      },
      onRendererStatus: (status) => setRendererStatus(status),
    });

    engine.setBrush(brushRef.current);
    engine.setWind(windRef.current);
    engine.setSlicer(slicerRef.current);
    engine.setVisualMode(visualModeRef.current);
    engineRef.current = engine;
    setMetrics(engine.getMetrics());
    setSparkline([...engine.getSparkline()]);

    const latestReadout: GestureReadout = { ...INITIAL_READOUT };

    const gesture = new GestureController({
      onSculptStart: () => {
        engine.beginExternalStroke();
      },
      onSculpt: (ndcX, ndcY, pressure) => {
        engine.sculptAtNdc(ndcX, ndcY, pressure);
      },
      onSculptEnd: () => {
        engine.endExternalStroke();
      },
      onHover: (ndcX, ndcY) => {
        engine.previewAtNdc(ndcX, ndcY);
      },
      onHoverEnd: () => {
        engine.clearHoverPreview();
      },
      onOrbit: (deltaX, deltaY) => {
        engine.orbitBy(deltaX, deltaY);
      },
      onZoom: (factor) => {
        engine.zoomBy(factor);
      },
      onScale: (scale) => {
        engine.setDisplayScale(scale);
      },
      onToggleSymmetry: () => {
        audio.playChime();
        actionsRef.current.toggleSymmetry();
      },
      onToggleWind: () => {
        audio.playChime();
        actionsRef.current.toggleWind();
      },
      onReadout: (readout) => {
        Object.assign(latestReadout, readout);
        setGestureReadout(readout);
      },
    });
    gestureRef.current = gesture;

    const tracker = new HandTracker(video, {
      onStatus: (status, message) => {
        setTrackerStatus(status);
        setTrackerMessage(message);
      },
      onFrame: (frame: HandTrackingFrame) => {
        gesture.update(frame);
        setActiveHands(frame.hands.length);

        const left = frame.hands.find((h) => h.handedness === "Left");
        const right = frame.hands.find((h) => h.handedness === "Right");

        if (left) {
          const anchor = left.landmarks[9];
          engine.setHandReticleNdc(
            "left",
            1 - anchor.x * 2,
            1 - anchor.y * 2,
            latestReadout.left !== "TRACKING",
            latestReadout.leftCharge,
          );
        } else {
          engine.hideHandReticle("left");
        }

        if (right) {
          const thumb = right.landmarks[4];
          const index = right.landmarks[8];
          const anchor = latestReadout.sculpting
            ? {
                x: (thumb.x + index.x) * 0.5,
                y: (thumb.y + index.y) * 0.5,
              }
            : index;
          engine.setHandReticleNdc(
            "right",
            1 - anchor.x * 2,
            1 - anchor.y * 2,
            latestReadout.sculpting || latestReadout.right !== "TRACKING",
            latestReadout.rightCharge,
          );
        } else {
          engine.hideHandReticle("right");
          engine.clearHoverPreview();
        }

        const overlay = pipCanvasRef.current;
        if (overlay) {
          const labels: Partial<Record<Handedness, string>> = {
            Left: latestReadout.left,
            Right: latestReadout.right,
          };
          HandTracker.drawOverlay(overlay, frame, labels);
        }
      },
    });
    trackerRef.current = tracker;

    const voice = new VoiceCommander({
      onStatus: (status, message) => {
        setVoiceStatus(status);
        setVoiceMessage(message);
      },
      onTranscript: (transcript) => {
        setVoiceTranscript(transcript);
      },
      onCommand: (command: VoiceCommand, transcript: string) => {
        audio.playChime();
        actionsRef.current.pushToast(
          `VOICE // "${transcript.toUpperCase()}"`,
          `Executing ${command.toUpperCase()} command`,
          "emerald",
        );

        switch (command) {
          case "wind":
            actionsRef.current.toggleWind();
            break;
          case "heatmap":
            actionsRef.current.toggleHeatmap();
            break;
          case "symmetry":
            actionsRef.current.toggleSymmetry();
            break;
          case "optimize":
            actionsRef.current.triggerOptimize();
            break;
          case "slice":
            actionsRef.current.toggleSlicer();
            break;
          case "export":
            actionsRef.current.exportStl();
            break;
          case "undo":
            actionsRef.current.undo();
            break;
          case "reset":
            actionsRef.current.resetMesh();
            break;
        }
      },
    });
    voiceRef.current = voice;

    const handleFullscreenChange = (): void => {
      setIsFullscreen(document.fullscreenElement !== null);
    };

    const handleFirstPointer = (): void => {
      audio.unlock();
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("pointerdown", handleFirstPointer, { once: true });

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("pointerdown", handleFirstPointer);

      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }

      voice.dispose();
      tracker.dispose();
      audio.dispose();
      engine.dispose();

      voiceRef.current = null;
      trackerRef.current = null;
      gestureRef.current = null;
      audioRef.current = null;
      engineRef.current = null;
    };
  }, []);

  // Stage hotkeys: W, H, S, Space, Z, Y, L, E, R, F, 1-5
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      const key = event.key.toLowerCase();

      if (key === " ") {
        event.preventDefault();
        actionsRef.current.triggerOptimize();
        return;
      }

      switch (key) {
        case "w":
          event.preventDefault();
          actionsRef.current.toggleWind();
          break;
        case "h":
          event.preventDefault();
          actionsRef.current.toggleHeatmap();
          break;
        case "s":
          event.preventDefault();
          actionsRef.current.toggleSymmetry();
          break;
        case "l":
          event.preventDefault();
          actionsRef.current.toggleSlicer();
          break;
        case "z":
          event.preventDefault();
          actionsRef.current.undo();
          break;
        case "y":
          event.preventDefault();
          actionsRef.current.redo();
          break;
        case "e":
          event.preventDefault();
          actionsRef.current.exportStl();
          break;
        case "r":
          event.preventDefault();
          actionsRef.current.resetMesh();
          break;
        case "f":
          event.preventDefault();
          void actionsRef.current.toggleFullscreen();
          break;
        case "1":
        case "2":
        case "3":
        case "4":
        case "5": {
          event.preventDefault();
          const index = Number(key) - 1;
          const match = PRESETS[index];
          if (match) {
            actionsRef.current.selectPreset(match.id);
          }
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const state: HoloForgeState = {
    preset,
    interactionMode,
    visualMode,
    brush,
    wind,
    slicer,
    metrics,
    dynamics,
    sparkline,
    brushHit,
    fps,
    rendererStatus,
    canUndo,
    canRedo,
    isOptimizing,
    optimizeProgress,
    muted,
    isFullscreen,
    trackerStatus,
    trackerMessage,
    gestureReadout,
    pipVisible,
    activeHands,
    voiceSupported,
    voiceStatus,
    voiceMessage,
    voiceTranscript,
    toast,
    exportSummary,
  };

  return {
    viewportRef,
    videoRef,
    pipCanvasRef,
    state,
    actions: {
      selectPreset,
      setInteractionMode,
      setVisualMode,
      setTool,
      updateBrush,
      toggleSymmetry,
      toggleHeatmap,
      toggleSlicer,
      setSlicerLayer,
      updateWind,
      toggleWind,
      triggerOptimize,
      undo,
      redo,
      resetMesh,
      exportStl,
      replayIntro: () => engineRef.current?.playIntroSequence(),
      toggleMute,
      toggleFullscreen,
      togglePip,
      toggleVoice,
    },
  };
}
