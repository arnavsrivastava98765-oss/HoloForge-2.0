import type {
  CameraPresetMeta,
  OpticalFinishMeta,
  PresetId,
  PresetMeta,
  SculptToolMeta,
  StageStyleMeta,
  StudioCustomSurface,
  StudioMoodMeta,
} from "./types";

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
    symmetryAxis: "z",
    hotkey: "1",
  },
  {
    id: "f1-front-wing",
    name: "F1 Front Wing",
    shortName: "F1 Wing",
    code: "GP-02 DF",
    description: "Multi-plane contoured aero wing with endplates",
    realWidthMm: 260,
    symmetryAxis: "z",
    hotkey: "2",
  },
  {
    id: "stealth-uav",
    name: "Stealth UAV Hull",
    shortName: "UAV Hull",
    code: "BWB-09",
    description: "Blended wing-body chevron fuselage",
    realWidthMm: 280,
    symmetryAxis: "z",
    hotkey: "3",
  },
  {
    id: "wrist-splint",
    name: "Ergonomic Wrist Splint",
    shortName: "Wrist Splint",
    code: "MED-04",
    description: "Contoured anatomical brace shell",
    realWidthMm: 210,
    symmetryAxis: "z",
    hotkey: "4",
  },
  {
    id: "swan-neck-wing",
    name: "GT3 Swan-Neck Wing",
    shortName: "Swan-Neck",
    code: "RS-05 GT",
    description: "Top-mounted gooseneck rear wing with DRS flap",
    realWidthMm: 270,
    symmetryAxis: "z",
    hotkey: "5",
  },
  {
    id: "ogival-delta",
    name: "Ogival Delta Wing",
    shortName: "Delta Wing",
    code: "M2-06 SST",
    description: "Concorde-inspired S-curve supersonic vortex delta",
    realWidthMm: 290,
    symmetryAxis: "z",
    hotkey: "6",
  },
  {
    id: "speedform-coupe",
    name: "Aero Speedform Coupe",
    shortName: "Speedform",
    code: "GT-07 CLY",
    description: "Sculpted hypercar wind-tunnel teardrop buck",
    realWidthMm: 300,
    symmetryAxis: "z",
    hotkey: "7",
  },
  {
    id: "ducted-fan",
    name: "VTOL Ducted Fan",
    shortName: "Ducted Fan",
    code: "EV-08 EDF",
    description: "Annular NACA bell-mouth intake shroud ring",
    realWidthMm: 200,
    symmetryAxis: "z",
    hotkey: "8",
  },
];

export const PRESET_BY_ID: Record<PresetId, PresetMeta> = {
  "drone-wing": PRESETS[0],
  "f1-front-wing": PRESETS[1],
  "stealth-uav": PRESETS[2],
  "wrist-splint": PRESETS[3],
  "swan-neck-wing": PRESETS[4],
  "ogival-delta": PRESETS[5],
  "speedform-coupe": PRESETS[6],
  "ducted-fan": PRESETS[7],
};

export interface TestMediumMeta {
  id: import("./types").TestMediumId;
  label: string;
  shortLabel: string;
  densityKgM3: number;
  kinematicViscosity: number;
  speedOfSoundMs: number;
}

export const TEST_MEDIUMS: readonly TestMediumMeta[] = [
  {
    id: "sea-level",
    label: "Sea Level Air (15°C)",
    shortLabel: "Air 15°C",
    densityKgM3: 1.225,
    kinematicViscosity: 1.48e-5,
    speedOfSoundMs: 340.3,
  },
  {
    id: "high-altitude",
    label: "High Altitude (3000m)",
    shortLabel: "Alt 3km",
    densityKgM3: 0.909,
    kinematicViscosity: 1.86e-5,
    speedOfSoundMs: 328.6,
  },
  {
    id: "cold-track",
    label: "Cold Track (5°C)",
    shortLabel: "Cold 5°C",
    densityKgM3: 1.269,
    kinematicViscosity: 1.38e-5,
    speedOfSoundMs: 334.4,
  },
  {
    id: "water-hydrofoil",
    label: "Water (Hydrofoil)",
    shortLabel: "Water",
    densityKgM3: 998.2,
    kinematicViscosity: 1.0e-6,
    speedOfSoundMs: 1481.0,
  },
];

export const SCULPT_TOOLS: readonly SculptToolMeta[] = [
  { id: "pull", label: "Pull", hint: "Extrude along surface normal" },
  { id: "carve", label: "Carve", hint: "Indent inward into mesh" },
  { id: "inflate", label: "Inflate", hint: "Expand radially along vertices" },
  { id: "smooth", label: "Smooth", hint: "Laplacian surface fairing" },
  { id: "crease", label: "Crease", hint: "Pinch sharp leading edges & ridges" },
  { id: "flatten", label: "Flatten", hint: "Level surface onto local tangent plane" },
];

export const OPTICAL_FINISHES: readonly OpticalFinishMeta[] = [
  {
    id: "champagne-glass",
    label: "Frosted Champagne Glass",
    shortLabel: "Champagne",
    swatch: "linear-gradient(135deg, #271e15 0%, #c89d5e 58%, #f8e5c4 100%)",
    accent: "#E5B46C",
    hint: "Half-transparent frosted smoked obsidian-champagne optical glass",
  },
  {
    id: "smoked-carbon",
    label: "Smoked Carbon Weave",
    shortLabel: "Carbon",
    swatch: "linear-gradient(135deg, #0b0d11 0%, #262c36 52%, #687385 100%)",
    accent: "#A6B4C8",
    hint: "2x2 aerospace twill carbon weave sealed in clearcoat resin",
  },
  {
    id: "liquid-chrome",
    label: "Liquid Chrome Alloy",
    shortLabel: "Chrome",
    swatch: "linear-gradient(135deg, #2c3442 0%, #c7d4e6 50%, #ffffff 100%)",
    accent: "#E6EFFA",
    hint: "Mirror-polished mercury alloy with high-contrast softbox bands",
  },
  {
    id: "sapphire-crystal",
    label: "Deep Sapphire Crystal",
    shortLabel: "Sapphire",
    swatch: "linear-gradient(135deg, #071630 0%, #2468c8 56%, #94d8ff 100%)",
    accent: "#6BC4FA",
    hint: "High-IOR cobalt optical crystal with prismatic edge dispersion",
  },
  {
    id: "rose-titanium",
    label: "Brushed Rose Titanium",
    shortLabel: "Rose Ti",
    swatch: "linear-gradient(135deg, #2d1814 0%, #c47458 56%, #f4cbb6 100%)",
    accent: "#E5987C",
    hint: "Anisotropic lathe-brushed aerospace rose-copper titanium",
  },
  {
    id: "emerald-crystal",
    label: "Imperial Emerald Crystal",
    shortLabel: "Emerald",
    swatch: "linear-gradient(135deg, #041d15 0%, #169868 55%, #9af5ce 100%)",
    accent: "#4BE3A6",
    hint: "Jewel-cut malachite optical crystal with emerald internal depth",
  },
  {
    id: "aurora-opal",
    label: "Aurora Opal Pearl",
    shortLabel: "Aurora Opal",
    swatch: "linear-gradient(135deg, #1b2238 0%, #98c5ff 44%, #f4b7e8 76%, #a8ffe4 100%)",
    accent: "#C6DCFF",
    hint: "Iridescent mother-of-pearl glass shifting rose, mint & glacier",
  },
  {
    id: "crimson-ruby",
    label: "Crimson Ruby Glass",
    shortLabel: "Ruby Glass",
    swatch: "linear-gradient(135deg, #26050b 0%, #c8223d 56%, #ff9ea8 100%)",
    accent: "#F45B74",
    hint: "Smoked pomegranate-ruby crystal with warm carmine edge fire",
  },
  {
    id: "forged-gold-carbon",
    label: "Forged Gold Carbon",
    shortLabel: "Forged Gold",
    swatch: "linear-gradient(135deg, #090a0d 0%, #2b2924 46%, #e2b254 78%, #14161b 100%)",
    accent: "#E8BA5C",
    hint: "Chopped aerospace forged carbon inlaid with 24k gold flakes",
  },
  {
    id: "cobalt-stealth",
    label: "Anodized Cobalt Stealth",
    shortLabel: "Cobalt Ti",
    swatch: "linear-gradient(135deg, #070d1b 0%, #1d428a 56%, #689ef8 100%)",
    accent: "#609BF8",
    hint: "Matte satin-anodized deep stealth cobalt titanium alloy",
  },
];

export const STUDIO_MOODS: readonly StudioMoodMeta[] = [
  {
    id: "obsidian-noir",
    label: "Obsidian Wind Bay",
    shortLabel: "Obsidian",
    swatch: "linear-gradient(135deg, #030406 0%, #1d222c 62%, #d8a258 100%)",
    hint: "Pure obsidian wind-tunnel bay with razor overhead softboxes & tungsten rim",
  },
  {
    id: "golden-atelier",
    label: "Golden Atelier",
    shortLabel: "Golden",
    swatch: "linear-gradient(135deg, #1b140c 0%, #e4b56a 100%)",
    hint: "Warm champagne softboxes, cool cyclorama fill & golden caustics",
  },
  {
    id: "arctic-studio",
    label: "Arctic Studio",
    shortLabel: "Arctic",
    swatch: "linear-gradient(135deg, #0d1a2c 0%, #9fd2ff 100%)",
    hint: "High-key platinum softboxes, glacier reflections & diamond caustics",
  },
  {
    id: "sunset-atelier",
    label: "Sunset Atelier",
    shortLabel: "Sunset",
    swatch: "linear-gradient(135deg, #21101d 0%, #ea7846 65%, #ffd28d 100%)",
    hint: "Golden-hour amber key strips with twilight indigo cyclorama fill",
  },
  {
    id: "emerald-vault",
    label: "Emerald Vault",
    shortLabel: "Emerald",
    swatch: "linear-gradient(135deg, #051612 0%, #26b884 100%)",
    hint: "Museum jade softboxes with deep malachite mirror floor caustics",
  },
  {
    id: "cyber-neon",
    label: "Cyber Neon Rain",
    shortLabel: "Neon",
    swatch: "linear-gradient(135deg, #0d0a24 0%, #22d3ee 52%, #c048ff 100%)",
    hint: "Dual architectural cyan-and-violet strip lights over wet obsidian mirror",
  },
  {
    id: "deep-space",
    label: "Deep Space Void",
    shortLabel: "Space",
    swatch: "linear-gradient(135deg, #020308 0%, #3b5392 65%, #e2eeff 100%)",
    hint: "Razor starlight key beam suspended over cosmic obsidian void",
  },
];

export const STAGE_STYLES: readonly StageStyleMeta[] = [
  {
    id: "emitter",
    label: "Emitter",
    hint: "Signature machined titanium projector ring with optical lens & gimbals",
  },
  {
    id: "monolith",
    label: "Monolith",
    hint: "Beveled dark-obsidian museum plinth with recessed halo light slit",
  },
  {
    id: "halo-ring",
    label: "Halo Ring",
    hint: "Ultra-minimal floating glass ring maximizing mirror floor reflections",
  },
];

export const CUSTOM_TINT_CHIPS: readonly {
  label: string;
  baseHex: string;
  rimHex: string;
}[] = [
  { label: "Champagne", baseHex: "#2a1d11", rimHex: "#f2c475" },
  { label: "Emerald", baseHex: "#083022", rimHex: "#4ee8a8" },
  { label: "Sapphire", baseHex: "#0d2864", rimHex: "#76ceff" },
  { label: "Crimson", baseHex: "#3a0b15", rimHex: "#ff667e" },
  { label: "Amethyst", baseHex: "#24113d", rimHex: "#c98bff" },
  { label: "Glacier", baseHex: "#162638", rimHex: "#d8f2ff" },
];

export const DEFAULT_CUSTOM_SURFACE: StudioCustomSurface = {
  customColorEnabled: false,
  baseTintHex: "#2a1d11",
  rimAccentHex: "#f2c475",
  opacityMultiplier: 1.0,
  glowMultiplier: 1.0,
  frostMultiplier: 1.0,
};

export const CAMERA_PRESETS: readonly CameraPresetMeta[] = [
  { id: "hero", label: "Hero", hint: "Balanced 3/4 wind-tunnel gallery angle" },
  { id: "leading-edge", label: "Edge", hint: "Low macro sweep across the leading edge & clearcoat reflections" },
  { id: "vortex", label: "Vortex", hint: "Rear 3/4 angle showcasing helical wingtip vortices" },
  { id: "mirror-glide", label: "Glide", hint: "Low grazing shot over the mirror floor & wing shadow" },
  { id: "macro-ribs", label: "Macro", hint: "Close inspection of surface weave & internal spars" },
  { id: "aero-plan", label: "Planform", hint: "Elevated aerodynamic planform & streamline view" },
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
