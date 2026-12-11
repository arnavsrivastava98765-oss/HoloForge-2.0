import { Color } from "three";
import type { OpticalFinishId, StudioCustomSurface } from "../types";
import { clamp } from "../utils/math";
import { OPTICAL_FINISH_PROFILES, type OpticalFinishProfile } from "./shaders";

export interface ResolvedOpticalSurface {
  coreDark: Color;
  coreLit: Color;
  rimBase: Color;
  rimAccent: Color;
  rimHot: Color;
  backAbsorb: Color;
  coreOpacity: number;
  frostStrength: number;
  weaveStrength: number;
  anisoStrength: number;
  forgedStrength: number;
  metallic: number;
  iridescenceStrength: number;
  clearcoatStrength: number;
  dispersionStrength: number;
  glowStrength: number;
  skeletonVisibility: number;
}

const WHITE = new Color("#ffffff");
const DEEP_BLACK = new Color("#030406");

/**
 * Pure deterministic optical material composer.
 * Blends user Studio Customizer controls (custom base/rim tint, glass opacity,
 * rim glow, surface frost) non-destructively onto any of the 10 curated PBR profiles.
 */
export function resolveOpticalSurface(
  finishId: OpticalFinishId,
  custom: StudioCustomSurface,
): ResolvedOpticalSurface {
  const profile: OpticalFinishProfile =
    OPTICAL_FINISH_PROFILES[finishId] ?? OPTICAL_FINISH_PROFILES["champagne-glass"];

  const coreDark = new Color(profile.coreDark);
  const coreLit = new Color(profile.coreLit);
  const rimBase = new Color(profile.rimBase);
  const rimAccent = new Color(profile.rimAccent);
  const rimHot = new Color(profile.rimHot);
  const backAbsorb = new Color(profile.backAbsorb);

  if (custom.customColorEnabled) {
    const userBase = new Color(custom.baseTintHex);
    const userRim = new Color(custom.rimAccentHex);

    // Preserve realistic optical shadows while letting the chosen tint shine through glass/metal
    coreDark.copy(userBase).lerp(DEEP_BLACK, 0.72);
    coreLit.copy(userBase).lerp(userRim, 0.24);
    backAbsorb.copy(userBase).lerp(DEEP_BLACK, 0.78);
    rimBase.copy(userRim).lerp(userBase, 0.32);
    rimAccent.copy(userRim);
    rimHot.copy(userRim).lerp(WHITE, 0.68);
  }

  const opacityMult = clamp(custom.opacityMultiplier, 0.35, 1.45);
  const glowMult = clamp(custom.glowMultiplier, 0.3, 1.8);
  const frostMult = clamp(custom.frostMultiplier, 0.0, 1.6);

  const coreOpacity = clamp(profile.coreOpacity * opacityMult, 0.16, 0.96);
  const frostStrength = clamp(profile.frostStrength * frostMult, 0.0, 1.85);
  const glowStrength = clamp(profile.glowStrength * glowMult, 0.28, 2.2);

  // Lower glass opacity naturally reveals more of the internal titanium ribs/spars;
  // near-opaque materials keep internal ribs tastefully subdued.
  const translucencyBonus = clamp((0.72 - coreOpacity) / 0.56, 0, 1);
  const skeletonVisibility = clamp(
    profile.skeletonVisibility * (0.45 + translucencyBonus * 0.85),
    0.08,
    1.18,
  );

  return {
    coreDark,
    coreLit,
    rimBase,
    rimAccent,
    rimHot,
    backAbsorb,
    coreOpacity,
    frostStrength,
    weaveStrength: profile.weaveStrength,
    anisoStrength: profile.anisoStrength,
    forgedStrength: profile.forgedStrength,
    metallic: profile.metallic,
    iridescenceStrength: profile.iridescenceStrength,
    clearcoatStrength: profile.clearcoatStrength,
    dispersionStrength: profile.dispersionStrength,
    glowStrength,
    skeletonVisibility,
  };
}

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "password",
  "number",
  "url",
  "tel",
  "date",
  "time",
  "datetime-local",
]);

export interface HotkeyTargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

/**
 * Pure keyboard-focus guard for stage hotkeys (W, H, S, L, Space, 1-5).
 * Blocks hotkeys ONLY while typing in text fields, never when a range slider,
 * color swatch, or studio button holds focus after clicking/dragging.
 */
export function shouldIgnoreStageHotkey(
  target: HotkeyTargetLike | null | undefined,
): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;

  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (tag === "INPUT") {
    const inputType = (target.type ?? "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}
