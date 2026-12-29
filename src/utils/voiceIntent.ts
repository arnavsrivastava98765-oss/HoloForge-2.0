import type {
  CameraPresetId,
  FlowVizMode,
  OpticalFinishId,
  PresetId,
  SculptTool,
  StudioMoodId,
  TestMediumId,
  VisualMode,
} from "../types";

export type VoiceFocusTarget = "left" | "right" | "nose" | "tail" | "center";
export type VoiceQueryTopic =
  | "drag"
  | "lift"
  | "efficiency"
  | "stability"
  | "stall"
  | "weight"
  | "print-time"
  | "reynolds"
  | "model"
  | "wind-info";

export type VoiceIntent =
  | { type: "camera-zoom"; factor: number; label: string }
  | { type: "camera-pan"; dx: number; dy: number; label: string }
  | { type: "camera-orbit"; dTheta: number; dPhi: number; label: string }
  | { type: "camera-focus"; target: VoiceFocusTarget; label: string }
  | { type: "camera-preset"; preset: CameraPresetId; label: string }
  | { type: "turntable"; enabled: boolean }
  | { type: "wind"; enabled: boolean }
  | { type: "wind-speed"; kmh?: number; delta?: number }
  | { type: "aoa"; deg?: number; optimal?: boolean }
  | { type: "flow-mode"; mode: FlowVizMode }
  | { type: "drs"; open: boolean }
  | { type: "medium"; medium: TestMediumId }
  | { type: "preset"; preset: PresetId }
  | { type: "finish"; finish: OpticalFinishId }
  | { type: "mood"; mood: StudioMoodId }
  | { type: "tool"; tool: SculptTool }
  | { type: "brush-size"; delta: number }
  | { type: "model-scale"; delta?: number; absolute?: number }
  | { type: "symmetry"; enabled: boolean }
  | { type: "visual-mode"; mode: VisualMode }
  | { type: "slicer-layer"; percent: number }
  | { type: "exploded"; enabled: boolean }
  | { type: "compare"; enabled: boolean }
  | { type: "ghost"; enabled: boolean }
  | { type: "wake-slicer"; enabled: boolean }
  | { type: "polar-sweep" }
  | { type: "optimize" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" }
  | { type: "photo" }
  | { type: "spec-card" }
  | { type: "copy-link" }
  | { type: "export-stl" }
  | { type: "export-glb" }
  | { type: "export-svg-ribs" }
  | { type: "save-slot"; slot: "A" | "B" | "C" }
  | { type: "query"; topic: VoiceQueryTopic };

const WORD_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  fifty: 50,
  hundred: 100,
};

/** Normalizes phonetic SpeechRecognition mishearings for international/Indian/UK accents. */
export function normalizeTranscript(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[.,!?;:]+/g, " ")
    .replace(/\b(f\s*one|formula\s*one|formula\s*1|eff\s*one)\b/g, "f1")
    .replace(/\b(a\s*o\s*a|angle\s*of\s*attack)\b/g, "aoa")
    .replace(/\b(heat\s*map|heats\s*map|thermal\s*map|hit\s*map)\b/g, "heatmap")
    .replace(/\b(d\s*r\s*s|the\s*ars|drs)\b/g, "drs")
    .replace(/\b(s\s*t\s*l)\b/g, "stl")
    .replace(/\b(g\s*l\s*b|gltf)\b/g, "glb")
    .replace(/\b(s\s*v\s*g)\b/g, "svg")
    .replace(/\b(swan\s*neck|gooseneck|goose\s*neck|gt\s*3|gt\s*three)\b/g, "swanneck")
    .replace(/\b(stream\s*line|auto\s*streamline|optimise)\b/g, "optimize")
    .replace(/\b(air\s*flow)\b/g, "airflow")
    .replace(/\b(zoon|zoom\s*inn|assume|room|sum)\s+(in|inn)\b/g, "zoom in")
    .replace(/\b(zoon|room|sum|zoom)\s+(out|now|down)\b/g, "zoom out")
    .replace(/\b(do\s*min|joom\s*in)\b/g, "zoom in")
    .replace(/\b(joom\s*out)\b/g, "zoom out")
    .replace(/\b(turn|move|go|look|rotate|tilt|shift|pan|spin|swing|done|tone|moov|movie)\s+(it\s+|this\s+|the\s+|a\s+|bit\s+|to\s+|slightly\s+)*(write|ride|rite|bright|alright|lite)\b/g, "$1 right")
    .replace(/\b(turn|move|go|look|rotate|tilt|shift|pan|spin|swing|done|tone|moov|movie)\s+(it\s+|this\s+|the\s+|a\s+|bit\s+|to\s+|slightly\s+)*(lift|laughed|loft|laft|lefft)\b/g, "$1 left")
    .replace(/\b(done|tone)\s+(right|left|up|down)\b/g, "turn $2")
    .replace(/\b(negative|minus)\s+(\d+)/g, "-$2")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSignedNumber(text: string): number | null {
  const m = text.match(/(-?\d+(?:\.\d+)?)/);
  if (m) {
    const val = Number(m[1]);
    return Number.isFinite(val) ? val : null;
  }
  const neg = /\b(minus|negative)\b/.test(text);
  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`).test(text)) {
      return neg ? -val : val;
    }
  }
  return null;
}

const wantsOff = (t: string): boolean =>
  /\b(off|stop|close|hide|disable|no|pause|exit|quit|assemble|without)\b/.test(t);

const wantsOn = (t: string): boolean =>
  /\b(on|start|open|show|enable|activate|turn on|play|begin)\b/.test(t);

/**
 * Parses natural spoken English into explicit, deterministic studio commands.
 * Covers 100+ spatial navigation, sculpting, aero physics, model, material,
 * export, vault, and live telemetry Q&A intents.
 */
export function parseVoiceIntent(rawTranscript: string): VoiceIntent | null {
  const t = normalizeTranscript(rawTranscript);
  if (!t || t.length < 2) return null;

  // 1. Live Engineering Telemetry Q&A (silent live-typed answer!)
  if (/\b(what'?s|what is|which|tell me|read|how much|how high|how fast|check|is it)\b/.test(t) || /\?$/.test(rawTranscript.trim())) {
    if (/\b(drag|cd)\b/.test(t)) return { type: "query", topic: "drag" };
    if (/\b(lift|cl)\b/.test(t)) return { type: "query", topic: "lift" };
    if (/\b(efficiency|ratio|glide|l\/d|ld)\b/.test(t)) return { type: "query", topic: "efficiency" };
    if (/\b(stable|stability|shake|flutter|balance)\b/.test(t)) return { type: "query", topic: "stability" };
    if (/\b(stall|separate|separation)\b/.test(t)) return { type: "query", topic: "stall" };
    if (/\b(weight|mass|heavy|grams)\b/.test(t)) return { type: "query", topic: "weight" };
    if (/\b(print\s*time|how long|duration)\b/.test(t)) return { type: "query", topic: "print-time" };
    if (/\b(reynolds|mach|density)\b/.test(t)) return { type: "query", topic: "reynolds" };
    if (/\b(model|wing|preset|name|this)\b/.test(t)) return { type: "query", topic: "model" };
    if (/\b(wind|speed|aoa|angle)\b/.test(t)) return { type: "query", topic: "wind-info" };
  }

  // 2. Explicit Spatial Wingtip/Feature Focus ("zoom to the right wing", "focus nose")
  if (/\b(focus|look\s+at|check|show|zoom)\b/.test(t)) {
    if (/\b(right\s*wing|right\s*tip|starboard|right\s*side)\b/.test(t)) {
      return { type: "camera-focus", target: "right", label: "Right wingtip" };
    }
    if (/\b(left\s*wing|left\s*tip|port\s*wing|left\s*side)\b/.test(t)) {
      return { type: "camera-focus", target: "left", label: "Left wingtip" };
    }
    if (/\b(nose|front\s*edge|leading\s*edge|tip\s*front)\b/.test(t)) {
      return { type: "camera-focus", target: "nose", label: "Leading edge nose" };
    }
    if (/\b(tail|rear\s*edge|trailing\s*edge|wake)\b/.test(t)) {
      return { type: "camera-focus", target: "tail", label: "Trailing wake" };
    }
    if (/\b(center|centre|middle|home|reset\s*(camera|view))\b/.test(t)) {
      return { type: "camera-focus", target: "center", label: "Center Hero view" };
    }
  }

  // 3. High-Sensitivity Explicit Zoom In / Zoom Out (tolerates extra words)
  if (/\b(zoom\s*in|closer|step\s*in|magnify|get\s*closer)\b/.test(t)) {
    const big = /\b(a\s*lot|more|much|way|super|really|fast|big)\b/.test(t);
    return { type: "camera-zoom", factor: big ? 1.56 : 1.34, label: big ? "Zoom in far" : "Zoom in" };
  }
  if (/\b(zoom\s*out|further|farther|pull\s*back|step\s*back|back\s*up)\b/.test(t)) {
    const big = /\b(a\s*lot|more|much|way|super|really|fast|big)\b/.test(t);
    return { type: "camera-zoom", factor: big ? 0.58 : 0.72, label: big ? "Zoom out far" : "Zoom out" };
  }

  // 4. High-Sensitivity Pan / Slide (explicit pan words)
  if (/\b(pan|slide)\b/.test(t)) {
    if (/\bleft\b/.test(t)) return { type: "camera-pan", dx: -1.15, dy: 0, label: "Pan left" };
    if (/\bright\b/.test(t)) return { type: "camera-pan", dx: 1.15, dy: 0, label: "Pan right" };
    if (/\bup|higher\b/.test(t)) return { type: "camera-pan", dx: 0, dy: 0.72, label: "Pan up" };
    if (/\bdown|lower\b/.test(t)) return { type: "camera-pan", dx: 0, dy: -0.72, label: "Pan down" };
  }

  // 5. High-Sensitivity Direct Turn / Move / Rotate (matches ANY extra filler words!)
  // e.g. "turn it right", "bro move left please", "can you rotate this wing up"
  if (/\b(turn|rotate|move|orbit|swing|twist|shift|tilt|go|look|zoom)\b/.test(t)) {
    const small = /\b(little|bit|slightly|tiny|small)\b/.test(t);
    const yawStep = small ? 0.62 : 1.12;
    const pitchStep = small ? 0.28 : 0.48;
    if (/\bright\b/.test(t)) return { type: "camera-orbit", dTheta: yawStep, dPhi: 0, label: "Turn right" };
    if (/\bleft\b/.test(t)) return { type: "camera-orbit", dTheta: -yawStep, dPhi: 0, label: "Turn left" };
    if (/\bup|above|higher\b/.test(t)) return { type: "camera-orbit", dTheta: 0, dPhi: -pitchStep, label: "Tilt up" };
    if (/\bdown|below|lower\b/.test(t)) return { type: "camera-orbit", dTheta: 0, dPhi: pitchStep, label: "Tilt down" };
    if (/\baround|flip|180\b/.test(t)) return { type: "camera-orbit", dTheta: 2.1, dPhi: 0, label: "Turn around" };
  }

  // 5. Cinema Camera Presets & Turntable
  if (/\b(stop\s*spin|stop\s*spinning|stop\s*turntable|freeze\s*camera|turntable\s*off)\b/.test(t)) {
    return { type: "turntable", enabled: false };
  }
  if (/\b(turntable|spin|auto\s*rotate|showcase\s*mode|keep\s*spinning)\b/.test(t)) {
    return { type: "turntable", enabled: !wantsOff(t) };
  }
  if (/\b(top\s*view|aero\s*plan|overhead|from\s*above|bird)\b/.test(t)) {
    return { type: "camera-preset", preset: "aero-plan", label: "Aero Plan" };
  }
  if (/\b(front\s*view|head\s*on|leading\s*view)\b/.test(t)) {
    return { type: "camera-preset", preset: "leading-edge", label: "Leading Edge" };
  }
  if (/\b(macro|ribs?\s*view|close\s*up|detail\s*view)\b/.test(t)) {
    return { type: "camera-preset", preset: "macro-ribs", label: "Macro Ribs" };
  }
  if (/\b(mirror\s*glide|low\s*angle|reflection\s*view)\b/.test(t)) {
    return { type: "camera-preset", preset: "mirror-glide", label: "Mirror Glide" };
  }
  if (/\b(vortex\s*view|rear\s*view|behind\s*view)\b/.test(t)) {
    return { type: "camera-preset", preset: "vortex", label: "Vortex View" };
  }
  if (/\b(hero\s*view|default\s*view|reset\s*camera|reset\s*view|center\s*view)\b/.test(t)) {
    return { type: "camera-preset", preset: "hero", label: "Hero View" };
  }

  // 6. All 8 Exclusive Models
  if (/\b(swanneck|rear\s*wing|hypercar\s*wing|le\s*mans)\b/.test(t)) {
    return { type: "preset", preset: "swan-neck-wing" };
  }
  if (/\b(delta|concorde|ogival|supersonic|mach\s*2)\b/.test(t)) {
    return { type: "preset", preset: "ogival-delta" };
  }
  if (/\b(speedform|coupe|porsche|car|valkyrie|clay\s*buck|hypercar)\b/.test(t)) {
    return { type: "preset", preset: "speedform-coupe" };
  }
  if (/\b(ducted|fan|vtol|evtol|shroud|rotor|ring\s*model)\b/.test(t)) {
    return { type: "preset", preset: "ducted-fan" };
  }
  if (/\b(f1|race\s*car|gp)\b/.test(t)) {
    return { type: "preset", preset: "f1-front-wing" };
  }
  if (/\b(stealth|uav|chevron|bwb|jet)\b/.test(t)) {
    return { type: "preset", preset: "stealth-uav" };
  }
  if (/\b(splint|wrist|brace|medical)\b/.test(t)) {
    return { type: "preset", preset: "wrist-splint" };
  }
  if (/\b(drone|airfoil|mk\s*1)\b/.test(t)) {
    return { type: "preset", preset: "drone-wing" };
  }

  // 7. DRS Flap & Test Medium (Reynolds / Hydrofoil)
  if (/\bdrs|flap\b/.test(t)) {
    return { type: "drs", open: wantsOn(t) || /\b(flat|high\s*speed)\b/.test(t) || !wantsOff(t) };
  }
  if (/\b(water|hydrofoil|underwater|submarine|ocean)\b/.test(t)) {
    return { type: "medium", medium: "water-hydrofoil" };
  }
  if (/\b(altitude|mountain|thin\s*air|high\s*alt)\b/.test(t)) {
    return { type: "medium", medium: "high-altitude" };
  }
  if (/\b(cold\s*track|winter|cold\s*air)\b/.test(t)) {
    return { type: "medium", medium: "cold-track" };
  }
  if (/\b(sea\s*level|normal\s*air|standard\s*air)\b/.test(t)) {
    return { type: "medium", medium: "sea-level" };
  }

  // 8. Flow Mode, Wind Speed, AoA & Explicit Wind ON/OFF
  if (/\b(speed\s*map|velocity\s*map|thermal\s*smoke)\b/.test(t)) {
    return { type: "flow-mode", mode: "speed" };
  }
  if (/\b(vortex\s*mode|vortex\s*cores|show\s*vortices|turbulence\s*smoke)\b/.test(t)) {
    return { type: "flow-mode", mode: "vortex" };
  }
  if (/\b(normal\s*smoke|vapor\s*mode|vapour|silver\s*smoke)\b/.test(t)) {
    return { type: "flow-mode", mode: "vapor" };
  }
  if (/\b(optimal\s*(aoa|angle)|best\s*angle)\b/.test(t)) {
    return { type: "aoa", optimal: true };
  }
  if (/\b(level\s*wing|flat\s*angle|zero\s*angle|zero\s*aoa)\b/.test(t)) {
    return { type: "aoa", deg: 0 };
  }
  if (/\b(aoa|angle|pitch)\b/.test(t)) {
    const n = extractSignedNumber(t);
    if (n !== null) return { type: "aoa", deg: Math.max(-20, Math.min(20, Math.round(n))) };
  }
  if (/\b(wind|airflow|speed)\b/.test(t)) {
    const n = extractSignedNumber(t);
    if (n !== null && n >= 10) {
      return { type: "wind-speed", kmh: Math.max(20, Math.min(300, Math.round(n))) };
    }
    if (/\b(faster|increase|higher|boost|more)\b/.test(t)) {
      return { type: "wind-speed", delta: 35 };
    }
    if (/\b(slower|decrease|lower|less|calm)\b/.test(t)) {
      return { type: "wind-speed", delta: -35 };
    }
    if (wantsOff(t)) return { type: "wind", enabled: false };
    return { type: "wind", enabled: true };
  }
  if (/\b(faster|speed\s*up)\b/.test(t)) return { type: "wind-speed", delta: 35 };
  if (/\b(slower|slow\s*down)\b/.test(t)) return { type: "wind-speed", delta: -35 };

  // 9. Optical Finishes (10) & Studio Worlds (7)
  if (/\b(gold\s*carbon|forged\s*gold|24k)\b/.test(t)) return { type: "finish", finish: "forged-gold-carbon" };
  if (/\bchrome|silver\s*alloy|mirror\s*metal\b/.test(t)) return { type: "finish", finish: "liquid-chrome" };
  if (/\bcarbon|black\s*weave|smoked\b/.test(t)) return { type: "finish", finish: "smoked-carbon" };
  if (/\bsapphire|blue\s*glass\b/.test(t)) return { type: "finish", finish: "sapphire-crystal" };
  if (/\bchampagne|amber\s*glass|warm\s*glass\b/.test(t)) return { type: "finish", finish: "champagne-glass" };
  if (/\brose\s*(ti|titanium|gold)\b/.test(t)) return { type: "finish", finish: "rose-titanium" };
  if (/\bopal|aurora\b/.test(t)) return { type: "finish", finish: "aurora-opal" };
  if (/\bruby|crimson|red\s*glass\b/.test(t)) return { type: "finish", finish: "crimson-ruby" };
  if (/\bcobalt|navy|matte\s*blue\b/.test(t)) return { type: "finish", finish: "cobalt-stealth" };
  if (/\bemerald\s*(glass|crystal|finish)?\b/.test(t)) {
    return /\b(world|room|bay|vault|studio)\b/.test(t)
      ? { type: "mood", mood: "emerald-vault" }
      : { type: "finish", finish: "emerald-crystal" };
  }
  if (/\bobsidian|dark\s*bay\b/.test(t)) return { type: "mood", mood: "obsidian-noir" };
  if (/\bgolden\s*(studio|world|atelier|room)\b/.test(t)) return { type: "mood", mood: "golden-atelier" };
  if (/\barctic|ice\s*studio\b/.test(t)) return { type: "mood", mood: "arctic-studio" };
  if (/\bsunset|copper\s*bay\b/.test(t)) return { type: "mood", mood: "sunset-atelier" };
  if (/\bcyber|neon\b/.test(t)) return { type: "mood", mood: "cyber-neon" };
  if (/\bspace|orbital|deep\s*space\b/.test(t)) return { type: "mood", mood: "deep-space" };

  // 10. Sculpting, Editing & Scale
  if (/\b(bigger\s*brush|larger\s*brush|wider\s*brush)\b/.test(t)) return { type: "brush-size", delta: 0.08 };
  if (/\b(smaller\s*brush|finer\s*brush|thin\s*brush)\b/.test(t)) return { type: "brush-size", delta: -0.08 };
  if (/\b(normal\s*size|reset\s*size|default\s*size)\b/.test(t)) return { type: "model-scale", absolute: 1 };
  if (/\b(make\s*it\s*bigger|scale\s*up|wider\s*wing|enlarge|bigger\s*model)\b/.test(t)) return { type: "model-scale", delta: 0.16 };
  if (/\b(make\s*it\s*smaller|scale\s*down|narrower|shrink|smaller\s*model)\b/.test(t)) return { type: "model-scale", delta: -0.16 };
  if (/\b(mirror|symmetry)\b/.test(t)) return { type: "symmetry", enabled: !wantsOff(t) };
  if (/\b(pull|raise|lift\s*surface)\b/.test(t)) return { type: "tool", tool: "pull" };
  if (/\b(carve|dig|indent|push\s*down)\b/.test(t)) return { type: "tool", tool: "carve" };
  if (/\b(inflate|thicker|puff|expand)\b/.test(t)) return { type: "tool", tool: "inflate" };
  if (/\b(smooth|soften|blend)\b/.test(t)) return { type: "tool", tool: "smooth" };
  if (/\b(flatten|level\s*surface)\b/.test(t)) return { type: "tool", tool: "flatten" };
  if (/\b(crease|sharpen|ridge)\b/.test(t)) return { type: "tool", tool: "crease" };

  // 11. Inspection Views, Modes & Actions
  if (/\b(explode|exploded|open\s*ribs|show\s*ribs|interior)\b/.test(t)) return { type: "exploded", enabled: true };
  if (/\b(assemble|close\s*ribs|collapse|unexplode)\b/.test(t)) return { type: "exploded", enabled: false };
  if (/\b(compare|split\s*screen|before\s*and\s*after|side\s*by\s*side)\b/.test(t)) {
    return { type: "compare", enabled: !wantsOff(t) };
  }
  if (/\b(ghost\s*mesh|ghost|baseline\s*overlay)\b/.test(t)) return { type: "ghost", enabled: !wantsOff(t) };
  if (/\b(wake\s*slicer|wake\s*plane|cross\s*section)\b/.test(t)) return { type: "wake-slicer", enabled: !wantsOff(t) };
  if (/\b(heatmap|pressure\s*map|stress\s*map)\b/.test(t)) {
    return { type: "visual-mode", mode: wantsOff(t) ? "hologram" : "heatmap" };
  }
  if (/\b(slice|slicer|layer)\b/.test(t)) {
    const n = extractSignedNumber(t);
    if (n !== null) return { type: "slicer-layer", percent: Math.max(0, Math.min(100, Math.round(n))) };
    return { type: "visual-mode", mode: wantsOff(t) ? "hologram" : "slicer" };
  }
  if (/\b(hologram|normal\s*view)\b/.test(t)) return { type: "visual-mode", mode: "hologram" };
  if (/\b(polar\s*sweep|run\s*sweep|sweep)\b/.test(t)) return { type: "polar-sweep" };
  if (/\b(optimize|sleeker|aero\s*tune|auto\s*tune)\b/.test(t)) return { type: "optimize" };
  if (/\b(undo|step\s*back|go\s*back)\b/.test(t)) return { type: "undo" };
  if (/\b(redo|step\s*forward)\b/.test(t)) return { type: "redo" };
  if (/\b(reset|restore\s*mesh|start\s*over)\b/.test(t)) return { type: "reset" };

  // 12. Capture, Exports & Save Vault
  if (/\b(spec\s*card|poster|spec\s*sheet)\b/.test(t)) return { type: "spec-card" };
  if (/\b(photo|screenshot|snapshot|capture)\b/.test(t)) return { type: "photo" };
  if (/\b(copy\s*link|share\s*link)\b/.test(t)) return { type: "copy-link" };
  if (/\b(rib\s*sheet|laser\s*cut|svg|dxf|ribs?\s*blueprint)\b/.test(t)) return { type: "export-svg-ribs" };
  if (/\b(glb|blender|3d\s*scene)\b/.test(t)) return { type: "export-glb" };
  if (/\b(export|download|stl)\b/.test(t)) return { type: "export-stl" };
  if (/\bsave\s*(to\s*)?(slot\s*)?a\b/.test(t)) return { type: "save-slot", slot: "A" };
  if (/\bsave\s*(to\s*)?(slot\s*)?b\b/.test(t)) return { type: "save-slot", slot: "B" };
  if (/\bsave\s*(to\s*)?(slot\s*)?c\b/.test(t)) return { type: "save-slot", slot: "C" };

  // 5b. Instant single-word / short bare commands ("right", "left", "up", "down", "in", "out", "back")
  if (t === "right" || t === "write" || t === "rite") return { type: "camera-orbit", dTheta: 1.12, dPhi: 0, label: "Turn right" };
  if (t === "left") return { type: "camera-orbit", dTheta: -1.12, dPhi: 0, label: "Turn left" };
  if (t === "up") return { type: "camera-orbit", dTheta: 0, dPhi: -0.48, label: "Tilt up" };
  if (t === "down") return { type: "camera-orbit", dTheta: 0, dPhi: 0.48, label: "Tilt down" };
  if (t === "in" || t === "zoom" || t === "close") return { type: "camera-zoom", factor: 1.34, label: "Zoom in" };
  if (t === "out" || t === "back" || t === "away") return { type: "camera-zoom", factor: 0.72, label: "Zoom out" };
  if (t === "stop" || t === "freeze") return { type: "turntable", enabled: false };
  if (t === "calm") return { type: "wind", enabled: false };
  if (t === "drag") return { type: "query", topic: "drag" };
  if (t === "lift") return { type: "query", topic: "lift" };
  if (t === "weight") return { type: "query", topic: "weight" };
  if (t === "stall") return { type: "query", topic: "stall" };
  if (t === "model") return { type: "query", topic: "model" };

  return null;
}

export const VOICE_EXAMPLES: ReadonlyArray<{ group: string; phrases: string[] }> = [
  { group: "Move & Zoom", phrases: ["zoom in", "zoom out", "zoom right", "zoom left", "rotate right", "pan up", "top view", "reset view"] },
  { group: "Models", phrases: ["swan neck", "delta wing", "speedform", "ducted fan", "f1 wing", "drone wing", "stealth"] },
  { group: "Edit & Wind", phrases: ["wind 220", "no wind", "angle 10", "speed map", "open drs", "water", "smooth", "optimize", "undo"] },
  { group: "Ask & Export", phrases: ["what's the drag?", "will it stall?", "explode", "compare", "spec card", "export svg", "export glb"] },
];
