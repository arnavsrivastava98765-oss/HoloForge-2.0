import type { Vector3 } from "three";

export type PresetId =
  | "drone-wing"
  | "f1-front-wing"
  | "stealth-uav"
  | "wrist-splint"
  | "swan-neck-wing"
  | "ogival-delta"
  | "speedform-coupe"
  | "ducted-fan";

export type TestMediumId =
  | "sea-level"
  | "high-altitude"
  | "cold-track"
  | "water-hydrofoil";

export type SculptTool =
  | "pull"
  | "carve"
  | "inflate"
  | "smooth"
  | "crease"
  | "flatten";

export type ControlTab = "sculpt" | "aero" | "studio";

export type VisualMode = "hologram" | "heatmap" | "slicer";

export type InteractionMode = "mouse" | "hand";

export type RendererStatus = "initializing" | "ready" | "lost" | "restored";

export type SmokeRakeMode = "vertical" | "grid" | "wingtip";

export type FlowVizMode = "vapor" | "speed" | "vortex";

export type FlowRegime = "Laminar" | "Transitional" | "Turbulent" | "Separated";

export type StabilityGrade =
  | "Rock Solid"
  | "Steady"
  | "Minor Buffet"
  | "Unstable"
  | "Critical Flutter";

export type OpticalFinishId =
  | "champagne-glass"
  | "smoked-carbon"
  | "liquid-chrome"
  | "sapphire-crystal"
  | "rose-titanium"
  | "emerald-crystal"
  | "aurora-opal"
  | "crimson-ruby"
  | "forged-gold-carbon"
  | "cobalt-stealth";

export type StudioMoodId =
  | "obsidian-noir"
  | "golden-atelier"
  | "arctic-studio"
  | "sunset-atelier"
  | "emerald-vault"
  | "cyber-neon"
  | "deep-space";

export type StageStyleId = "emitter" | "monolith" | "halo-ring";

export interface StudioCustomSurface {
  customColorEnabled: boolean;
  baseTintHex: string;
  rimAccentHex: string;
  opacityMultiplier: number;
  glowMultiplier: number;
  frostMultiplier: number;
}

export type CameraPresetId =
  | "hero"
  | "leading-edge"
  | "vortex"
  | "mirror-glide"
  | "macro-ribs"
  | "aero-plan";

export type ChallengeGrade = "C" | "B" | "A" | "S-Spec";

export type SymmetryAxis = "x" | "z";

export interface BrushSettings {
  tool: SculptTool;
  radius: number;
  strength: number;
  symmetry: boolean;
}

export interface WindSettings {
  enabled: boolean;
  speedKmh: number;
  angleOfAttackDeg: number;
  rakeMode: SmokeRakeMode;
  rakeOffset: number;
  smokeDensity: number;
}

export interface SlicerSettings {
  enabled: boolean;
  layerPercent: number;
}

export interface WakeSlicerSettings {
  enabled: boolean;
  /** Normalized airflow station from -1 (upstream nose) to +1 (downstream wake). */
  station: number;
}

export interface BoundsMm {
  width: number;
  height: number;
  depth: number;
}

export type LeanDirection = "Balanced" | "Port" | "Stbd";

export interface ShakeDriverBreakdown {
  dragLoad: number;
  sizeLoad: number;
  imbalanceLoad: number;
  sizeMultiplier: number;
  leanDirection: LeanDirection;
}

export interface AeroMetricsSnapshot {
  dragCoefficient: number;
  liftCoefficient?: number;
  liftToDragRatio: number;
  frontalAreaCm2: number;
  volumeCm3: number;
  massGrams: number;
  printTimeMinutes: number;
  triangleCount: number;
  boundsMm: BoundsMm;
  turbulenceIndex: number;
  flowRegime: FlowRegime;
  dragForceNewtons: number;
  wakeIntensity: number;
  stabilityScore: number;
  stabilityGrade: StabilityGrade;
  asymmetrySigned: number;
  balanceScore: number;
  dragDelta: number;
  sampledAt: number;
}

export interface AeroDynamicsSnapshot {
  dragDisplacementMm: number;
  vibrationG: number;
  pitchDeg: number;
  rollDeg: number;
  yawDeg: number;
  flutterWarning: boolean;
  autoSteadyActive: boolean;
  drivers: ShakeDriverBreakdown;
  shakeHistory: readonly number[];
}

export interface BaselineMetrics {
  dragCoefficient: number;
  liftToDragRatio: number;
}

export interface PolarSample {
  aoaDeg: number;
  cd: number;
  cl: number;
  ld: number;
  flowRegime: FlowRegime;
}

export interface PolarSweepResult {
  points: readonly PolarSample[];
  optimalAoA: number;
  peakLd: number;
  stallAoA: number;
  minCd: number;
}

export interface AeroChallengeTarget {
  presetId: PresetId;
  title: string;
  brief: string;
  targetCd: number;
  targetLd: number;
  minStability: number;
}

export interface AeroChallengeEvaluation {
  target: AeroChallengeTarget;
  cdProgress: number;
  ldProgress: number;
  stabilityMet: boolean;
  overallProgress: number;
  grade: ChallengeGrade;
  completed: boolean;
}

export interface CaliperState {
  enabled: boolean;
  pointA: [number, number, number] | null;
  pointB: [number, number, number] | null;
  distanceMm: number | null;
  deltaMm: BoundsMm | null;
}

export interface CustomModelMeta {
  name: string;
  format: "stl" | "obj";
  realWidthMm: number;
  triangleCount: number;
}

export interface BrushHit {
  point: Vector3;
  normal: Vector3;
  distance: number;
}

export interface ExportSummary {
  filename: string;
  byteLength: number;
  triangleCount: number;
  massGrams: number;
  boundsMm: BoundsMm;
}

export interface EngineCallbacks {
  onMetrics: (metrics: AeroMetricsSnapshot) => void;
  onBrushHit: (hit: BrushHit | null) => void;
  onGeometryChanged: () => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

export interface PresetMeta {
  id: PresetId;
  name: string;
  shortName: string;
  code: string;
  description: string;
  realWidthMm: number;
  symmetryAxis: SymmetryAxis;
  hotkey: "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
}

export interface SculptToolMeta {
  id: SculptTool;
  label: string;
  hint: string;
}

export interface OpticalFinishMeta {
  id: OpticalFinishId;
  label: string;
  shortLabel: string;
  swatch: string;
  accent: string;
  hint: string;
}

export interface StudioMoodMeta {
  id: StudioMoodId;
  label: string;
  shortLabel: string;
  swatch: string;
  hint: string;
}

export interface StageStyleMeta {
  id: StageStyleId;
  label: string;
  hint: string;
}

export interface CameraPresetMeta {
  id: CameraPresetId;
  label: string;
  hint: string;
}

export interface HudToast {
  id: number;
  title: string;
  detail: string;
  tone: "cyan" | "emerald" | "amber" | "violet";
}
