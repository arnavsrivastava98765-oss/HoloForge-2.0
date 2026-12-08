import type { PresetId, PresetMeta, SculptToolMeta } from "./types";

export const SDF_RESOLUTION = 32;
export const HISTORY_LIMIT = 20;
export const PLA_DENSITY_GRAMS_PER_CM3 = 1.24;
export const SCENE_UNITS_TO_CM = 10;
export const PARTICLE_COUNT = 3800;

export const PRESETS: readonly PresetMeta[] = [
  {
    id: "drone-wing",
    name: "Drone Airfoil Wing",
    shortName: "Drone Wing",
    code: "MK-I AERO",
    description: "Swept NACA-profile wing with dihedral & washout",
    realWidthMm: 240,
    hotkey: "1",
  },
  {
    id: "f1-front-wing",
    name: "F1 Front Wing",
    shortName: "F1 Wing",
    code: "GP-02 DF",
    description: "Multi-plane contoured aero wing with endplates",
    realWidthMm: 260,
    hotkey: "2",
  },
  {
    id: "stealth-uav",
    name: "Stealth UAV Hull",
    shortName: "UAV Hull",
    code: "BWB-09",
    description: "Blended wing-body chevron fuselage",
    realWidthMm: 280,
    hotkey: "3",
  },
  {
    id: "wrist-splint",
    name: "Ergonomic Wrist Splint",
    shortName: "Wrist Splint",
    code: "MED-04",
    description: "Contoured anatomical brace shell",
    realWidthMm: 210,
    hotkey: "4",
  },
  {
    id: "clay-sphere",
    name: "Holographic Clay Sphere",
    shortName: "Clay Sphere",
    code: "CORE-00",
    description: "High-res welded sculpting primitive",
    realWidthMm: 140,
    hotkey: "5",
  },
];

export const PRESET_BY_ID: Record<PresetId, PresetMeta> = {
  "drone-wing": PRESETS[0],
  "f1-front-wing": PRESETS[1],
  "stealth-uav": PRESETS[2],
  "wrist-splint": PRESETS[3],
  "clay-sphere": PRESETS[4],
};

export const SCULPT_TOOLS: readonly SculptToolMeta[] = [
  { id: "pull", label: "Pull", hint: "Extrude along surface normal" },
  { id: "carve", label: "Carve", hint: "Indent inward into mesh" },
  { id: "inflate", label: "Inflate", hint: "Expand radially along vertices" },
  { id: "smooth", label: "Smooth", hint: "Laplacian surface fairing" },
];

export const HOTKEY_HINTS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "W", label: "Wind" },
  { key: "H", label: "Heatmap" },
  { key: "S", label: "Symmetry" },
  { key: "L", label: "Slicer" },
  { key: "Space", label: "Streamline" },
  { key: "Z/Y", label: "Undo/Redo" },
  { key: "E", label: "STL" },
];
