import type { Vector3 } from "three";

export type PresetId =
  | "drone-wing"
  | "f1-front-wing"
  | "stealth-uav"
  | "wrist-splint"
  | "clay-sphere";

export type SculptTool = "pull" | "carve" | "inflate" | "smooth";

export type VisualMode = "hologram" | "heatmap" | "slicer";

export type InteractionMode = "mouse" | "hand";

export type RendererStatus = "initializing" | "ready" | "lost" | "restored";

export type SmokeRakeMode = "vertical" | "grid" | "wingtip";

export type FlowRegime = "Laminar" | "Transitional" | "Turbulent" | "Separated";

export type StabilityGrade =
  | "Rock Solid"
  | "Steady"
  | "Minor Buffet"
  | "Unstable"
  | "Critical Flutter";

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
  hotkey: "1" | "2" | "3" | "4" | "5";
}

export interface SculptToolMeta {
  id: SculptTool;
  label: string;
  hint: string;
}

export interface HudToast {
  id: number;
  title: string;
  detail: string;
  tone: "cyan" | "emerald" | "amber" | "violet";
}
