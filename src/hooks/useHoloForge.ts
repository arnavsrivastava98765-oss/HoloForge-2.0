import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioEngine } from "../audio/AudioEngine";
import {
  CAMERA_PRESETS,
  DEFAULT_CUSTOM_SURFACE,
  OPTICAL_FINISHES,
  PRESETS,
  PRESET_BY_ID,
  STAGE_STYLES,
  STUDIO_MOODS,
} from "../constants";
import { evaluateAeroChallenge } from "../engine/AeroLab";
import { parseCustomCadFile } from "../engine/CadImporter";
import { HoloEngine } from "../engine/HoloEngine";
import {
  computeChordPressureProfile,
  LbmSolver,
  type ChordPressureSample,
} from "../engine/LbmSolver";
import { OPTICAL_FINISH_PROFILES } from "../engine/shaders";
import { shouldIgnoreStageHotkey } from "../engine/StudioCustomizer";
import type {
  AeroChallengeEvaluation,
  AeroDynamicsSnapshot,
  AeroMetricsSnapshot,
  BaselineMetrics,
  BrushHit,
  BrushSettings,
  CaliperState,
  CameraPresetId,
  ControlTab,
  CustomModelMeta,
  ExportSummary,
  FlowVizMode,
  HudToast,
  InteractionMode,
  OpticalFinishId,
  PolarSweepResult,
  PresetId,
  RendererStatus,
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
import {
  loadVaultSlots,
  saveVaultSlot,
  type VaultEntry,
  type VaultSlotId,
} from "../utils/designVault";
import { clamp01, formatBytes, formatDuration } from "../utils/math";
import type { VoiceIntent } from "../utils/voiceIntent";
import { exportSpecSheetCardPng } from "../utils/specCardExporter";
import {
  decodeStudioShareParams,
  encodeStudioShareUrl,
} from "../utils/studioUrl";
import { GestureController, type GestureReadout } from "../vision/GestureController";
import {
  HandTracker,
  type HandTrackerStatus,
  type HandTrackingFrame,
  type Handedness,
} from "../vision/HandTracker";
import {
  VoiceCommander,
  type VoiceLang,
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
  speedKmh: 96,
  angleOfAttackDeg: 3,
  rakeMode: "vertical",
  rakeOffset: 0,
  smokeDensity: 0.56,
};

const INITIAL_SLICER: SlicerSettings = {
  enabled: false,
  layerPercent: 52,
};

const INITIAL_WAKE_SLICER: WakeSlicerSettings = {
  enabled: false,
  station: 0.45,
};

const INITIAL_CALIPER: CaliperState = {
  enabled: false,
  pointA: null,
  pointB: null,
  distanceMm: null,
  deltaMm: null,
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
  customModel: CustomModelMeta | null;
  activeTab: ControlTab;
  opticalFinish: OpticalFinishId;
  customSurface: StudioCustomSurface;
  studioMood: StudioMoodId;
  stageStyle: StageStyleId;
  cameraPreset: CameraPresetId;
  turntableActive: boolean;
  isRecordingClip: boolean;
  ghostCompare: boolean;
  baselineMetrics: BaselineMetrics | null;
  wakeSlicer: WakeSlicerSettings;
  polarSweep: PolarSweepResult | null;
  challengeActive: boolean;
  challengeEval: AeroChallengeEvaluation | null;
  caliper: CaliperState;
  interactionMode: InteractionMode;
  visualMode: VisualMode;
  flowMode: FlowVizMode;
  testMedium: TestMediumId;
  drsOpen: boolean;
  lbmSolver: LbmSolver | null;
  cpProfile: ChordPressureSample[];
  diagnostics: { drawCalls: number; dpr: number; reynolds: number; mach: number };
  vaultSlots: Partial<Record<VaultSlotId, VaultEntry>>;
  exploded: boolean;
  compareActive: boolean;
  compareSplit: number;
  ariaLiveMessage: string;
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
  voiceLang: VoiceLang;
  voiceSpeaking: boolean;
  voiceMessage: string;
  voiceTranscript: string;
  voiceAnswer: { id: number; question: string; answer: string } | null;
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
  const voiceAnswerTimerRef = useRef<number | null>(null);
  const voiceAnswerIdRef = useRef(0);
  const toastIdRef = useRef(0);

  const initialShare = useMemo(
    () =>
      typeof window !== "undefined"
        ? decodeStudioShareParams(window.location.search)
        : {},
    [],
  );

  const [preset, setPresetState] = useState<PresetId>(
    initialShare.preset ?? "drone-wing",
  );
  const [customModel, setCustomModel] = useState<CustomModelMeta | null>(null);
  const [activeTab, setActiveTab] = useState<ControlTab>("sculpt");
  const [opticalFinish, setOpticalFinishState] = useState<OpticalFinishId>(
    initialShare.finish ?? "smoked-carbon",
  );
  const [customSurface, setCustomSurfaceState] = useState<StudioCustomSurface>({
    ...DEFAULT_CUSTOM_SURFACE,
  });
  const [studioMood, setStudioMoodState] = useState<StudioMoodId>(
    initialShare.mood ?? "obsidian-noir",
  );
  const [stageStyle, setStageStyleState] = useState<StageStyleId>("halo-ring");
  const [cameraPreset, setCameraPresetState] = useState<CameraPresetId>("hero");
  const [turntableActive, setTurntableActive] = useState(false);
  const [isRecordingClip, setIsRecordingClip] = useState(false);
  const [ghostCompare, setGhostCompareState] = useState(false);
  const [baselineMetrics, setBaselineMetrics] =
    useState<BaselineMetrics | null>(null);
  const [wakeSlicer, setWakeSlicerState] =
    useState<WakeSlicerSettings>(INITIAL_WAKE_SLICER);
  const [polarSweep, setPolarSweep] = useState<PolarSweepResult | null>(null);
  const [challengeActive, setChallengeActive] = useState(false);
  const [caliper, setCaliper] = useState<CaliperState>(INITIAL_CALIPER);

  const [interactionMode, setInteractionModeState] =
    useState<InteractionMode>("mouse");
  const [visualMode, setVisualModeState] = useState<VisualMode>("hologram");
  const [flowMode, setFlowModeState] = useState<FlowVizMode>(
    initialShare.flowMode ?? "vapor",
  );
  const [testMedium, setTestMediumState] = useState<TestMediumId>("sea-level");
  const [drsOpen, setDrsOpenState] = useState(false);
  const [lbmSolver, setLbmSolver] = useState<LbmSolver | null>(null);
  const [cpProfile, setCpProfile] = useState<ChordPressureSample[]>([]);
  const [diagnostics, setDiagnostics] = useState({
    drawCalls: 0,
    dpr: 1,
    reynolds: 120000,
    mach: 0.08,
  });
  const [vaultSlots, setVaultSlots] = useState<Partial<Record<VaultSlotId, VaultEntry>>>({});
  const [exploded, setExplodedState] = useState(false);
  const [compareActive, setCompareActiveState] = useState(false);
  const [compareSplit, setCompareSplitState] = useState(0.5);
  const [ariaLiveMessage, setAriaLiveMessage] = useState("");
  const [brush, setBrushState] = useState<BrushSettings>(INITIAL_BRUSH);
  const [wind, setWindState] = useState<WindSettings>(() => ({
    ...INITIAL_WIND,
    ...(typeof initialShare.windEnabled === "boolean"
      ? { enabled: initialShare.windEnabled }
      : {}),
    ...(typeof initialShare.speedKmh === "number"
      ? { speedKmh: initialShare.speedKmh }
      : {}),
    ...(typeof initialShare.aoaDeg === "number"
      ? { angleOfAttackDeg: initialShare.aoaDeg }
      : {}),
  }));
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
  const [voiceLang, setVoiceLangState] = useState<VoiceLang>("en-US");
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState(
    VoiceCommander.isSupported()
      ? "Voice co-pilot ready"
      : "SpeechRecognition unsupported in this browser",
  );
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [voiceAnswer, setVoiceAnswer] = useState<{
    id: number;
    question: string;
    answer: string;
  } | null>(null);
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
  const customSurfaceRef = useRef(customSurface);
  customSurfaceRef.current = customSurface;
  const opticalFinishRef = useRef(opticalFinish);
  opticalFinishRef.current = opticalFinish;
  const studioMoodRef = useRef(studioMood);
  studioMoodRef.current = studioMood;
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const flowModeRef = useRef(flowMode);
  flowModeRef.current = flowMode;
  const compareActiveRef = useRef(compareActive);
  compareActiveRef.current = compareActive;
  const compareSplitRef = useRef(compareSplit);
  compareSplitRef.current = compareSplit;
  const customModelRef = useRef(customModel);
  customModelRef.current = customModel;
  const polarSweepRef = useRef(polarSweep);
  polarSweepRef.current = polarSweep;
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;
  const lbmSolverRef = useRef<LbmSolver | null>(null);
  const drsOpenRef = useRef(drsOpen);
  drsOpenRef.current = drsOpen;
  const testMediumRef = useRef(testMedium);
  testMediumRef.current = testMedium;

  const refreshCfdProfile = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const geo = engine.getCurrentGeometry();
    setCpProfile(
      computeChordPressureProfile(
        geo,
        windRef.current.angleOfAttackDeg,
        drsOpenRef.current,
      ),
    );
    if (lbmSolverRef.current) {
      lbmSolverRef.current.updateMaskFromGeometry(geo, windRef.current.angleOfAttackDeg);
      lbmSolverRef.current.setFlowParams(windRef.current.speedKmh, drsOpenRef.current);
      lbmSolverRef.current.resetFlow();
    }
  }, []);

  const announce = useCallback((message: string): void => {
    setAriaLiveMessage("");
    window.setTimeout(() => setAriaLiveMessage(message), 20);
  }, []);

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
      setCustomModel(null);
      setPolarSweep(null);
      engineRef.current?.setPreset(nextPreset);
      if (engineRef.current) {
        setBaselineMetrics(engineRef.current.getBaselineMetrics());
      }
      refreshCfdProfile();
      gestureRef.current?.setCurrentScale(1);
      const meta = PRESET_BY_ID[nextPreset];
      pushToast("PRESET LOADED", `${meta.name} (${meta.code})`, "cyan");
    },
    [pushToast],
  );

  const setOpticalFinish = useCallback(
    (finishId: OpticalFinishId): void => {
      audioRef.current?.playTick();
      const profile = OPTICAL_FINISH_PROFILES[finishId];
      const nextCustom: StudioCustomSurface = {
        ...customSurfaceRef.current,
        customColorEnabled: false,
        baseTintHex: profile.coreLit,
        rimAccentHex: profile.rimAccent,
      };
      setOpticalFinishState(finishId);
      setCustomSurfaceState(nextCustom);
      engineRef.current?.setCustomSurface(nextCustom);
      engineRef.current?.setOpticalFinish(finishId);
      const meta = OPTICAL_FINISHES.find((f) => f.id === finishId);
      if (meta) {
        pushToast("OPTICAL FINISH", meta.label, "amber");
      }
    },
    [pushToast],
  );

  const updateCustomSurface = useCallback(
    (patch: Partial<StudioCustomSurface>): void => {
      const next: StudioCustomSurface = {
        ...customSurfaceRef.current,
        ...patch,
      };
      customSurfaceRef.current = next;
      setCustomSurfaceState(next);
      engineRef.current?.setCustomSurface(next);
    },
    [],
  );

  const resetCustomSurface = useCallback((): void => {
    audioRef.current?.playTick();
    const profile = OPTICAL_FINISH_PROFILES[opticalFinishRef.current];
    const next: StudioCustomSurface = {
      ...DEFAULT_CUSTOM_SURFACE,
      baseTintHex: profile.coreLit,
      rimAccentHex: profile.rimAccent,
    };
    customSurfaceRef.current = next;
    setCustomSurfaceState(next);
    engineRef.current?.setCustomSurface(next);
    pushToast("SURFACE RESET", "Restored calibrated material profile", "cyan");
  }, [pushToast]);

  const setStudioMood = useCallback(
    (moodId: StudioMoodId): void => {
      audioRef.current?.playTick();
      setStudioMoodState(moodId);
      engineRef.current?.setStudioMood(moodId);
      const meta = STUDIO_MOODS.find((m) => m.id === moodId);
      if (meta) {
        pushToast("STUDIO WORLD", meta.label, "cyan");
      }
    },
    [pushToast],
  );

  const setStageStyle = useCallback(
    (styleId: StageStyleId): void => {
      audioRef.current?.playTick();
      setStageStyleState(styleId);
      engineRef.current?.setStageStyle(styleId);
      const meta = STAGE_STYLES.find((s) => s.id === styleId);
      if (meta) {
        pushToast("PROJECTOR STAGE", meta.label, "amber");
      }
    },
    [pushToast],
  );

  const setCameraPreset = useCallback(
    (presetId: CameraPresetId): void => {
      audioRef.current?.playTick();
      setCameraPresetState(presetId);
      engineRef.current?.setCameraPreset(presetId);
      const meta = CAMERA_PRESETS.find((c) => c.id === presetId);
      if (meta) {
        pushToast("CAMERA ANGLE", meta.label, "cyan");
      }
    },
    [pushToast],
  );

  const toggleTurntable = useCallback((): void => {
    audioRef.current?.playTick();
    setTurntableActive((prev) => {
      const next = !prev;
      engineRef.current?.setTurntable(next);
      return next;
    });
  }, []);

  const captureSnapshot = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const filename = engine.captureStudioSnapshot();
      audioRef.current?.playExport();
      pushToast("HD SNAPSHOT SAVED", filename, "emerald");
    } catch {
      pushToast("CAPTURE ERROR", "Unable to export PNG snapshot.", "amber");
    }
  }, [pushToast]);

  const recordTurntableClip = useCallback(async (): Promise<void> => {
    const engine = engineRef.current;
    if (!engine || isRecordingClip) return;
    audioRef.current?.playTick();
    setIsRecordingClip(true);
    pushToast("RECORDING SHOWREEL", "Capturing 5s cinema turntable clip…", "violet");
    try {
      const filename = await engine.recordTurntableClip(5000);
      audioRef.current?.playExport();
      pushToast("SHOWREEL SAVED", filename, "emerald");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Turntable capture unavailable.";
      pushToast("RECORDING UNAVAILABLE", msg, "amber");
    } finally {
      setIsRecordingClip(false);
    }
  }, [isRecordingClip, pushToast]);

  const setFlowMode = useCallback(
    (nextMode: FlowVizMode): void => {
      audioRef.current?.playTick();
      flowModeRef.current = nextMode;
      setFlowModeState(nextMode);
      engineRef.current?.setFlowVizMode(nextMode);
      const label =
        nextMode === "speed"
          ? "Speed Map"
          : nextMode === "vortex"
            ? "Vortex Cores"
            : "Photographic Vapor";
      announce(`Flow mode ${label}`);
      pushToast("FLOW MODE", label, "cyan");
    },
    [announce, pushToast],
  );

  const toggleExploded = useCallback((): void => {
    audioRef.current?.playShimmer();
    setExplodedState((prev) => {
      const next = !prev;
      engineRef.current?.setExplodedView(next);
      announce(next ? "Exploded rib view active" : "Wing shell assembled");
      pushToast(
        "STRUCTURAL VIEW",
        next ? "Outer skin lifted — internal ribs exposed" : "Shell assembled",
        "amber",
      );
      return next;
    });
  }, [announce, pushToast]);

  const toggleCompare = useCallback((): void => {
    audioRef.current?.playShimmer();
    setCompareActiveState((prev) => {
      const next = !prev;
      compareActiveRef.current = next;
      engineRef.current?.setCompareSplit(next, compareSplitRef.current);
      announce(
        next ? "Split-screen baseline compare active" : "Split-screen compare closed",
      );
      pushToast(
        "SPLIT COMPARE",
        next ? "Drag titanium divider to compare Baseline vs Current" : "Normal view restored",
        "cyan",
      );
      return next;
    });
  }, [announce, pushToast]);

  const setCompareSplit = useCallback((split01: number): void => {
    const clamped = Math.max(0.08, Math.min(0.92, split01));
    compareSplitRef.current = clamped;
    setCompareSplitState(clamped);
    engineRef.current?.setCompareSplit(compareActiveRef.current, clamped);
  }, []);

  const exportSpecCard = useCallback(async (): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const dataUrl = engine.captureRawViewportDataUrl();
      const finishMeta = OPTICAL_FINISHES.find((f) => f.id === opticalFinishRef.current);
      const moodMeta = STUDIO_MOODS.find((m) => m.id === studioMoodRef.current);
      const specimenName = customModelRef.current
        ? customModelRef.current.name
        : PRESET_BY_ID[presetRef.current].name;
      await exportSpecSheetCardPng({
        webglSnapshotDataUrl: dataUrl,
        specimenName,
        finishLabel: finishMeta?.label ?? opticalFinishRef.current,
        moodLabel: moodMeta?.label ?? studioMoodRef.current,
        aoaDeg: windRef.current.angleOfAttackDeg,
        windSpeedKmh: windRef.current.speedKmh,
        windEnabled: windRef.current.enabled,
        metrics: metricsRef.current,
        polarPoints: polarSweepRef.current?.points,
      });
      audioRef.current?.playExport();
      announce("Spec-sheet poster PNG downloaded");
      pushToast("SPEC CARD SAVED", "1600×1000 studio poster exported", "emerald");
    } catch {
      pushToast("EXPORT ERROR", "Unable to generate spec-sheet PNG.", "amber");
    }
  }, [announce, pushToast]);

  const copyShareLink = useCallback(async (): Promise<void> => {
    const originAndPath = `${window.location.origin}${window.location.pathname}`;
    const url = encodeStudioShareUrl(originAndPath, {
      preset: presetRef.current,
      finish: opticalFinishRef.current,
      mood: studioMoodRef.current,
      aoaDeg: windRef.current.angleOfAttackDeg,
      speedKmh: windRef.current.speedKmh,
      windEnabled: windRef.current.enabled,
      flowMode: flowModeRef.current,
    });
    try {
      await navigator.clipboard.writeText(url);
      audioRef.current?.playChime();
      announce("Shareable studio link copied");
      pushToast("LINK COPIED", "Exact finish, world, AoA & wind encoded", "emerald");
    } catch {
      pushToast("SHARE LINK READY", url, "cyan");
    }
  }, [announce, pushToast]);

  const playSliderDetent = useCallback((norm01: number): void => {
    audioRef.current?.playDetent(norm01);
  }, []);

  const setTestMedium = useCallback(
    (medium: TestMediumId): void => {
      audioRef.current?.playTick();
      testMediumRef.current = medium;
      setTestMediumState(medium);
      engineRef.current?.setTestMedium(medium);
      if (engineRef.current) {
        setDiagnostics(engineRef.current.getRenderDiagnostics());
      }
      const label =
        medium === "water-hydrofoil"
          ? "Water (Hydrofoil)"
          : medium === "high-altitude"
            ? "High Altitude 3km"
            : medium === "cold-track"
              ? "Cold Track 5°C"
              : "Sea Level Air";
      pushToast("TEST MEDIUM", label, "cyan");
    },
    [pushToast],
  );

  const setDrsOpen = useCallback(
    (open: boolean): void => {
      audioRef.current?.playTick();
      drsOpenRef.current = open;
      setDrsOpenState(open);
      engineRef.current?.setDrsOpen(open);
      refreshCfdProfile();
      pushToast("DRS / FLAP", open ? "Flap pitched open (low drag)" : "Flap closed (max downforce)", "amber");
    },
    [pushToast, refreshCfdProfile],
  );

  const toggleDrs = useCallback((): void => {
    setDrsOpen(!drsOpenRef.current);
  }, [setDrsOpen]);

  const exportObj = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const name = engine.exportObj();
    audioRef.current?.playExport();
    pushToast("OBJ EXPORTED", name, "emerald");
  }, [pushToast]);

  const exportGlb = useCallback(async (): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const name = await engine.exportGlb();
      audioRef.current?.playExport();
      pushToast("GLB EXPORTED", name, "emerald");
    } catch {
      pushToast("EXPORT ERROR", "Unable to encode GLB scene.", "amber");
    }
  }, [pushToast]);

  const exportSvgRibs = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    try {
      const name = engine.exportSvgRibs();
      audioRef.current?.playExport();
      pushToast("LASER-CUT SVG", name, "emerald");
    } catch {
      pushToast("EXPORT ERROR", "Unable to slice rib profiles.", "amber");
    }
  }, [pushToast]);

  const saveToVaultSlot = useCallback(
    async (slot: VaultSlotId): Promise<void> => {
      const engine = engineRef.current;
      if (!engine) return;
      const entry: VaultEntry = {
        slot,
        savedAt: Date.now(),
        preset: presetRef.current,
        finish: opticalFinishRef.current,
        mood: studioMoodRef.current,
        flowMode: flowModeRef.current,
        aoaDeg: windRef.current.angleOfAttackDeg,
        speedKmh: windRef.current.speedKmh,
        dragCd: metricsRef.current.dragCoefficient,
        liftToDrag: metricsRef.current.liftToDragRatio,
        thumbnailDataUrl: engine.captureRawViewportDataUrl(),
        positions: engine.getRawPositionsCopy(),
      };
      try {
        await saveVaultSlot(entry);
        setVaultSlots((prev) => ({ ...prev, [slot]: entry }));
        audioRef.current?.playChime();
        pushToast(`VAULT SLOT ${slot}`, `Saved ${entry.liftToDrag.toFixed(2)} L/D`, "emerald");
      } catch {
        pushToast("VAULT UNAVAILABLE", "IndexedDB storage blocked.", "amber");
      }
    },
    [pushToast],
  );

  const loadFromVaultSlot = useCallback(
    (slot: VaultSlotId): void => {
      const entry = vaultSlots[slot];
      const engine = engineRef.current;
      if (!entry || !engine) return;
      setPresetState(entry.preset);
      engine.setPreset(entry.preset);
      engine.applyPositionsSnapshot(entry.positions);
      setOpticalFinish(entry.finish);
      setStudioMood(entry.mood);
      setFlowMode(entry.flowMode);
      const nextWind: WindSettings = {
        ...windRef.current,
        angleOfAttackDeg: entry.aoaDeg,
        speedKmh: entry.speedKmh,
      };
      windRef.current = nextWind;
      setWindState(nextWind);
      engine.setWind(nextWind);
      audioRef.current?.updateWind(nextWind.enabled, nextWind.speedKmh);
      refreshCfdProfile();
      audioRef.current?.playShimmer();
      pushToast(`LOADED SLOT ${slot}`, `${entry.liftToDrag.toFixed(2)} L/D restored`, "cyan");
    },
    [vaultSlots, setOpticalFinish, setStudioMood, setFlowMode, refreshCfdProfile, pushToast],
  );

  const toggleGhostCompare = useCallback((): void => {
    audioRef.current?.playTick();
    setGhostCompareState((prev) => {
      const next = !prev;
      engineRef.current?.setGhostCompare(next);
      pushToast(
        "BASELINE GHOST",
        next ? "Original silhouette superimposed" : "Ghost comparison hidden",
        "cyan",
      );
      return next;
    });
  }, [pushToast]);

  const updateWakeSlicer = useCallback(
    (patch: Partial<WakeSlicerSettings>): void => {
      setWakeSlicerState((prev) => {
        const next = { ...prev, ...patch };
        engineRef.current?.setWakeSlicer(next);
        return next;
      });
    },
    [],
  );

  const toggleWakeSlicer = useCallback((): void => {
    audioRef.current?.playTick();
    setWakeSlicerState((prev) => {
      const next = { ...prev, enabled: !prev.enabled };
      engineRef.current?.setWakeSlicer(next);
      pushToast(
        "WAKE CROSS-SECTION",
        next.enabled
          ? "Vortex & pressure slicer plane active"
          : "Wake slicer plane hidden",
        "emerald",
      );
      return next;
    });
  }, [pushToast]);

  const runPolarSweep = useCallback((): void => {
    const engine = engineRef.current;
    if (!engine) return;
    audioRef.current?.playChime();
    const result = engine.runPolarSweep();
    setPolarSweep(result);
    pushToast(
      "AOA POLAR SWEEP",
      `Peak L/D ${result.peakLd.toFixed(2)} at ${result.optimalAoA > 0 ? `+${result.optimalAoA}°` : `${result.optimalAoA}°`} AoA`,
      "emerald",
    );
  }, [pushToast]);

  const toggleChallenge = useCallback((): void => {
    audioRef.current?.playTick();
    setChallengeActive((prev) => {
      const next = !prev;
      pushToast(
        "AERO CHALLENGE",
        next
          ? "Open-ended engineering targets active"
          : "Challenge scorecard hidden",
        "amber",
      );
      return next;
    });
  }, [pushToast]);

  const toggleCaliper = useCallback((): void => {
    audioRef.current?.playTick();
    setCaliper((prev) => {
      const nextEnabled = !prev.enabled;
      engineRef.current?.setCaliperEnabled(nextEnabled);
      pushToast(
        "3D LASER CALIPER",
        nextEnabled
          ? "Click two points on the hologram to measure (mm)"
          : "Returned to sculpt brush mode",
        "cyan",
      );
      return { ...prev, enabled: nextEnabled };
    });
  }, [pushToast]);

  const clearCaliper = useCallback((): void => {
    audioRef.current?.playTick();
    engineRef.current?.clearCaliper();
  }, []);

  const importCadFile = useCallback(
    async (file: File): Promise<void> => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        const imported = await parseCustomCadFile(file);
        engine.loadCustomGeometry(imported.geometry, imported.meta);
        setCustomModel(imported.meta);
        setPolarSweep(null);
        setBaselineMetrics(engine.getBaselineMetrics());
        audioRef.current?.playChime();
        pushToast(
          "CUSTOM CAD LOADED",
          `${imported.meta.name} (${imported.meta.triangleCount.toLocaleString()} tris)`,
          "emerald",
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not parse CAD file.";
        pushToast("CAD IMPORT ERROR", msg, "amber");
      }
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
      const nextSlicer: SlicerSettings = {
        ...slicerRef.current,
        enabled: mode === "slicer",
      };
      visualModeRef.current = mode;
      slicerRef.current = nextSlicer;
      setVisualModeState(mode);
      setSlicerState(nextSlicer);
      engineRef.current?.setVisualMode(mode);
      engineRef.current?.setSlicer(nextSlicer);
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
    const enabled = !(slicerRef.current.enabled || visualModeRef.current === "slicer");
    const nextSlicer: SlicerSettings = { ...slicerRef.current, enabled };
    const nextMode: VisualMode = enabled ? "slicer" : "hologram";
    slicerRef.current = nextSlicer;
    visualModeRef.current = nextMode;
    setSlicerState(nextSlicer);
    setVisualModeState(nextMode);
    engineRef.current?.setVisualMode(nextMode);
    engineRef.current?.setSlicer(nextSlicer);
    pushToast(
      "SLICER PREVIEW",
      enabled
        ? `Layer cross-section active (${nextSlicer.layerPercent}%)`
        : "Full hologram restored",
      "cyan",
    );
  }, [pushToast]);

  const setSlicerLayer = useCallback((layerPercent: number): void => {
    const next: SlicerSettings = {
      ...slicerRef.current,
      enabled: true,
      layerPercent,
    };
    slicerRef.current = next;
    setSlicerState(next);
    engineRef.current?.setSlicer(next);
  }, []);

  const updateWind = useCallback((patch: Partial<WindSettings>): void => {
    const next: WindSettings = { ...windRef.current, ...patch };
    windRef.current = next;
    setWindState(next);
    engineRef.current?.setWind(next);
    audioRef.current?.updateWind(next.enabled, next.speedKmh);
    if (patch.angleOfAttackDeg !== undefined || patch.speedKmh !== undefined) {
      refreshCfdProfile();
    }
  }, [refreshCfdProfile]);

  const toggleWind = useCallback((): void => {
    audioRef.current?.playTick();
    const next: WindSettings = {
      ...windRef.current,
      enabled: !windRef.current.enabled,
    };
    windRef.current = next;
    setWindState(next);
    engineRef.current?.setWind(next);
    audioRef.current?.updateWind(next.enabled, next.speedKmh);
    pushToast(
      "WIND TUNNEL",
      next.enabled
        ? `Flow active at ${next.speedKmh} km/h (${next.angleOfAttackDeg}° AoA)`
        : "Airflow emitters standby",
      "emerald",
    );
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
      if (voiceAnswerTimerRef.current !== null) {
        window.clearTimeout(voiceAnswerTimerRef.current);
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

  const setVoiceLang = useCallback((lang: VoiceLang): void => {
    setVoiceLangState(lang);
    voiceRef.current?.setLanguage(lang);
  }, []);

  const toggleVoice = useCallback((): void => {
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
      audioRef.current?.playTick();
      pushToast("VOICE CO-PILOT", "Microphone muted", "cyan");
    } else {
      // Start OS mic FIRST synchronously on click gesture — avoids competing
      // AudioContext/WASAPI lock stalling mic startup on Windows.
      const ok = voice.start();
      if (ok) {
        pushToast(
          "VOICE STARTING",
          "Opening mic — try “right”, “left”, “zoom in”, “swan neck”",
          "cyan",
        );
      }
    }
  }, [pushToast]);

  // Keep latest voice/gesture callbacks accessible without rebuilding engine.
  const actionsRef = useRef({
    toggleSymmetry,
    toggleWind,
    updateWind,
    setFlowMode,
    toggleHeatmap,
    toggleSlicer,
    setVisualMode,
    setSlicerLayer,
    toggleExploded,
    toggleCompare,
    toggleGhostCompare,
    toggleWakeSlicer,
    updateWakeSlicer,
    setTool,
    updateBrush,
    setOpticalFinish,
    setStudioMood,
    setCameraPreset,
    setTestMedium,
    setDrsOpen,
    runPolarSweep,
    captureSnapshot,
    exportSpecCard,
    copyShareLink,
    exportObj,
    exportGlb,
    exportSvgRibs,
    saveToVaultSlot,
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
    updateWind,
    setFlowMode,
    toggleHeatmap,
    toggleSlicer,
    setVisualMode,
    setSlicerLayer,
    toggleExploded,
    toggleCompare,
    toggleGhostCompare,
    toggleWakeSlicer,
    updateWakeSlicer,
    setTool,
    updateBrush,
    setOpticalFinish,
    setStudioMood,
    setCameraPreset,
    setTestMedium,
    setDrsOpen,
    runPolarSweep,
    captureSnapshot,
    exportSpecCard,
    copyShareLink,
    exportObj,
    exportGlb,
    exportSvgRibs,
    saveToVaultSlot,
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

    const engine = new HoloEngine(host, presetRef.current, {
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
      onFps: (nextFps) => {
        setFps(nextFps);
        if (engineRef.current) {
          setDiagnostics(engineRef.current.getRenderDiagnostics());
        }
      },
      onDynamics: (nextDynamics) => {
        setDynamics(nextDynamics);
        if (windRef.current.enabled) {
          audioRef.current?.updateWind(
            true,
            windRef.current.speedKmh,
            clamp01(nextDynamics.vibrationG / 1.5),
          );
        }
      },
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
      onCaliperChange: (nextCaliper) => setCaliper(nextCaliper),
      onTurntableChange: (active) => setTurntableActive(active),
    });

    engine.setBrush(brushRef.current);
    engine.setWind(windRef.current);
    engine.setSlicer(slicerRef.current);
    engine.setVisualMode(visualModeRef.current);
    engine.setOpticalFinish(opticalFinishRef.current);
    engine.setStudioMood(studioMoodRef.current);
    engine.setFlowVizMode(flowModeRef.current);
    engineRef.current = engine;
    const solver = new LbmSolver(96, 40);
    solver.updateMaskFromGeometry(engine.getCurrentGeometry(), windRef.current.angleOfAttackDeg);
    solver.setFlowParams(windRef.current.speedKmh, drsOpenRef.current);
    solver.resetFlow();
    lbmSolverRef.current = solver;
    setLbmSolver(solver);
    setCpProfile(
      computeChordPressureProfile(
        engine.getCurrentGeometry(),
        windRef.current.angleOfAttackDeg,
        drsOpenRef.current,
      ),
    );
    void loadVaultSlots().then((slots) => setVaultSlots(slots));
    setMetrics(engine.getMetrics());
    setBaselineMetrics(engine.getBaselineMetrics());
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
      onSpeechActive: (speaking) => {
        setVoiceSpeaking(speaking);
      },
      onTranscript: (transcript) => {
        setVoiceTranscript((prev) => (prev === transcript ? prev : transcript));
      },
      onUnmatched: (transcript) => {
        actionsRef.current.pushToast(
          `HEARD “${transcript}”`,
          "Try: “zoom right”, “wind 220”, “swan neck”, or “what’s the drag?”",
          "amber",
        );
      },
      onIntent: (intent: VoiceIntent, transcript: string) => {
        const a = actionsRef.current;
        const reply = (msg: string) => {
          a.pushToast(`VOICE · “${transcript}”`, msg, "emerald");
        };

        switch (intent.type) {
          case "camera-zoom":
            engine.zoomBy(intent.factor);
            audio.playTick();
            reply(intent.label);
            break;
          case "camera-pan":
            engine.panCameraBy(intent.dx, intent.dy);
            audio.playTick();
            reply(intent.label);
            break;
          case "camera-orbit":
            engine.turnCameraBy(intent.dTheta, intent.dPhi);
            audio.playTick();
            reply(intent.label);
            break;
          case "camera-focus":
            engine.focusRegion(intent.target);
            audio.playChime();
            reply(`Focused ${intent.label}`);
            break;
          case "camera-preset":
            a.setCameraPreset(intent.preset);
            break;
          case "turntable":
            engine.setTurntable(intent.enabled);
            reply(intent.enabled ? "Turntable spinning" : "Turntable stopped");
            break;
          case "wind":
            a.updateWind({ enabled: intent.enabled });
            reply(intent.enabled ? "Wind tunnel active" : "Wind paused");
            break;
          case "wind-speed": {
            const next =
              typeof intent.kmh === "number"
                ? intent.kmh
                : Math.max(20, Math.min(300, windRef.current.speedKmh + (intent.delta ?? 0)));
            a.updateWind({ enabled: true, speedKmh: next });
            reply(`Wind ${next} km/h`);
            break;
          }
          case "aoa":
            if (intent.optimal && polarSweepRef.current) {
              a.updateWind({ angleOfAttackDeg: polarSweepRef.current.optimalAoA });
              reply(`Optimal AoA ${polarSweepRef.current.optimalAoA}°`);
            } else if (typeof intent.deg === "number") {
              a.updateWind({ angleOfAttackDeg: intent.deg });
              reply(`Angle of attack ${intent.deg}°`);
            }
            break;
          case "flow-mode":
            a.setFlowMode(intent.mode);
            break;
          case "drs":
            a.setDrsOpen(intent.open);
            break;
          case "medium":
            a.setTestMedium(intent.medium);
            break;
          case "preset":
            a.selectPreset(intent.preset);
            break;
          case "finish":
            a.setOpticalFinish(intent.finish);
            break;
          case "mood":
            a.setStudioMood(intent.mood);
            break;
          case "tool":
            a.setTool(intent.tool);
            reply(`${intent.tool} tool`);
            break;
          case "brush-size": {
            const nextR = Math.max(0.1, Math.min(0.75, Number((brushRef.current.radius + intent.delta).toFixed(2))));
            a.updateBrush({ radius: nextR });
            reply(`Brush radius ${nextR.toFixed(2)}`);
            break;
          }
          case "model-scale": {
            const cur = engine.getDisplayScale();
            const nextS = intent.absolute ?? Math.max(0.6, Math.min(1.7, cur + (intent.delta ?? 0)));
            engine.setDisplayScale(nextS);
            reply(`Scale ${nextS.toFixed(2)}×`);
            break;
          }
          case "symmetry":
            if (brushRef.current.symmetry !== intent.enabled) a.toggleSymmetry();
            reply(intent.enabled ? "Mirror symmetry on" : "Mirror symmetry off");
            break;
          case "visual-mode":
            a.setVisualMode(intent.mode);
            reply(`${intent.mode} mode`);
            break;
          case "slicer-layer":
            a.setVisualMode("slicer");
            a.setSlicerLayer(intent.percent);
            reply(`Slice cut ${intent.percent}%`);
            break;
          case "exploded":
            setExplodedState(intent.enabled);
            engine.setExplodedView(intent.enabled);
            reply(intent.enabled ? "Exploded rib view" : "Shell assembled");
            break;
          case "compare":
            compareActiveRef.current = intent.enabled;
            setCompareActiveState(intent.enabled);
            engine.setCompareSplit(intent.enabled, compareSplitRef.current);
            reply(intent.enabled ? "Split compare active" : "Compare closed");
            break;
          case "ghost":
            setGhostCompareState(intent.enabled);
            engine.setGhostCompare(intent.enabled);
            reply(intent.enabled ? "Ghost mesh visible" : "Ghost mesh hidden");
            break;
          case "wake-slicer":
            setWakeSlicerState((prev) => {
              const next = { ...prev, enabled: intent.enabled };
              engine.setWakeSlicer(next);
              return next;
            });
            reply(intent.enabled ? "Wake slicer active" : "Wake slicer hidden");
            break;
          case "polar-sweep":
            a.runPolarSweep();
            break;
          case "optimize":
            a.triggerOptimize();
            break;
          case "undo":
            a.undo();
            reply("Undone");
            break;
          case "redo":
            a.redo();
            reply("Redone");
            break;
          case "reset":
            a.resetMesh();
            reply("Mesh reset");
            break;
          case "photo":
            a.captureSnapshot();
            break;
          case "spec-card":
            void a.exportSpecCard();
            break;
          case "copy-link":
            void a.copyShareLink();
            break;
          case "export-stl":
            a.exportStl();
            break;
          case "export-glb":
            void a.exportGlb();
            break;
          case "export-svg-ribs":
            a.exportSvgRibs();
            break;
          case "save-slot":
            void a.saveToVaultSlot(intent.slot);
            break;
          case "query": {
            const m = metricsRef.current;
            const diag = engine.getRenderDiagnostics();
            const activeName = customModelRef.current
              ? customModelRef.current.name
              : PRESET_BY_ID[presetRef.current].name;
            const answer =
              intent.topic === "drag"
                ? `Drag coefficient is ${m.dragCoefficient.toFixed(3)} Cd, creating ${m.dragForceNewtons.toFixed(2)} N of drag force in ${m.flowRegime.toLowerCase()} flow.`
                : intent.topic === "lift"
                  ? `Lift coefficient is ${(m.liftCoefficient ?? 0).toFixed(3)} Cl at ${windRef.current.angleOfAttackDeg}° angle of attack.`
                  : intent.topic === "efficiency"
                    ? `Glide efficiency is ${m.liftToDragRatio.toFixed(2)} L/D (Cd ${m.dragCoefficient.toFixed(3)} · Cl ${(m.liftCoefficient ?? 0).toFixed(3)}).`
                    : intent.topic === "stability"
                      ? `Stability score is ${Math.round(m.stabilityScore)}/100 — ${m.stabilityGrade} (${m.balanceScore.toFixed(0)}% balanced).`
                      : intent.topic === "stall"
                        ? `Current flow regime is ${m.flowRegime} with ${Math.round(m.turbulenceIndex)}% turbulence at ${windRef.current.angleOfAttackDeg}° AoA.`
                        : intent.topic === "weight"
                          ? `Estimated PLA print mass is ${m.massGrams.toFixed(1)} g across ${m.volumeCm3.toFixed(1)} cm³ volume.`
                          : intent.topic === "print-time"
                            ? `Estimated 3D print duration is ${formatDuration(m.printTimeMinutes)}.`
                            : intent.topic === "model"
                              ? `Active model is ${activeName} (${PRESET_BY_ID[presetRef.current].code}), ${m.triangleCount.toLocaleString()} triangles.`
                              : intent.topic === "wind-info"
                                ? `Wind tunnel is ${windRef.current.enabled ? `ON at ${windRef.current.speedKmh} km/h` : "OFF (Calm)"}, AoA ${windRef.current.angleOfAttackDeg}°, flow mode ${flowModeRef.current}.`
                                : `Reynolds number is ${(diag.reynolds / 1000).toFixed(0)}k at Mach ${diag.mach.toFixed(2)}.`;
            if (voiceAnswerTimerRef.current !== null) {
              window.clearTimeout(voiceAnswerTimerRef.current);
            }
            const nextAnsId = ++voiceAnswerIdRef.current;
            setVoiceAnswer({ id: nextAnsId, question: transcript, answer });
            voiceAnswerTimerRef.current = window.setTimeout(() => {
              setVoiceAnswer((curr) => (curr?.id === nextAnsId ? null : curr));
            }, 6800);
            break;
          }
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
      if (voiceAnswerTimerRef.current !== null) {
        window.clearTimeout(voiceAnswerTimerRef.current);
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
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      const target = event.target as HTMLElement | null;
      if (shouldIgnoreStageHotkey(target)) {
        return;
      }

      const key = event.key.toLowerCase();

      if (event.code === "Space" || key === " ") {
        event.preventDefault();
        actionsRef.current.triggerOptimize();
        return;
      }

      if (event.code === "KeyW" || key === "w") {
        event.preventDefault();
        actionsRef.current.toggleWind();
        return;
      }

      switch (key) {
        case "h":
          event.preventDefault();
          actionsRef.current.toggleHeatmap();
          break;
        case "s":
          event.preventDefault();
          actionsRef.current.toggleSymmetry();
          break;
        case "x":
          event.preventDefault();
          actionsRef.current.toggleExploded();
          break;
        case "c":
          event.preventDefault();
          actionsRef.current.toggleCompare();
          break;
        case "[":
          event.preventDefault();
          actionsRef.current.updateBrush({
            radius: Math.max(0.1, Number((brushRef.current.radius - 0.04).toFixed(2))),
          });
          audioRef.current?.playDetent((brushRef.current.radius - 0.1) / 0.65);
          break;
        case "]":
          event.preventDefault();
          actionsRef.current.updateBrush({
            radius: Math.min(0.75, Number((brushRef.current.radius + 0.04).toFixed(2))),
          });
          audioRef.current?.playDetent((brushRef.current.radius - 0.1) / 0.65);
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
        case "5":
        case "6":
        case "7":
        case "8": {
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

  const challengeEval = useMemo(
    () =>
      challengeActive
        ? evaluateAeroChallenge(preset, metrics, baselineMetrics)
        : null,
    [challengeActive, preset, metrics, baselineMetrics],
  );

  const state: HoloForgeState = {
    preset,
    customModel,
    activeTab,
    opticalFinish,
    customSurface,
    studioMood,
    stageStyle,
    cameraPreset,
    turntableActive,
    isRecordingClip,
    ghostCompare,
    baselineMetrics,
    wakeSlicer,
    polarSweep,
    challengeActive,
    challengeEval,
    caliper,
    interactionMode,
    visualMode,
    flowMode,
    testMedium,
    drsOpen,
    lbmSolver,
    cpProfile,
    diagnostics,
    vaultSlots,
    exploded,
    compareActive,
    compareSplit,
    ariaLiveMessage,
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
    voiceLang,
    voiceSpeaking,
    voiceMessage,
    voiceTranscript,
    voiceAnswer,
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
      setActiveTab,
      setOpticalFinish,
      updateCustomSurface,
      resetCustomSurface,
      setStudioMood,
      setStageStyle,
      setCameraPreset,
      toggleTurntable,
      captureSnapshot,
      recordTurntableClip,
      toggleGhostCompare,
      updateWakeSlicer,
      toggleWakeSlicer,
      runPolarSweep,
      toggleChallenge,
      toggleCaliper,
      clearCaliper,
      importCadFile,
      setInteractionMode,
      setVisualMode,
      setFlowMode,
      toggleExploded,
      toggleCompare,
      setCompareSplit,
      exportSpecCard,
      copyShareLink,
      playSliderDetent,
      setTestMedium,
      setDrsOpen,
      toggleDrs,
      exportObj,
      exportGlb,
      exportSvgRibs,
      saveToVaultSlot,
      loadFromVaultSlot,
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
      setRenderingPaused: (paused: boolean) =>
        engineRef.current?.setRenderingPaused(paused),
      toggleMute,
      toggleFullscreen,
      togglePip,
      setVoiceLang,
      toggleVoice,
    },
  };
}
