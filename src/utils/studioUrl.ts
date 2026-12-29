import { OPTICAL_FINISHES, PRESETS, STUDIO_MOODS } from "../constants";
import type {
  FlowVizMode,
  OpticalFinishId,
  PresetId,
  StudioMoodId,
} from "../types";

export interface ShareableStudioParams {
  preset?: PresetId;
  finish?: OpticalFinishId;
  mood?: StudioMoodId;
  aoaDeg?: number;
  speedKmh?: number;
  windEnabled?: boolean;
  flowMode?: FlowVizMode;
}

const VALID_PRESETS = new Set<string>(PRESETS.map((p) => p.id));
const VALID_FINISHES = new Set<string>(OPTICAL_FINISHES.map((f) => f.id));
const VALID_MOODS = new Set<string>(STUDIO_MOODS.map((m) => m.id));
const VALID_FLOW_MODES = new Set<string>(["vapor", "speed", "vortex"]);

/**
 * Strictly parses shareable query parameters with allowlist checks & numeric clamping.
 */
export function decodeStudioShareParams(search: string): ShareableStudioParams {
  const q = new URLSearchParams(search);
  const out: ShareableStudioParams = {};

  const p = q.get("p");
  if (p && VALID_PRESETS.has(p)) out.preset = p as PresetId;

  const m = q.get("m");
  if (m && VALID_FINISHES.has(m)) out.finish = m as OpticalFinishId;

  const w = q.get("w");
  if (w && VALID_MOODS.has(w)) out.mood = w as StudioMoodId;

  const flow = q.get("flow");
  if (flow && VALID_FLOW_MODES.has(flow)) out.flowMode = flow as FlowVizMode;

  const aoaRaw = q.get("aoa");
  if (aoaRaw !== null && aoaRaw.trim() !== "") {
    const aoa = Number(aoaRaw);
    if (Number.isFinite(aoa)) {
      out.aoaDeg = Math.round(Math.max(-15, Math.min(25, aoa)));
    }
  }

  const speedRaw = q.get("speed");
  if (speedRaw !== null && speedRaw.trim() !== "") {
    const speed = Number(speedRaw);
    if (Number.isFinite(speed)) {
      out.speedKmh = Math.round(Math.max(20, Math.min(300, speed)));
    }
  }

  const wind = q.get("wind");
  if (wind === "1" || wind === "true") out.windEnabled = true;
  else if (wind === "0" || wind === "false") out.windEnabled = false;

  return out;
}

/**
 * Builds a shareable URL that opens directly into the studio with the exact configuration.
 */
export function encodeStudioShareUrl(
  originAndPath: string,
  params: ShareableStudioParams,
): string {
  const q = new URLSearchParams();
  q.set("autostart", "1");
  if (params.preset) q.set("p", params.preset);
  if (params.finish) q.set("m", params.finish);
  if (params.mood) q.set("w", params.mood);
  if (typeof params.aoaDeg === "number") q.set("aoa", String(Math.round(params.aoaDeg)));
  if (typeof params.speedKmh === "number") q.set("speed", String(Math.round(params.speedKmh)));
  if (typeof params.windEnabled === "boolean") q.set("wind", params.windEnabled ? "1" : "0");
  if (params.flowMode && params.flowMode !== "vapor") q.set("flow", params.flowMode);
  return `${originAndPath}?${q.toString()}`;
}
