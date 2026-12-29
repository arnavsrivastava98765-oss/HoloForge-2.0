import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  FrontSide,
  Matrix4,
  NormalBlending,
  Plane,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import type { OpticalFinishId } from "../types";

export interface OpticalFinishProfile {
  coreDark: string;
  coreLit: string;
  rimBase: string;
  rimAccent: string;
  rimHot: string;
  backAbsorb: string;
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
  /** Visibility multiplier for internal titanium ribs/spars behind the shell */
  skeletonVisibility: number;
}

export const OPTICAL_FINISH_PROFILES: Record<OpticalFinishId, OpticalFinishProfile> = {
  "champagne-glass": {
    coreDark: "#080605",
    coreLit: "#2a1d11",
    rimBase: "#8a5c2b",
    rimAccent: "#f2c475",
    rimHot: "#fff2d6",
    backAbsorb: "#080503",
    coreOpacity: 0.54,
    frostStrength: 1.0,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.08,
    iridescenceStrength: 1.0,
    clearcoatStrength: 1.0,
    dispersionStrength: 1.0,
    glowStrength: 1.0,
    skeletonVisibility: 1.0,
  },
  "smoked-carbon": {
    coreDark: "#020304",
    coreLit: "#07090d",
    rimBase: "#1e242e",
    rimAccent: "#6c7a8e",
    rimHot: "#f4f7fc",
    backAbsorb: "#010203",
    coreOpacity: 0.99,
    frostStrength: 0.05,
    weaveStrength: 1.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.30,
    iridescenceStrength: 0.08,
    clearcoatStrength: 0.85,
    dispersionStrength: 0.12,
    glowStrength: 0.65,
    skeletonVisibility: 0.06,
  },
  "liquid-chrome": {
    coreDark: "#0c0f14",
    coreLit: "#4d5664",
    rimBase: "#8a99ad",
    rimAccent: "#dce8f8",
    rimHot: "#ffffff",
    backAbsorb: "#090b0f",
    coreOpacity: 0.90,
    frostStrength: 0.08,
    weaveStrength: 0.0,
    anisoStrength: 0.14,
    forgedStrength: 0.0,
    metallic: 0.96,
    iridescenceStrength: 0.34,
    clearcoatStrength: 1.55,
    dispersionStrength: 0.45,
    glowStrength: 1.08,
    skeletonVisibility: 0.18,
  },
  "sapphire-crystal": {
    coreDark: "#040b22",
    coreLit: "#112f74",
    rimBase: "#2d74e6",
    rimAccent: "#7cd0ff",
    rimHot: "#e6f8ff",
    backAbsorb: "#030a1e",
    coreOpacity: 0.50,
    frostStrength: 0.42,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.14,
    iridescenceStrength: 1.24,
    clearcoatStrength: 1.32,
    dispersionStrength: 1.65,
    glowStrength: 1.12,
    skeletonVisibility: 1.05,
  },
  "rose-titanium": {
    coreDark: "#160c0a",
    coreLit: "#593026",
    rimBase: "#c7745e",
    rimAccent: "#f4b199",
    rimHot: "#ffe8dc",
    backAbsorb: "#110806",
    coreOpacity: 0.84,
    frostStrength: 0.28,
    weaveStrength: 0.0,
    anisoStrength: 1.0,
    forgedStrength: 0.0,
    metallic: 0.78,
    iridescenceStrength: 0.58,
    clearcoatStrength: 1.15,
    dispersionStrength: 0.48,
    glowStrength: 0.98,
    skeletonVisibility: 0.30,
  },
  "emerald-crystal": {
    coreDark: "#02140d",
    coreLit: "#0c4f37",
    rimBase: "#169c6c",
    rimAccent: "#5ef2b6",
    rimHot: "#dcfff0",
    backAbsorb: "#02110b",
    coreOpacity: 0.52,
    frostStrength: 0.36,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.12,
    iridescenceStrength: 1.15,
    clearcoatStrength: 1.36,
    dispersionStrength: 1.55,
    glowStrength: 1.14,
    skeletonVisibility: 1.02,
  },
  "aurora-opal": {
    coreDark: "#0b0f1c",
    coreLit: "#2d3b59",
    rimBase: "#7ba7ec",
    rimAccent: "#f2b8ea",
    rimHot: "#f4fffd",
    backAbsorb: "#0a0d1a",
    coreOpacity: 0.56,
    frostStrength: 0.68,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.22,
    iridescenceStrength: 1.85,
    clearcoatStrength: 1.28,
    dispersionStrength: 1.80,
    glowStrength: 1.16,
    skeletonVisibility: 0.92,
  },
  "crimson-ruby": {
    coreDark: "#190307",
    coreLit: "#681122",
    rimBase: "#c92440",
    rimAccent: "#ff6d82",
    rimHot: "#ffe2e7",
    backAbsorb: "#140205",
    coreOpacity: 0.54,
    frostStrength: 0.40,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 0.0,
    metallic: 0.16,
    iridescenceStrength: 0.88,
    clearcoatStrength: 1.42,
    dispersionStrength: 1.48,
    glowStrength: 1.10,
    skeletonVisibility: 0.95,
  },
  "forged-gold-carbon": {
    coreDark: "#040406",
    coreLit: "#151412",
    rimBase: "#826434",
    rimAccent: "#e8be66",
    rimHot: "#fff0c8",
    backAbsorb: "#030304",
    coreOpacity: 0.91,
    frostStrength: 0.12,
    weaveStrength: 0.0,
    anisoStrength: 0.0,
    forgedStrength: 1.0,
    metallic: 0.32,
    iridescenceStrength: 0.36,
    clearcoatStrength: 1.24,
    dispersionStrength: 0.35,
    glowStrength: 0.96,
    skeletonVisibility: 0.20,
  },
  "cobalt-stealth": {
    coreDark: "#040812",
    coreLit: "#132954",
    rimBase: "#2b5db8",
    rimAccent: "#6ea7ff",
    rimHot: "#d8ebff",
    backAbsorb: "#03060e",
    coreOpacity: 0.86,
    frostStrength: 0.62,
    weaveStrength: 0.0,
    anisoStrength: 0.72,
    forgedStrength: 0.0,
    metallic: 0.58,
    iridescenceStrength: 0.38,
    clearcoatStrength: 0.68,
    dispersionStrength: 0.42,
    glowStrength: 0.88,
    skeletonVisibility: 0.28,
  },
};

/**
 * Shared GPU aeroelastic wingtip bending curve.
 * Anchors the root at z = 0 and bends spanwise wingtips upward nonlinearly
 * so outer skin, wireframe, internal ribs, spars, and moving flaps deform in lockstep.
 */
const AERO_FLEX_GLSL = /* glsl */ `
  uniform float uFlexAmount;
  uniform float uFlexSpan;

  float aeroFlexY(float zPos) {
    float safeSpan = max(uFlexSpan, 0.2);
    float spanRatio = clamp(abs(zPos) / safeSpan, 0.0, 1.0);
    float activeMask = smoothstep(0.0, 0.012, spanRatio);
    return uFlexAmount * pow(max(spanRatio, 1e-4), 2.15) * activeMask;
  }

  vec3 aeroFlexNormal(vec3 n, float zPos) {
    float safeSpan = max(uFlexSpan, 0.2);
    float spanRatio = clamp(abs(zPos) / safeSpan, 0.0, 1.0);
    float activeMask = smoothstep(0.0, 0.012, spanRatio);
    float slope = sign(zPos) * (uFlexAmount * 2.15 / safeSpan) * pow(max(spanRatio, 1e-4), 1.15) * activeMask;
    return normalize(vec3(n.x, n.y, n.z - n.y * slope));
  }
`;

/**
 * Shared chunk injected into both surface shaders.
 * Keeps slicer clipping, wind pressure overlays, wingtip flex, and laser build uniforms in sync.
 */
const SURFACE_COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3  uBaseColor;
  uniform vec3  uEdgeColor;
  uniform float uFresnelPower;
  uniform float uScanDensity;
  uniform float uScanSpeed;
  uniform float uBrushRadius;
  uniform float uBrushActive;
  uniform vec3  uBrushPoint;
  uniform vec3  uBrushColor;
  uniform float uSlicerActive;
  uniform float uSlicerHeight;
  uniform float uBandWidth;
  uniform vec3  uBandColor;
  uniform float uPulse;
  uniform float uDissolve;
  uniform vec3  uWindDirection;
  uniform float uWindStrength;
  uniform float uWindOverlay;
  uniform float uBuildActive;
  uniform float uBuildY;
  uniform vec3  uCoreDark;
  uniform vec3  uCoreLit;
  uniform vec3  uRimBase;
  uniform vec3  uRimAccent;
  uniform vec3  uRimHot;
  uniform vec3  uBackAbsorb;
  uniform float uCoreOpacity;
  uniform float uFrostStrength;
  uniform float uWeaveStrength;
  uniform float uAnisoStrength;
  uniform float uForgedStrength;
  uniform float uMetallic;
  uniform float uIridescenceStrength;
  uniform float uClearcoatStrength;
  uniform float uDispersionStrength;
  uniform float uGlowStrength;
  uniform vec3  uMoodKeyTint;
  uniform vec3  uMoodRimTint;

  ${AERO_FLEX_GLSL}

  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;
  varying vec3 vLocalPosition;

  float fresnelTerm(vec3 normal, vec3 viewDir, float power) {
    float ndotv = clamp(dot(normalize(normal), normalize(viewDir)), 0.0, 1.0);
    return pow(max(1.0 - ndotv, 1e-5), power);
  }

  float hash13(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  // Crisp procedural CAD micro-hex lattice for brushed optical holographic skin
  float hexLattice(vec2 p) {
    p *= vec2(1.0, 1.1547);
    vec2 h = vec2(1.0, 1.73205);
    vec2 a = mod(p, h) - h * 0.5;
    vec2 b = mod(p - h * 0.5, h) - h * 0.5;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edgeDist = 0.5 - max(abs(gv.x), dot(abs(gv), normalize(h)));
    return 1.0 - smoothstep(0.0, 0.055, edgeDist);
  }

  // Smooth 3D value noise for frosted acid-etched optical glass micro-grain
  float valueNoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
  }

  // Procedural 2x2 aerospace twill carbon-fiber weave pattern
  vec2 carbonTwill2D(vec2 uv) {
    vec2 cell = floor(uv);
    vec2 f = fract(uv);
    float twill = mod(cell.x + cell.y, 4.0);
    float isWarp = step(twill, 1.5);
    float strandPos = mix(f.y, f.x, isWarp);
    float crossPos = mix(f.x, f.y, isWarp);
    // Cylindrical tow fiber curvature & specular directional sheen
    float crown = sin(strandPos * 3.14159265) * (0.72 + 0.28 * sin(crossPos * 3.14159265));
    float sheen = mix(0.36, 1.0, isWarp) * crown;
    return vec2(crown, sheen);
  }

  vec2 sampleCarbonTriplanar(vec3 pos, vec3 n) {
    vec3 w = pow(abs(n), vec3(4.0));
    w /= max(w.x + w.y + w.z, 1e-4);
    float scale = 24.0;
    vec2 xz = carbonTwill2D(pos.xz * scale);
    vec2 xy = carbonTwill2D(pos.xy * scale);
    vec2 yz = carbonTwill2D(pos.yz * scale);
    return xz * w.y + xy * w.z + yz * w.x;
  }

  // Organic marbled forged aerospace carbon composite + micro 24k gold leaf flecks
  vec2 sampleForgedGoldComposite(vec3 pos, vec3 viewDir, vec3 n) {
    vec3 warp = vec3(
      valueNoise3(pos * 6.5 + vec3(1.2, 4.7, 2.3)),
      valueNoise3(pos * 6.5 + vec3(5.9, 1.4, 8.1)),
      valueNoise3(pos * 6.5 + vec3(3.1, 7.2, 0.6))
    );
    vec3 p = pos * 11.5 + (warp - 0.5) * 2.1;
    float macroA = valueNoise3(p);
    float macroB = valueNoise3(p * 2.15 + vec3(4.3, 1.9, 6.2));
    float angleA = macroA * 6.28318;
    float strand = 0.5 + 0.5 * sin((p.x * cos(angleA) + p.z * sin(angleA)) * 3.8 + macroB * 5.0);
    float chipLuminance = mix(0.16, 0.88, smoothstep(0.22, 0.78, macroA * 0.62 + strand * 0.38));
    float goldVeins = smoothstep(0.74, 0.90, macroB) * smoothstep(0.45, 0.85, macroA + abs(dot(n, viewDir)) * 0.25);
    return vec2(chipLuminance, goldVeins);
  }

  // Analytical HDR studio photography softbox reflection dome with mood-synced lightformers
  vec3 sampleStudioSoftboxes(vec3 R, float gloss) {
    vec3 r = normalize(R);
    vec3 env = vec3(0.006, 0.006, 0.009);

    float sharpness = clamp(gloss / 16.0, 0.0, 1.0);
    vec3 keyCol = uMoodKeyTint;
    vec3 rimCol = uMoodRimTint;

    // 1. Sleek overhead architectural linear strip softbox (tight cross-axis for luxury negative fill)
    float stripCross = exp(-pow((r.z - 0.16) * mix(3.4, 7.8, sharpness), 2.0));
    float stripLength = exp(-pow((r.x - 0.08) * mix(1.15, 2.05, sharpness), 2.0));
    float stripMask = stripCross * stripLength * smoothstep(0.32, 0.78, r.y);
    env += keyCol * stripMask * mix(0.70, 1.24, sharpness);

    // 2. Thin secondary studio key rim bar offset at grazing camber angle
    float barCross = exp(-pow((r.y - 0.56) * mix(4.6, 9.6, sharpness), 2.0));
    float barSpan = exp(-pow((r.x + 0.42) * mix(1.8, 3.2, sharpness), 2.0)) * smoothstep(-0.1, 0.55, r.z);
    env += mix(keyCol, rimCol, 0.42) * barCross * barSpan * mix(0.34, 0.66, sharpness);

    // 3. Cool-silver side cyclorama fill panel (authentic studio warm/cool split)
    vec3 coolDir = normalize(vec3(-0.90, 0.24, 0.36));
    float coolLobe = pow(max(dot(r, coolDir), 0.0), mix(4.0, 18.0, sharpness));
    env += mix(vec3(0.72, 0.84, 0.98), keyCol, 0.25) * coolLobe * mix(0.28, 0.46, sharpness);

    // 4. Twin grazing studio rim softbox strips
    vec3 rimDirA = normalize(vec3(-0.22, 0.22, -0.95));
    float rimLobeA = pow(max(dot(r, rimDirA), 0.0), mix(5.0, 26.0, sharpness));
    env += rimCol * rimLobeA * mix(0.46, 0.78, sharpness);

    vec3 rimDirB = normalize(vec3(0.92, 0.20, -0.34));
    float rimLobeB = pow(max(dot(r, rimDirB), 0.0), mix(5.0, 22.0, sharpness));
    env += rimCol * rimLobeB * mix(0.32, 0.54, sharpness);

    // 5. Focused upward aperture bounce from the obsidian emitter below
    float underBounce = pow(max(-r.y, 0.0), mix(2.6, 8.5, sharpness));
    env += rimCol * underBounce * 0.34;

    return env;
  }

  // Belcour-Barla inspired thin-film optical interference anchored to the active optical finish
  vec3 thinFilmIridescence(float ndotv, float thicknessNm) {
    float nFilm = 1.38;
    float sinTheta2 = max(0.0, 1.0 - ndotv * ndotv);
    float cosThetaT = sqrt(max(1.0 - sinTheta2 / (nFilm * nFilm), 0.02));
    float opd = 2.0 * nFilm * thicknessNm * cosThetaT;
    vec3 phase = opd * vec3(0.0155, 0.0188, 0.0226) + vec3(0.35, 1.05, 1.95);
    vec3 spectral = 0.5 + 0.5 * cos(phase);
    vec3 anchor = mix(uRimAccent, vec3(0.92, 0.73, 0.44), 0.28);
    vec3 pearlAccent = mix(uRimAccent, vec3(0.82, 0.78, 0.98), spectral.b);
    return mix(anchor, mix(spectral, pearlAccent, 0.66), 0.70);
  }
`;

const SURFACE_VERTEX = /* glsl */ `
  ${SURFACE_COMMON}

  void main() {
    vLocalPosition = position;

    vec3 flexedPos = position;
    flexedPos.y += aeroFlexY(position.z);
    vec3 flexedNormal = aeroFlexNormal(normal, position.z);

    vec4 worldPosition = modelMatrix * vec4(flexedPos, 1.0);
    vWorldPosition = worldPosition.xyz;

    vWorldNormal = normalize(mat3(modelMatrix) * flexedNormal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/** Glowing brush ring + slicer band shared by both surface materials. */
const SURFACE_OVERLAYS = /* glsl */ `
  vec3 applyOverlays(vec3 color, inout float alpha) {
    if (uBrushActive > 0.5) {
      float d = distance(vWorldPosition, uBrushPoint);
      float ring = 1.0 - smoothstep(uBrushRadius * 0.82, uBrushRadius, d);
      float inner = 1.0 - smoothstep(uBrushRadius * 0.52, uBrushRadius * 0.78, d);
      float band = clamp(ring - inner, 0.0, 1.0);
      float fill = (1.0 - smoothstep(0.0, uBrushRadius, d)) * 0.16;

      color += uBrushColor * (band * 1.5 + fill) * (0.75 + uPulse * 0.6);
      alpha += (band * 0.42 + fill * 0.3);
    }

    if (uSlicerActive > 0.5) {
      float d = abs(vWorldPosition.y - uSlicerHeight);
      float band = 1.0 - smoothstep(0.0, uBandWidth, d);
      color = mix(color, uBandColor, band * 0.92);
      alpha += band * 0.5;

      float below = step(vWorldPosition.y, uSlicerHeight);
      alpha *= mix(0.06, 1.0, below);
      color *= mix(0.32, 1.0, below);
    }

    return color;
  }
`;

const HOLOGRAM_FRAGMENT = /* glsl */ `
  ${SURFACE_COMMON}
  ${SURFACE_OVERLAYS}

  void main() {
    // Stage-2 Bottom-Up Laser Assembly Materialization Sweep
    float laserEdgeGlow = 0.0;
    float laserWeaveGlow = 0.0;
    if (uBuildActive > 0.005) {
      float cellJitter = (hash13(floor(vLocalPosition * 28.0)) - 0.5) * 0.032;
      float aboveScan = (vLocalPosition.y + cellJitter) - uBuildY;
      if (aboveScan > 0.032) {
        discard;
      }
      laserEdgeGlow = (1.0 - smoothstep(0.0, 0.044, abs(aboveScan))) * uBuildActive;
      laserWeaveGlow = (1.0 - smoothstep(0.0, 0.24, max(0.0, -aboveScan))) * uBuildActive;
    }

    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }
    vec3 viewDir = normalize(vViewDirection);

    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnelSoft = pow(max(1.0 - ndotv, 1e-4), 2.15);
    float fresnel = pow(max(1.0 - ndotv, 1e-4), max(uFresnelPower, 2.75));
    float razorRim = pow(max(1.0 - ndotv, 1e-4), 5.2);

    // Three-point aerospace studio lighting + upward holo-projector emitter bounce
    vec3 keyDir = normalize(vec3(0.45, 0.84, 0.36));
    vec3 fillDir = normalize(vec3(-0.72, 0.28, 0.62));
    vec3 rimDir = normalize(vec3(-0.45, 0.38, -0.82));
    vec3 underDir = normalize(vec3(0.0, -1.0, 0.08));

    float keyLight = clamp(dot(normal, keyDir), 0.0, 1.0);
    float fillLight = clamp(dot(normal, fillDir), 0.0, 1.0);
    float rimLight = clamp(dot(normal, rimDir), 0.0, 1.0);
    float projectorBounce = clamp(dot(normal, underDir), 0.0, 1.0);

    vec3 halfVec = normalize(keyDir + viewDir);
    float specSharp = pow(max(dot(normal, halfVec), 0.0), 96.0);
    float specSheen = pow(max(dot(normal, halfVec), 0.0), 18.0);

    // Subtle triplanar micro-frosted optical glass grain + anisotropic brushed titanium + 2x2 carbon twill
    float frostA = valueNoise3(vLocalPosition * 26.0);
    float frostB = valueNoise3(vLocalPosition * 58.0 + vec3(4.1, 1.7, 8.3));
    float frostGrain = frostA * 0.62 + frostB * 0.38;
    float fineBrush = 0.94 + 0.06 * sin(vLocalPosition.z * 115.0 + vLocalPosition.x * 18.0);
    float anisoGroove = sin(vLocalPosition.z * 210.0 + frostA * 4.0) * 0.5 + 0.5;
    float anisoSheen = pow(max(1.0 - abs(dot(normal, normalize(vec3(0.0, 0.25, 0.96)))), 0.0), 3.2);
    vec2 carbon = uWeaveStrength > 0.01 ? sampleCarbonTriplanar(vLocalPosition, normal) : vec2(0.0);
    vec2 forged = uForgedStrength > 0.01 ? sampleForgedGoldComposite(vLocalPosition, viewDir, normal) : vec2(0.0);

    // Perturb reflection normal according to active optical finish (acid-etched frost, carbon tow, forged chips, or brushed grooves)
    float frostAmt = 0.085 * uFrostStrength;
    vec3 frostOffset = vec3(
      (frostA - 0.5) * frostAmt,
      (frostB - 0.5) * frostAmt * 0.88,
      ((frostA - frostB) * 0.5) * frostAmt
    );
    if (uWeaveStrength > 0.01) {
      frostOffset += vec3((carbon.x - 0.5) * 0.08, (carbon.y - 0.5) * 0.06, (carbon.x - carbon.y) * 0.07) * uWeaveStrength;
    }
    if (uForgedStrength > 0.01) {
      frostOffset += vec3((forged.x - 0.5) * 0.14, (forged.y - 0.5) * 0.10, (frostA - 0.5) * 0.08) * uForgedStrength;
    }
    if (uAnisoStrength > 0.01) {
      frostOffset += vec3((anisoGroove - 0.5) * 0.055, 0.0, (anisoGroove - 0.5) * 0.025) * uAnisoStrength;
    }

    vec3 frostedNormal = normalize(normal + frostOffset);
    vec3 reflFrosted = reflect(-viewDir, frostedNormal);
    vec3 reflClearcoat = reflect(-viewDir, normal);

    // Wrap-around HDR studio softbox reflections (frosted glass body + glossy optical clearcoat)
    float bodyGloss = mix(2.8, 12.5, uMetallic);
    vec3 studioDiffuseRefl = sampleStudioSoftboxes(reflFrosted, bodyGloss);
    vec3 studioClearcoat = sampleStudioSoftboxes(reflClearcoat, 15.4);

    // Belcour-Barla thin-film optical shimmer modulated across airfoil curvature
    float filmThickness = 375.0 + 75.0 * frostA + 42.0 * sin(vLocalPosition.z * 2.4 + vLocalPosition.x * 1.9);
    vec3 thinFilm = thinFilmIridescence(ndotv, filmThickness);

    // Sculpted material body modulated by active optical finish profile
    vec3 deepCore = uCoreDark;
    vec3 litCore = uCoreLit * mix(fineBrush, 0.84 + 0.30 * anisoGroove, uAnisoStrength);
    if (uWeaveStrength > 0.01) {
      // Linear-space deep jet-black 2x2 twill carbon weave (avoids washed pale grey after sRGB gamma)
      vec3 carbonDark = vec3(0.0022, 0.0026, 0.0034);
      vec3 carbonTow = vec3(0.018, 0.022, 0.029) * (0.35 + carbon.y * 1.15);
      litCore = mix(litCore, mix(carbonDark, carbonTow, carbon.x), uWeaveStrength * 0.98);
    }
    if (uForgedStrength > 0.01) {
      vec3 forgedDark = vec3(0.012, 0.013, 0.016);
      vec3 forgedChip = vec3(0.11, 0.115, 0.128) * (0.35 + forged.x * 0.95);
      vec3 goldLeaf = vec3(0.96, 0.72, 0.24) * (0.85 + specSheen * 1.15);
      vec3 compositeBase = mix(forgedDark, forgedChip, forged.x);
      litCore = mix(litCore, mix(compositeBase, goldLeaf, forged.y), uForgedStrength * 0.96);
    }

    float compositeDamp = clamp(uWeaveStrength + uForgedStrength * 0.85, 0.0, 1.0);
    vec3 color = mix(deepCore, litCore, 0.20 + keyLight * 0.66);
    color += vec3(0.075, 0.088, 0.105) * fillLight * mix(0.24, 0.09, compositeDamp);

    // Metallic mirror body reflection vs smoked glass wrap reflection
    vec3 glassReflTint = mix(uRimBase * 0.72, mix(uRimAccent, vec3(0.95), 0.35), fresnelSoft);
    vec3 metalReflTint = mix(uCoreLit * 2.1 + vec3(0.14), uRimHot, 0.42 + fresnelSoft * 0.45);
    vec3 bodyReflTint = mix(glassReflTint, metalReflTint, uMetallic);
    float bodyReflGain = mix(0.28 + fresnelSoft * 0.40, 0.74 + fresnelSoft * 0.56, uMetallic) * mix(1.0, 0.34, compositeDamp);
    color += studioDiffuseRefl * bodyReflTint * bodyReflGain;

    // Anisotropic brushed titanium directional specular ribbon
    if (uAnisoStrength > 0.01) {
      color += mix(uRimAccent, uRimHot, 0.5) * anisoSheen * (0.14 + specSheen * 0.46) * (0.65 + 0.35 * anisoGroove) * uAnisoStrength;
    }

    // Crisp optical clearcoat softbox ribbons gliding across curved airfoil camber
    color += studioClearcoat * (0.14 + fresnel * mix(0.50, 0.26, compositeDamp) + specSheen * 0.22) * uClearcoatStrength * mix(0.68, 1.15, clamp((uGlowStrength - 0.3) / 1.5, 0.0, 1.0));
    // Carbon twill fiber & forged gold leaf specular sparkle under clearcoat resin
    if (uWeaveStrength > 0.01) {
      color += studioClearcoat * (0.03 + carbon.y * 0.28) * (0.22 + specSheen * 0.78) * uWeaveStrength;
    }
    if (uForgedStrength > 0.01) {
      color += vec3(1.0, 0.80, 0.36) * forged.y * (0.26 + specSheen * 0.95 + fresnel * 0.42) * uForgedStrength;
    }

    // Upward studio emitter aperture bounce from the obsidian projector disc below
    color += uRimBase * 0.56 * projectorBounce * mix(0.22, 0.10, compositeDamp);
    // Pinpoint studio key specular highlight along camber crest
    color += mix(uMoodKeyTint, uRimHot, 0.4) * specSharp * (0.72 + uMetallic * 0.36);

    // Ultra-subtle frosted micro-hex etch visible only along grazing curves & active laser build
    float hexTop = hexLattice(vLocalPosition.xz * 14.0);
    float hexSide = hexLattice(vLocalPosition.xy * 14.0);
    float hexPattern = mix(hexSide, hexTop, abs(normal.y));
    float hexVisibility = (0.006 + fresnelSoft * 0.036) * (1.0 - compositeDamp * 0.85) + laserWeaveGlow * 0.34;
    color += uRimAccent * hexPattern * hexVisibility;

    // Quiet architectural CAD chord-station & spanwise hairline divisions
    float spanGrid = 1.0 - smoothstep(0.0, 0.011, abs(fract(vLocalPosition.z * 5.0 + 0.5) - 0.5));
    float chordGrid = 1.0 - smoothstep(0.0, 0.011, abs(fract(vLocalPosition.x * 5.0 + 0.5) - 0.5));
    float cadGrid = max(spanGrid, chordGrid);
    color += uRimAccent * cadGrid * (0.012 + fresnelSoft * 0.038) * mix(1.0, 0.45, compositeDamp);

    // Fresnel silhouette fused with Belcour-Barla thin-film optical shimmer
    vec3 rimColor = mix(uRimBase, uRimAccent, fresnel);
    rimColor = mix(rimColor, thinFilm, clamp((0.36 + fresnelSoft * 0.34) * uIridescenceStrength, 0.0, 0.94));
    rimColor = mix(rimColor, uRimHot, razorRim * 0.68);
    float prismEdge = razorRim * smoothstep(0.32, 0.96, keyLight + rimLight * 0.55);
    float rimWeight = mix(1.0, 0.44, compositeDamp) * uGlowStrength;
    color += rimColor * (fresnelSoft * 0.22 + fresnel * 0.62 + razorRim * 0.64) * rimWeight;

    // Whisper-thin IOR chromatic edge dispersion along the sharpest silhouette rim
    vec3 edgeDispersion = vec3(
      pow(max(1.0 - ndotv, 1e-4), 4.5) * 0.20,
      pow(max(1.0 - ndotv, 1e-4), 5.3) * 0.14,
      pow(max(1.0 - ndotv, 1e-4), 6.2) * 0.18
    ) * uDispersionStrength * uGlowStrength;
    color += edgeDispersion * (0.58 + keyLight * 0.65);
    color += mix(uRimAccent, thinFilm, 0.55) * prismEdge * 0.34 * max(0.35, uIridescenceStrength) * uGlowStrength;
    color += uRimBase * pow(max(rimLight, 1e-4), 3.0) * 0.32 * uGlowStrength;

    // Minimalist micro-scan sheen + gentle root-to-tip optical telemetry shimmer
    float fineScan = sin((vWorldPosition.y * uScanDensity * 1.45) - uTime * uScanSpeed * 1.1);
    fineScan = smoothstep(0.88, 1.0, fineScan);
    color += uRimAccent * fineScan * (0.012 + fresnel * 0.022);

    float spanPulsePos = fract(uTime * 0.22) * 1.85;
    float spanPulse = exp(-pow((abs(vLocalPosition.z) - spanPulsePos) * 9.5, 2.0));
    color += mix(uRimAccent, thinFilm, 0.38 * uIridescenceStrength) * spanPulse * (0.07 + fresnelSoft * 0.15);

    float verticalSweep = smoothstep(0.993, 1.0, sin(vWorldPosition.y * 2.1 - uTime * 0.78));
    color += mix(uRimAccent, uRimHot, 0.35) * verticalSweep * 0.20;

    // Automatic Live Aerodynamic Pressure & Drag Boundary Layer Glow when Wind Tunnel is Active
    float aeroAlphaBoost = 0.0;
    if (uWindOverlay > 0.004) {
      vec3 windDir = normalize(uWindDirection);
      float incidence = dot(normal, -windDir);
      float chordCoord = dot(vWorldPosition, windDir);
      float pressure = clamp(incidence * 0.68 + 0.44 - chordCoord * 0.14, 0.0, 1.0);

      float compressMask = smoothstep(0.50, 0.78, pressure);
      float stagMask = smoothstep(0.72, 0.94, pressure);
      float suctionMask = smoothstep(0.14, 0.68, normal.y) * smoothstep(0.12, 0.72, 1.0 - abs(incidence));
      float wakeMask = smoothstep(0.30, 0.82, -incidence);

      float flowWave = sin(chordCoord * 15.0 - uTime * (4.8 + uWindStrength * 5.2) + vLocalPosition.z * 4.2);
      float shearStreaks = smoothstep(0.60, 0.98, flowWave) * (0.45 + fresnel * 0.55);

      vec3 aeroTint = vec3(0.0);
      aeroTint += vec3(0.04, 0.58, 0.46) * suctionMask * 0.54;
      aeroTint += vec3(0.90, 0.42, 0.06) * compressMask * 0.72;
      aeroTint += vec3(0.96, 0.12, 0.16) * stagMask * 1.05;
      aeroTint += vec3(0.06, 0.24, 0.54) * wakeMask * 0.34;

      vec3 streakTint = mix(vec3(0.18, 0.76, 0.98), vec3(0.96, 0.48, 0.10), compressMask);
      aeroTint += streakTint * shearStreaks * 0.32;

      float maskWeight = clamp(
        suctionMask * 0.22 + compressMask * 0.34 + stagMask * 0.44 + wakeMask * 0.14,
        0.0,
        0.42
      );
      // Keep hero material finishes pure and glossy even when wind flows;
      // full thermal pressure visualization lives in Heatmap mode.
      float subtleAero = uWindOverlay * 0.18;
      color = mix(color, color * 0.88 + aeroTint, maskWeight * subtleAero);
      color += aeroTint * 0.06 * uWindOverlay;
      aeroAlphaBoost = maskWeight * 0.03 * uWindOverlay;
    }

    // Finish-calibrated translucency (half-transparent glass vs satin opaque carbon/chrome/titanium)
    float coreAlpha = uOpacity * (uCoreOpacity + (frostGrain - 0.5) * 0.04 * uFrostStrength);
    float edgeAlpha = mix(coreAlpha, 0.96, clamp(pow(fresnelSoft, 1.18) * 0.72 + razorRim * 0.48 + specSharp * 0.20, 0.0, 1.0));
    float alpha = clamp(edgeAlpha + cadGrid * 0.025 + spanPulse * 0.035 + aeroAlphaBoost, 0.0, 0.98);

    // Climbing laser assembly weave band illumination
    if (uBuildActive > 0.005) {
      vec3 laserHot = uRimHot;
      vec3 laserAccent = uRimAccent;
      vec3 laserBase = uRimBase;
      color += laserBase * (0.14 + hexPattern * 0.50) * laserWeaveGlow;
      color += mix(laserAccent, laserHot, laserEdgeGlow) * laserEdgeGlow * 1.48;
      alpha = clamp(alpha + laserEdgeGlow * 0.50 + laserWeaveGlow * 0.12, 0.0, 0.95);
    }

    color = applyOverlays(color, alpha);

    if (uDissolve > 0.001) {
      float noise = hash13(vLocalPosition * 24.0);
      if (noise < uDissolve) {
        discard;
      }
      float edgeGlow = 1.0 - smoothstep(uDissolve, uDissolve + 0.085, noise);
      float hotEdge = 1.0 - smoothstep(uDissolve, uDissolve + 0.025, noise);
      color += vec3(0.88, 0.42, 0.08) * edgeGlow * 1.45 + vec3(0.95, 0.97, 1.0) * hotEdge * 1.05;
    }

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Inner backface optical glass depth pass rendered behind internal ribs/spars.
 * Provides Beer-Lambert optical wall absorption and internal volume depth from every camera angle.
 */
const HOLOGRAM_BACKFACE_FRAGMENT = /* glsl */ `
  ${SURFACE_COMMON}

  void main() {
    if (uBuildActive > 0.005) {
      float cellJitter = (hash13(floor(vLocalPosition * 28.0)) - 0.5) * 0.032;
      if ((vLocalPosition.y + cellJitter) - uBuildY > 0.032) {
        discard;
      }
    }

    if (uSlicerActive > 0.5 && vWorldPosition.y > uSlicerHeight + 0.004) {
      discard;
    }

    if (uDissolve > 0.001) {
      float noise = hash13(vLocalPosition * 24.0);
      if (noise < uDissolve) {
        discard;
      }
    }

    vec3 normal = normalize(-vWorldNormal);
    vec3 viewDir = normalize(vViewDirection);
    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float innerFresnel = pow(max(1.0 - ndotv, 1e-4), 2.2);

    vec3 refl = reflect(-viewDir, normal);
    vec3 innerBounce = sampleStudioSoftboxes(refl, 2.0);

    vec3 color = uBackAbsorb + innerBounce * (uRimBase * 0.34) + uRimBase * innerFresnel * 0.34;
    float alpha = clamp(uOpacity * (0.18 + innerFresnel * 0.22) * clamp(1.25 - uMetallic * 0.45, 0.45, 1.1), 0.0, 0.48);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const HEATMAP_FRAGMENT = /* glsl */ `
  ${SURFACE_COMMON}
  ${SURFACE_OVERLAYS}

  // Calibrated linear-space aerospace CFD pressure ramp
  vec3 pressureRamp(float t) {
    vec3 wake      = vec3(0.014, 0.022, 0.042); // deep obsidian-navy wake
    vec3 slate     = vec3(0.048, 0.125, 0.245); // anodized steel low-pressure
    vec3 laminar   = vec3(0.185, 0.345, 0.475); // cool titanium-slate laminar
    vec3 compress  = vec3(0.760, 0.340, 0.038); // calibrated tungsten compression
    vec3 hotspot   = vec3(0.820, 0.095, 0.095); // precision crimson stagnation

    vec3 color = mix(wake, slate, smoothstep(0.00, 0.28, t));
    color = mix(color, laminar,   smoothstep(0.28, 0.54, t));
    color = mix(color, compress,  smoothstep(0.54, 0.78, t));
    color = mix(color, hotspot,   smoothstep(0.78, 1.00, t));
    return color;
  }

  void main() {
    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }

    vec3 windDir = normalize(uWindDirection);
    float incidence = dot(normal, -windDir);
    float chordLead = clamp(-dot(vLocalPosition, windDir) * 0.26, -0.28, 0.32);
    float camberLift = clamp(normal.y * 0.18, -0.14, 0.14);
    float rawPressure = incidence * 0.58 + 0.5 + chordLead - camberLift;
    float pressure = mix(0.46, rawPressure, clamp(uWindStrength, 0.45, 1.5));
    pressure = clamp(pressure, 0.0, 1.0);

    vec3 color = pressureRamp(pressure);

    float keyLight = clamp(dot(normal, normalize(vec3(0.42, 0.85, 0.35))), 0.0, 1.0);
    color *= (0.76 + keyLight * 0.38);

    float fresnel = fresnelTerm(normal, vViewDirection, uFresnelPower);
    color += vec3(0.45, 0.58, 0.75) * fresnel * 0.24;

    float isobar = sin(pressure * 36.0 - uTime * 1.4);
    isobar = smoothstep(0.90, 1.0, isobar);
    color += vec3(0.85, 0.90, 0.98) * isobar * 0.08;

    float alpha = clamp(0.92 + fresnel * 0.08, 0.0, 1.0);
    color = applyOverlays(color, alpha);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface SurfaceUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uBaseColor: { value: Color };
  uEdgeColor: { value: Color };
  uFresnelPower: { value: number };
  uScanDensity: { value: number };
  uScanSpeed: { value: number };
  uBrushRadius: { value: number };
  uBrushActive: { value: number };
  uBrushPoint: { value: Vector3 };
  uBrushColor: { value: Color };
  uSlicerActive: { value: number };
  uSlicerHeight: { value: number };
  uBandWidth: { value: number };
  uBandColor: { value: Color };
  uPulse: { value: number };
  uDissolve: { value: number };
  uWindDirection: { value: Vector3 };
  uWindStrength: { value: number };
  uWindOverlay: { value: number };
  uFlexAmount: { value: number };
  uFlexSpan: { value: number };
  uBuildActive: { value: number };
  uBuildY: { value: number };
  uCoreDark: { value: Color };
  uCoreLit: { value: Color };
  uRimBase: { value: Color };
  uRimAccent: { value: Color };
  uRimHot: { value: Color };
  uBackAbsorb: { value: Color };
  uCoreOpacity: { value: number };
  uFrostStrength: { value: number };
  uWeaveStrength: { value: number };
  uAnisoStrength: { value: number };
  uForgedStrength: { value: number };
  uMetallic: { value: number };
  uIridescenceStrength: { value: number };
  uClearcoatStrength: { value: number };
  uDispersionStrength: { value: number };
  uGlowStrength: { value: number };
  uMoodKeyTint: { value: Color };
  uMoodRimTint: { value: Color };
}

function createSurfaceUniforms(): SurfaceUniforms {
  const def = OPTICAL_FINISH_PROFILES["champagne-glass"];
  return {
    uTime: { value: 0 },
    uOpacity: { value: 1.0 },
    uBaseColor: { value: new Color("#16110c") },
    uEdgeColor: { value: new Color("#e2b872") },
    uFresnelPower: { value: 2.65 },
    uScanDensity: { value: 26 },
    uScanSpeed: { value: 1.2 },
    uBrushRadius: { value: 0.32 },
    uBrushActive: { value: 0 },
    uBrushPoint: { value: new Vector3() },
    uBrushColor: { value: new Color("#dfa958") },
    uSlicerActive: { value: 0 },
    uSlicerHeight: { value: 0 },
    uBandWidth: { value: 0.018 },
    uBandColor: { value: new Color("#dfa958") },
    uPulse: { value: 0 },
    uDissolve: { value: 0 },
    uWindDirection: { value: new Vector3(1, 0, 0) },
    uWindStrength: { value: 1 },
    uWindOverlay: { value: 0 },
    uFlexAmount: { value: 0 },
    uFlexSpan: { value: 1.35 },
    uBuildActive: { value: 0 },
    uBuildY: { value: 4.0 },
    uCoreDark: { value: new Color(def.coreDark) },
    uCoreLit: { value: new Color(def.coreLit) },
    uRimBase: { value: new Color(def.rimBase) },
    uRimAccent: { value: new Color(def.rimAccent) },
    uRimHot: { value: new Color(def.rimHot) },
    uBackAbsorb: { value: new Color(def.backAbsorb) },
    uCoreOpacity: { value: def.coreOpacity },
    uFrostStrength: { value: def.frostStrength },
    uWeaveStrength: { value: def.weaveStrength },
    uAnisoStrength: { value: def.anisoStrength },
    uForgedStrength: { value: def.forgedStrength },
    uMetallic: { value: def.metallic },
    uIridescenceStrength: { value: def.iridescenceStrength },
    uClearcoatStrength: { value: def.clearcoatStrength },
    uDispersionStrength: { value: def.dispersionStrength },
    uGlowStrength: { value: def.glowStrength },
    uMoodKeyTint: { value: new Color("#fff5e3") },
    uMoodRimTint: { value: new Color("#f5c270") },
  };
}

export interface SurfaceMaterialBundle {
  hologram: ShaderMaterial;
  hologramBack: ShaderMaterial;
  heatmap: ShaderMaterial;
  wireframe: ShaderMaterial;
  uniforms: SurfaceUniforms;
  clippingPlane: Plane;
}

const WIREFRAME_VERTEX = /* glsl */ `
  ${AERO_FLEX_GLSL}

  varying vec3 vLocalPosition;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    vLocalPosition = position;
    vec3 flexedPos = position;
    flexedPos.y += aeroFlexY(position.z);
    vec3 flexedNormal = aeroFlexNormal(normal, position.z);
    vec4 worldPosition = modelMatrix * vec4(flexedPos, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * flexedNormal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WIREFRAME_FRAGMENT = /* glsl */ `
  uniform vec3  uEdgeColor;
  uniform float uBuildActive;
  uniform float uBuildY;
  uniform float uSlicerActive;
  uniform float uSlicerHeight;

  varying vec3 vLocalPosition;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    if (uBuildActive > 0.005 && vLocalPosition.y > uBuildY + 0.04) {
      discard;
    }

    if (uSlicerActive > 0.5 && vWorldPosition.y > uSlicerHeight) {
      discard;
    }

    // Trace whisper-clean platinum silhouette rims & active laser weave band without haze
    float ndotv = clamp(abs(dot(normalize(vWorldNormal), normalize(vViewDirection))), 0.0, 1.0);
    float edgeMask = pow(max(1.0 - ndotv, 1e-4), 3.6);
    float alpha = edgeMask * 0.10;

    if (uBuildActive > 0.005) {
      float band = 1.0 - smoothstep(0.0, 0.14, abs(vLocalPosition.y - uBuildY));
      alpha += band * 0.20 * uBuildActive;
    }

    vec3 wireTint = mix(vec3(0.88, 0.68, 0.38), uEdgeColor, 0.45);
    gl_FragColor = vec4(wireTint, clamp(alpha, 0.0, 0.26));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Surface, heatmap, and flex-aware wireframe materials share one uniform object,
 * so flex, laser assembly builds, and slicer clipping stay synchronized automatically.
 */
export function createSurfaceMaterials(): SurfaceMaterialBundle {
  const uniforms = createSurfaceUniforms();
  const clippingPlane = new Plane(new Vector3(0, -1, 0), 0);

  const hologram = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: HOLOGRAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: FrontSide,
    blending: NormalBlending,
    clipping: true,
  });
  hologram.name = "holo-surface";

  const hologramBack = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: HOLOGRAM_BACKFACE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: BackSide,
    blending: NormalBlending,
    clipping: true,
  });
  hologramBack.name = "holo-surface-backface";

  const heatmap = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SURFACE_VERTEX,
    fragmentShader: HEATMAP_FRAGMENT,
    transparent: true,
    depthWrite: true,
    side: DoubleSide,
    blending: NormalBlending,
    clipping: true,
  });
  heatmap.name = "aero-heatmap";

  const wireframe = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: WIREFRAME_VERTEX,
    fragmentShader: WIREFRAME_FRAGMENT,
    wireframe: true,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
  wireframe.name = "holo-wireframe";

  return { hologram, hologramBack, heatmap, wireframe, uniforms, clippingPlane };
}

/**
 * Illuminated internal aerospace wing skeleton shader (NACA ribs, main spars, tungsten stress joints).
 * Shares identical GPU wingtip flex and materializes ahead of the outer titanium skin during laser builds.
 */
const SKELETON_VERTEX = /* glsl */ `
  ${AERO_FLEX_GLSL}

  varying vec3 vLocalPosition;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    vLocalPosition = position;

    vec3 flexedPos = position;
    flexedPos.y += aeroFlexY(position.z);
    vec3 flexedNormal = aeroFlexNormal(normal, position.z);

    vec4 worldPosition = modelMatrix * vec4(flexedPos, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * flexedNormal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKELETON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3  uColor;
  uniform vec3  uGlowColor;
  uniform float uOpacity;
  uniform float uBuildActive;
  uniform float uRibBuildY;
  uniform float uSlicerActive;
  uniform float uSlicerHeight;
  uniform float uBandWidth;
  uniform vec3  uBandColor;

  varying vec3 vLocalPosition;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    float ignitionGlow = 0.0;
    if (uBuildActive > 0.005) {
      float above = vLocalPosition.y - uRibBuildY;
      if (above > 0.03) {
        discard;
      }
      ignitionGlow = (1.0 - smoothstep(0.0, 0.09, abs(above))) * uBuildActive;
    }

    if (uSlicerActive > 0.5 && vWorldPosition.y > uSlicerHeight + 0.005) {
      discard;
    }

    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }

    float ndotv = clamp(dot(normal, normalize(vViewDirection)), 0.0, 1.0);
    float fresnel = pow(max(1.0 - ndotv, 1e-4), 1.6);
    float keyLight = clamp(dot(normal, normalize(vec3(0.4, 0.85, 0.35))), 0.0, 1.0);

    // Crisp harmonic energy current traveling outward from wing root to tips along internal frame
    float flowPhase = fract(abs(vLocalPosition.z) * 0.42 - uTime * 0.34);
    float surge = exp(-pow((flowPhase - 0.5) * 9.0, 2.0));
    float pulseWave = 0.90 + 0.10 * sin(abs(vLocalPosition.z) * 5.2 - uTime * 2.4);

    vec3 color = mix(uColor * (0.58 + keyLight * 0.38), uGlowColor, 0.16 + fresnel * 0.28);
    color *= pulseWave;
    color += uGlowColor * (surge * 0.16 + ignitionGlow * 1.15);
    color += vec3(1.0, 0.93, 0.78) * (fresnel * surge * 0.10);

    if (uSlicerActive > 0.5) {
      float band = 1.0 - smoothstep(0.0, uBandWidth * 1.3, abs(vWorldPosition.y - uSlicerHeight));
      color = mix(color, uBandColor * 1.25, band * 0.88);
    }

    float slicerBoost = uSlicerActive > 0.5 ? 0.22 : 0.0;
    float alpha = clamp(uOpacity * (0.78 + fresnel * 0.16 + surge * 0.10 + ignitionGlow * 0.45) + slicerBoost, 0.0, 0.92);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface SkeletonUniforms {
  uTime: { value: number };
  uColor: { value: Color };
  uGlowColor: { value: Color };
  uOpacity: { value: number };
  uFlexAmount: { value: number };
  uFlexSpan: { value: number };
  uBuildActive: { value: number };
  uRibBuildY: { value: number };
  uSlicerActive: { value: number };
  uSlicerHeight: { value: number };
  uBandWidth: { value: number };
  uBandColor: { value: Color };
}

export function createSkeletonMaterial(options: {
  name: string;
  color: string;
  glowColor: string;
  opacity?: number;
  additive?: boolean;
}): { material: ShaderMaterial; uniforms: SkeletonUniforms } {
  const uniforms: SkeletonUniforms = {
    uTime: { value: 0 },
    uColor: { value: new Color(options.color) },
    uGlowColor: { value: new Color(options.glowColor) },
    uOpacity: { value: options.opacity ?? 0.94 },
    uFlexAmount: { value: 0 },
    uFlexSpan: { value: 1.35 },
    uBuildActive: { value: 0 },
    uRibBuildY: { value: 4.0 },
    uSlicerActive: { value: 0 },
    uSlicerHeight: { value: 0 },
    uBandWidth: { value: 0.018 },
    uBandColor: { value: new Color("#dfa958") },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SKELETON_VERTEX,
    fragmentShader: SKELETON_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: options.additive ? AdditiveBlending : NormalBlending,
  });
  material.name = options.name;

  return { material, uniforms };
}

/**
 * Hinged control-surface shader (Drone ailerons, F1 DRS cascade flaps, Stealth UAV elevons).
 * Applies wing-local GPU aeroelastic bending after hinge articulation so flaps never detach from flexing wingtips.
 */
const FLAP_VERTEX = /* glsl */ `
  ${AERO_FLEX_GLSL}

  uniform mat4 uHingeToModel;
  uniform mat4 uGroupMatrix;

  varying vec3 vFlapLocal;
  varying vec3 vWingLocal;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    vFlapLocal = position;

    // Map articulated flap vertex into modelGroup-local wing coordinates
    vec3 wingPos = (uHingeToModel * vec4(position, 1.0)).xyz;
    vec3 wingNormal = normalize(mat3(uHingeToModel) * normal);
    vWingLocal = wingPos;

    // Apply exact same spanwise aeroelastic lift flex as outer wing & ribs
    wingPos.y += aeroFlexY(wingPos.z);
    wingNormal = aeroFlexNormal(wingNormal, wingPos.z);

    vec4 worldPosition = uGroupMatrix * vec4(wingPos, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWorldNormal = normalize(mat3(uGroupMatrix) * wingNormal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FLAP_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uBuildActive;
  uniform float uBuildY;
  uniform float uSlicerActive;
  uniform float uSlicerHeight;

  varying vec3 vFlapLocal;
  varying vec3 vWingLocal;
  varying vec3 vWorldPosition;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    float laserEdge = 0.0;
    if (uBuildActive > 0.005) {
      float above = vWingLocal.y - uBuildY;
      if (above > 0.032) {
        discard;
      }
      laserEdge = (1.0 - smoothstep(0.0, 0.05, abs(above))) * uBuildActive;
    }

    if (uSlicerActive > 0.5 && vWorldPosition.y > uSlicerHeight + 0.005) {
      discard;
    }

    vec3 normal = normalize(vWorldNormal);
    if (!gl_FrontFacing) {
      normal = -normal;
    }

    vec3 viewDir = normalize(vViewDirection);
    float ndotv = clamp(dot(normal, viewDir), 0.0, 1.0);
    float fresnel = pow(max(1.0 - ndotv, 1e-4), 1.9);
    float keyLight = clamp(dot(normal, normalize(vec3(0.45, 0.84, 0.36))), 0.0, 1.0);
    vec3 halfVec = normalize(normalize(vec3(0.45, 0.84, 0.36)) + viewDir);
    float specSharp = pow(max(dot(normal, halfVec), 0.0), 72.0);
    vec3 refl = reflect(-viewDir, normal);
    float studioTop = smoothstep(0.25, 0.82, refl.y) * exp(-pow(refl.z * 2.0, 2.0));

    // Half-transparent frosted smoked-obsidian airfoil flap with studio softbox & thin-film rim
    vec3 baseMetal = mix(vec3(0.065, 0.045, 0.028), vec3(0.245, 0.172, 0.104), keyLight);
    vec3 champagneRim = vec3(0.94, 0.76, 0.44);
    vec3 copperHinge = vec3(1.0, 0.60, 0.26);

    // Highlight hinge leading-edge line (vFlapLocal.x near 0) so flap articulation reads cleanly
    float hingeStripe = 1.0 - smoothstep(0.0, 0.036, abs(vFlapLocal.x));
    float pulse = 0.90 + 0.10 * sin(uTime * 2.6);

    vec3 color = baseMetal + vec3(0.95, 0.88, 0.78) * (studioTop * 0.28 + specSharp * 0.44);
    color += champagneRim * fresnel * 0.76;
    color = mix(color, copperHinge * 1.18 * pulse, hingeStripe * 0.86);
    color += vec3(1.0, 0.92, 0.74) * laserEdge * 1.45;

    float alpha = clamp(uOpacity * (0.58 + fresnel * 0.32 + hingeStripe * 0.26 + laserEdge * 0.28), 0.0, 0.94);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface FlapUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uFlexAmount: { value: number };
  uFlexSpan: { value: number };
  uBuildActive: { value: number };
  uBuildY: { value: number };
  uSlicerActive: { value: number };
  uSlicerHeight: { value: number };
  uHingeToModel: { value: Matrix4 };
  uGroupMatrix: { value: Matrix4 };
}

export function createFlapMaterial(): {
  material: ShaderMaterial;
  uniforms: FlapUniforms;
} {
  const uniforms: FlapUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.92 },
    uFlexAmount: { value: 0 },
    uFlexSpan: { value: 1.35 },
    uBuildActive: { value: 0 },
    uBuildY: { value: 4.0 },
    uSlicerActive: { value: 0 },
    uSlicerHeight: { value: 0 },
    uHingeToModel: { value: new Matrix4() },
    uGroupMatrix: { value: new Matrix4() },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: FLAP_VERTEX,
    fragmentShader: FLAP_FRAGMENT,
    transparent: true,
    depthWrite: true,
    side: DoubleSide,
    blending: NormalBlending,
  });
  material.name = "holo-control-flap";

  return { material, uniforms };
}

/**
 * Upward volumetric projection light cone & laser curtains rising from the 3D holo-projector base.
 * Uses smooth view-angle Fresnel edge fading so it reads as soft optical light, never a hard cone primitive.
 */
const PROJECTOR_BEAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const PROJECTOR_BEAM_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uBuildActive;
  uniform vec3  uBeamColor;
  uniform vec3  uAccentColor;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;

  void main() {
    // Heavy Fresnel edge feathering produces a whisper-soft gallery mist veil with zero hard edges
    float ndotv = abs(dot(normalize(vWorldNormal), normalize(vViewDirection)));
    float edgeSoftness = pow(clamp(ndotv, 0.0, 1.0), 2.35);

    // Quiet launch from obsidian aperture dissolving seamlessly upward before the wing
    float baseLaunch = smoothstep(0.0, 0.12, vUv.y);
    float topFade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.95);

    // Subtle breathing optical mist currents (no harsh sci-fi beam stripes)
    float angle = vUv.x * 6.2831853;
    float mistWaves = 0.68
      + 0.20 * sin(angle * 6.0 + uTime * 0.22)
      + 0.12 * sin(angle * 14.0 - uTime * 0.36);
    float upwardBreath = 0.88 + 0.12 * sin(vUv.y * 16.0 - uTime * 1.6);

    vec3 color = mix(uBeamColor, uAccentColor, uBuildActive * 0.38);
    float alpha = baseLaunch * topFade * edgeSoftness * mistWaves * upwardBreath * (0.095 + uBuildActive * 0.065) * uIntensity;

    if (alpha < 0.002) {
      discard;
    }

    gl_FragColor = vec4(color * (0.88 + uBuildActive * 0.38), clamp(alpha, 0.0, 0.20));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ProjectorBeamUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uBuildActive: { value: number };
  uBeamColor: { value: Color };
  uAccentColor: { value: Color };
}

export function createProjectorBeamMaterial(options?: {
  beamColor?: string;
  accentColor?: string;
}): { material: ShaderMaterial; uniforms: ProjectorBeamUniforms } {
  const uniforms: ProjectorBeamUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.78 },
    uBuildActive: { value: 0 },
    uBeamColor: { value: new Color(options?.beamColor ?? "#e2bc7e") },
    uAccentColor: { value: new Color(options?.accentColor ?? "#f09d52") },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: PROJECTOR_BEAM_VERTEX,
    fragmentShader: PROJECTOR_BEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.name = "holo-projector-beam";

  return { material, uniforms };
}

/**
 * Optical Fresnel diffraction aperture lens shader inside the 3D holo-projector emitter well.
 * Renders crisp concentric interference rings, rotating optical iris segments, and a focused photon core.
 */
const EMITTER_LENS_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMITTER_LENS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uBuildActive;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) {
      discard;
    }

    float angle = r > 1e-4 ? atan(centered.y, centered.x) : 0.0;

    // Deep smoked-obsidian optical lens chamber with quiet pearl-white pinpoint center
    float core = exp(-r * r * 28.0);
    float innerHalo = exp(-r * r * 4.4);

    // Delicate expanding monochrome optical ripples + razor-thin horological concentric rings
    float rings = smoothstep(0.84, 1.0, sin(r * 24.0 - uTime * 1.8));
    float crispRing1 = 1.0 - smoothstep(0.0, 0.014, abs(r - 0.38));
    float crispRing2 = 1.0 - smoothstep(0.0, 0.012, abs(r - 0.68));
    float crispRing3 = 1.0 - smoothstep(0.0, 0.018, abs(r - 0.95));

    // Rotating 12-blade minimalist iris hairline ticks
    float irisMask = smoothstep(0.56, 0.60, r) * (1.0 - smoothstep(0.84, 0.88, r));
    float blades = smoothstep(0.88, 0.97, sin(angle * 12.0 + uTime * 0.30)) * irisMask;

    // Quiet single sweeping pearl caustic
    float sweep = smoothstep(0.95, 1.0, sin(angle * 2.0 - uTime * 0.85)) * smoothstep(0.22, 0.84, r);

    vec3 obsidianMist = vec3(0.16, 0.12, 0.08);
    vec3 brushedBronze = vec3(0.84, 0.64, 0.34);
    vec3 paleChampagne = vec3(1.0, 0.93, 0.78);
    vec3 warmCopper = vec3(0.96, 0.56, 0.24);

    vec3 color = obsidianMist * innerHalo * 0.85;
    color += brushedBronze * (innerHalo * 0.18 + rings * 0.09 * (1.0 - r) + crispRing1 * 0.38 + crispRing2 * 0.26 + crispRing3 * 0.44);
    color += mix(brushedBronze, warmCopper, 0.48 + uBuildActive * 0.35) * (blades * 0.38 + sweep * 0.24);
    color += mix(brushedBronze, paleChampagne, core) * core * (0.58 + uBuildActive * 0.28);

    float edgeFade = 1.0 - smoothstep(0.93, 1.0, r);
    float alpha = clamp((innerHalo * 0.28 + core * 0.62 + crispRing1 * 0.36 + crispRing2 * 0.28 + crispRing3 * 0.46 + rings * 0.08 + blades * 0.26) * edgeFade * uIntensity, 0.0, 0.78);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface EmitterLensUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uBuildActive: { value: number };
}

export function createEmitterLensMaterial(): {
  material: ShaderMaterial;
  uniforms: EmitterLensUniforms;
} {
  const uniforms: EmitterLensUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.95 },
    uBuildActive: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: EMITTER_LENS_VERTEX,
    fragmentShader: EMITTER_LENS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.name = "holo-emitter-lens";

  return { material, uniforms };
}

/**
 * Rising optical photon dust motes drifting smoothly upward through the holo-projector light cone.
 * Uses GPU-animated cylindrical motion and soft circular Gaussian halos with zero per-frame JS buffer writes.
 */
const PHOTON_DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBaseY;
  uniform float uBeamHeight;

  attribute vec4 aParams; // x: angle, y: radialFrac, z: phase, w: speed
  attribute float aSize;
  attribute float aTint;  // 0..1 cyan -> ice -> tungsten

  varying float vHeightFrac;
  varying float vTint;
  varying float vTwinkle;

  void main() {
    float h = fract(aParams.z + uTime * aParams.w);
    vHeightFrac = h;
    vTint = aTint;

    // Cone widens gently from aperture (r ~ 0.68) to wing zone (r ~ 1.48)
    float coneRadius = mix(0.68, 1.48, h) * aParams.y;
    float swirlAngle = aParams.x + h * 0.42 + uTime * 0.14 * (0.6 + aParams.y * 0.4);
    float y = uBaseY + h * uBeamHeight;

    vec3 worldPos = vec3(
      cos(swirlAngle) * coneRadius,
      y,
      sin(swirlAngle) * coneRadius
    );

    vTwinkle = 0.72 + 0.28 * sin(uTime * 3.8 + aParams.z * 28.0);

    vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float dist = max(-mvPos.z, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 240.0) / dist, 1.8, 14.0);
  }
`;

const PHOTON_DUST_FRAGMENT = /* glsl */ `
  uniform float uIntensity;
  uniform float uBuildActive;

  varying float vHeightFrac;
  varying float vTint;
  varying float vTwinkle;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float r2 = dot(p, p);
    if (r2 > 0.25) {
      discard;
    }

    // Soft optical bokeh core with gentle outer glow
    float core = exp(-r2 * 34.0);
    float halo = exp(-r2 * 10.5) * 0.45;
    float shape = core + halo;

    float fadeIn = smoothstep(0.0, 0.14, vHeightFrac);
    float fadeOut = 1.0 - smoothstep(0.62, 1.0, vHeightFrac);

    vec3 warmBronze = vec3(0.84, 0.62, 0.32);
    vec3 paleChampagne = vec3(0.99, 0.90, 0.72);
    vec3 roseCopper = vec3(0.95, 0.54, 0.24);

    vec3 tintColor = vTint < 0.78
      ? mix(warmBronze, paleChampagne, vTint / 0.78)
      : mix(paleChampagne, roseCopper, (vTint - 0.78) / 0.22);

    float boost = 0.78 + uBuildActive * 0.38;
    float alpha = clamp(shape * fadeIn * fadeOut * vTwinkle * uIntensity * 0.46 * boost, 0.0, 0.74);

    gl_FragColor = vec4(tintColor * (0.95 + core * 0.35), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface PhotonDustUniforms {
  uTime: { value: number };
  uPixelRatio: { value: number };
  uBaseY: { value: number };
  uBeamHeight: { value: number };
  uIntensity: { value: number };
  uBuildActive: { value: number };
}

export function createPhotonDustMaterial(params: {
  baseY: number;
  beamHeight: number;
}): {
  material: ShaderMaterial;
  uniforms: PhotonDustUniforms;
} {
  const uniforms: PhotonDustUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
    uBaseY: { value: params.baseY },
    uBeamHeight: { value: params.beamHeight },
    uIntensity: { value: 0.92 },
    uBuildActive: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: PHOTON_DUST_VERTEX,
    fragmentShader: PHOTON_DUST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  material.name = "holo-photon-dust";

  return { material, uniforms };
}

/**
 * Optical radial-faded laser scan ring for the climbing holographic assembly sweep.
 * Renders a razor-sharp incandescent perimeter + rotating radar ticks with a silky inward fade to zero (no solid saucer).
 */
const LASER_SCAN_DISC_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LASER_SCAN_DISC_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0 || r < 0.58) {
      discard;
    }

    float angle = r > 1e-4 ? atan(centered.y, centered.x) : 0.0;

    // Razor-sharp outer laser perimeter + delicate inner calibration ring
    float outerRim = 1.0 - smoothstep(0.0, 0.022, abs(r - 0.98));
    float innerRim = 1.0 - smoothstep(0.0, 0.012, abs(r - 0.89));
    // Soft inward trailing optical veil dissolving cleanly to zero before r = 0.60
    float inwardVeil = smoothstep(0.60, 0.98, r) * (1.0 - smoothstep(0.98, 1.0, r));
    // Fine rotating 24-tick radial vernier marks near the perimeter
    float tickMask = smoothstep(0.89, 0.91, r) * (1.0 - smoothstep(0.96, 0.98, r));
    float ticks = smoothstep(0.88, 0.98, sin(angle * 24.0 - uTime * 1.6)) * tickMask;
    // Dual counter-sweeping laser emitter hotspots along the ring
    float emitterArc = smoothstep(0.82, 1.0, sin(angle * 2.0 + uTime * 2.8));

    vec3 champagneGold = vec3(0.92, 0.72, 0.40);
    vec3 roseCopper = vec3(0.96, 0.54, 0.22);
    vec3 paleHot = vec3(1.0, 0.94, 0.80);

    vec3 color = champagneGold * (inwardVeil * 0.22 + innerRim * 0.48);
    color += mix(champagneGold, roseCopper, 0.52 + emitterArc * 0.48) * (outerRim * 0.90 + ticks * 0.52);
    color += paleHot * outerRim * emitterArc * 0.56;

    float alpha = clamp((inwardVeil * 0.10 + innerRim * 0.28 + outerRim * 0.78 + ticks * 0.36) * uOpacity, 0.0, 0.84);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface LaserScanDiscUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
}

export function createLaserScanDiscMaterial(): {
  material: ShaderMaterial;
  uniforms: LaserScanDiscUniforms;
} {
  const uniforms: LaserScanDiscUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: LASER_SCAN_DISC_VERTEX,
    fragmentShader: LASER_SCAN_DISC_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.name = "holo-laser-scan-disc";

  return { material, uniforms };
}

/**
 * Camera-aligned volumetric F1 smoke streamline & wingtip vortex ribbon shader.
 */
const RIBBON_VERTEX = /* glsl */ `
  uniform float uWidthScale;

  attribute vec3  aTangent;
  attribute float aSide;
  attribute vec2  aUv;
  attribute vec3  aState;
  attribute float aWidth;
  attribute float aSeed;

  varying vec2  vUv;
  varying vec3  vState;
  varying float vSeed;

  void main() {
    vUv = aUv;
    vState = aState;
    vSeed = aSeed;

    vec4 worldCenter = modelMatrix * vec4(position, 1.0);
    vec3 viewDir = normalize(cameraPosition - worldCenter.xyz);
    vec3 tangent = normalize(mat3(modelMatrix) * aTangent);

    vec3 right = cross(tangent, viewDir);
    float rLen = length(right);
    if (rLen < 1e-4) {
      right = vec3(0.0, 1.0, 0.0);
    } else {
      right /= rLen;
    }

    vec3 displaced = worldCenter.xyz + right * (aSide * aWidth * uWidthScale);
    gl_Position = projectionMatrix * viewMatrix * vec4(displaced, 1.0);
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uFlowSpeed;
  uniform float uDensity;
  uniform float uFlowMode;

  varying vec2  vUv;
  varying vec3  vState;
  varying float vSeed;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    float across = abs(vUv.y - 0.5) * 2.0;
    float suction = clamp(vState.x, 0.0, 1.0);
    float pressure = clamp(vState.y, 0.0, 1.0);
    float turbulence = clamp(vState.z, 0.0, 1.0);

    float phase = vUv.x * 8.5 - uTime * uFlowSpeed + vSeed * 23.0;
    float wispMain = noise2(vec2(phase * 1.25, vUv.y * 2.8 + vSeed * 11.0));
    float wispFine = noise2(vec2(phase * 2.9 + turbulence * 1.6, vUv.y * 5.0 - uTime * 1.1));
    float pulse = 0.78 + 0.22 * sin(phase * 2.2 + wispMain * 2.8);

    float coreTightness = mix(10.5, 4.2, turbulence);
    float core = exp(-across * across * coreTightness);
    float mist = smoothstep(1.0, 0.08, across) * mix(0.24, 0.56, wispMain);
    float breakup = mix(1.0, 0.54 + wispFine * 0.62, turbulence);

    // Mode 0: Vapor (photographic silver smoke)
    vec3 darkLaminar   = vec3(0.74, 0.80, 0.88);
    vec3 darkSuction   = vec3(0.46, 0.76, 0.92);
    vec3 darkCompress  = vec3(0.92, 0.64, 0.30);
    vec3 darkTurbulent = vec3(0.90, 0.30, 0.24);
    vec3 vaporColor = mix(darkLaminar, darkSuction, smoothstep(0.26, 0.76, suction));
    vaporColor = mix(vaporColor, darkCompress, smoothstep(0.38, 0.74, pressure));
    vaporColor = mix(vaporColor, darkTurbulent, smoothstep(0.44, 0.82, max(turbulence, pressure * 0.88)));

    // Mode 1: Speed Map (crisp high-contrast velocity & stagnation thermals)
    float speedSignal = clamp(suction * 0.72 + pressure * 0.45 + (1.0 - across) * 0.14, 0.0, 1.0);
    vec3 speedSlow = vec3(0.24, 0.56, 0.88);
    vec3 speedMid  = vec3(0.32, 0.86, 0.68);
    vec3 speedFast = vec3(0.98, 0.72, 0.22);
    vec3 speedPeak = vec3(0.96, 0.28, 0.22);
    vec3 speedColor = mix(speedSlow, speedMid, smoothstep(0.18, 0.48, speedSignal));
    speedColor = mix(speedColor, speedFast, smoothstep(0.48, 0.74, speedSignal));
    speedColor = mix(speedColor, speedPeak, smoothstep(0.74, 0.96, speedSignal));

    // Mode 2: Vortex Cores (subdued laminar veil, illuminated turbulent/helical cores)
    float vortexSignal = clamp(turbulence * 0.95 + pressure * 0.4, 0.0, 1.0);
    vec3 vortexColor = mix(vec3(0.24, 0.28, 0.34), vec3(0.98, 0.68, 0.24), smoothstep(0.25, 0.65, vortexSignal));
    vortexColor = mix(vortexColor, vec3(0.98, 0.34, 0.30), smoothstep(0.62, 0.95, vortexSignal));

    vec3 darkColor = vaporColor;
    darkColor = mix(darkColor, speedColor, clamp(uFlowMode, 0.0, 1.0) * (1.0 - step(1.5, uFlowMode)));
    darkColor = mix(darkColor, vortexColor, step(1.5, uFlowMode));

    float modeAlphaBoost = mix(1.0, 1.28, clamp(uFlowMode, 0.0, 1.0) * (1.0 - step(1.5, uFlowMode)));
    if (uFlowMode > 1.5) {
      modeAlphaBoost = mix(0.22, 1.72, smoothstep(0.18, 0.72, vortexSignal));
    }

    vec3 coreColor = darkColor * (0.94 + core * 0.34);

    float endFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
    float alpha = (core * 0.26 + mist * 0.13) * pulse * breakup * endFade * uOpacity * uDensity * modeAlphaBoost;

    if (alpha < 0.004) {
      discard;
    }

    gl_FragColor = vec4(coreColor, clamp(alpha, 0.0, 0.48));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface RibbonUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uFlowSpeed: { value: number };
  uDensity: { value: number };
  uWidthScale: { value: number };
  uFlowMode: { value: number };
}

export interface RibbonMaterialBundle {
  material: ShaderMaterial;
  uniforms: RibbonUniforms;
}

export function createStreamRibbonMaterial(
  widthScale = 1,
): RibbonMaterialBundle {
  const uniforms: RibbonUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uFlowSpeed: { value: 3.4 },
    uDensity: { value: 0.55 },
    uWidthScale: { value: widthScale },
    uFlowMode: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: RIBBON_VERTEX,
    fragmentShader: RIBBON_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: NormalBlending,
  });
  material.name = "cfd-smoke-ribbons";

  return { material, uniforms };
}

const PARTICLE_VERTEX = /* glsl */ `
  uniform float uSize;
  uniform float uPixelRatio;
  uniform float uOpacity;

  attribute float aSpeed;
  attribute float aPressure;
  attribute float aLife;

  varying float vPressure;
  varying float vAlpha;

  void main() {
    vPressure = aPressure;

    vec4 viewPosition = viewMatrix * modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewPosition;

    float depth = max(1.2, -viewPosition.z);
    float speedScale = 0.65 + aSpeed * 0.75;
    float perspective = 7.2 / depth;
    float nearFade = smoothstep(1.3, 2.5, -viewPosition.z);

    gl_PointSize = clamp(uSize * speedScale * perspective * uPixelRatio, 1.5, 12.0);

    float fadeIn = smoothstep(0.0, 0.12, aLife);
    float fadeOut = 1.0 - smoothstep(0.84, 1.0, aLife);
    float energyBoost = 0.22 + smoothstep(0.22, 0.85, aPressure) * 0.68;
    vAlpha = uOpacity * nearFade * fadeIn * fadeOut * energyBoost * (0.45 + aSpeed * 0.55);
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  varying float vPressure;
  varying float vAlpha;

  vec3 flowRamp(float t) {
    vec3 laminar    = vec3(0.76, 0.83, 0.92);
    vec3 suction    = vec3(0.32, 0.74, 0.94);
    vec3 compress   = vec3(0.95, 0.58, 0.18);
    vec3 turbulent  = vec3(0.94, 0.22, 0.20);

    vec3 color = mix(laminar, suction, smoothstep(0.22, 0.50, t));
    color = mix(color, compress, smoothstep(0.50, 0.74, t));
    color = mix(color, turbulent, smoothstep(0.74, 0.94, t));
    return color;
  }

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) {
      discard;
    }

    float core = 1.0 - smoothstep(0.0, 0.18, d);
    float glow = 1.0 - smoothstep(0.0, 0.5, d);

    vec3 color = flowRamp(clamp(vPressure, 0.0, 1.0));
    color = color * (1.0 + core * 0.55) + vec3(0.18, 0.24, 0.30) * core * 0.28;

    float alpha = vAlpha * (glow * 0.30 + core * 0.68);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.88));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ParticleUniforms {
  uSize: { value: number };
  uPixelRatio: { value: number };
  uOpacity: { value: number };
}

export interface ParticleMaterialBundle {
  material: ShaderMaterial;
  uniforms: ParticleUniforms;
}

export function createParticleMaterial(
  pixelRatio: number,
): ParticleMaterialBundle {
  const uniforms: ParticleUniforms = {
    uSize: { value: 1.9 },
    uPixelRatio: { value: pixelRatio },
    uOpacity: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: PARTICLE_VERTEX,
    fragmentShader: PARTICLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  material.name = "airflow-particles";

  return { material, uniforms };
}

const GRID_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const GRID_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3  uColor;
  uniform float uRadius;
  uniform float uRingSpacing;
  uniform float uSpokeCount;
  uniform vec3  uBrushPoint;
  uniform float uBrushActive;
  uniform vec3  uModelOffset;
  uniform float uModelSpan;
  uniform float uBeamIntensity;
  uniform float uWindActive;
  uniform vec3  uMirrorAccent;
  uniform vec3  uFloorColor;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

  float floorHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float floorNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(floorHash(i), floorHash(i + vec2(1.0, 0.0)), u.x),
      mix(floorHash(i + vec2(0.0, 1.0)), floorHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float radial = length(centered) * 2.0;
    if (radial > 1.0) {
      discard;
    }

    float angle = length(centered) > 1e-4 ? atan(centered.y, centered.x) : 0.0;
    float dist = radial * uRadius;

    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    float ndotv = clamp(viewDir.y, 0.0, 1.0);
    float floorFresnel = pow(max(1.0 - ndotv, 1e-4), 3.0);

    // Subtle micro-concrete / satin lacquer roughness texture
    float satinGrain = floorNoise(vWorldPosition.xz * 2.6) * 0.55
      + floorNoise(vWorldPosition.xz * 8.4 + vec2(3.2, -1.7)) * 0.30
      + floorNoise(vec2(dist * 7.5, angle * 12.0)) * 0.15;

    vec2 p = vWorldPosition.xz;
    float plinthR = length(p);

    // Architectural bay reflection: sharp overhead softbox strip in mirror floor
    vec3 refl = reflect(-viewDir, normalize(vec3((satinGrain - 0.5) * 0.028, 1.0, (satinGrain - 0.5) * 0.028)));
    float softboxBlade = smoothstep(0.14, 0.78, refl.y) * exp(-pow(refl.z * 3.2, 2.0));
    float sideStrip = pow(max(dot(refl, normalize(vec3(-0.84, 0.28, 0.44))), 0.0), 7.0);

    // Soft grounded specimen contact shadow ellipse directly beneath wing
    vec2 modelP = p - uModelOffset.xz * 1.05;
    float spanAxis = max(uModelSpan * 0.92, 0.72);
    float wingEllipse = length(vec2(modelP.x / 0.92, modelP.y / spanAxis));
    float contactShadow = exp(-wingEllipse * wingEllipse * 1.85);
    float broadShadow = exp(-wingEllipse * wingEllipse * 0.52);

    // Pure dark architectural obsidian bay mirror floor
    vec3 darkStudioRefl = vec3(0.088, 0.092, 0.098) * softboxBlade + vec3(0.028, 0.036, 0.048) * sideStrip;
    vec3 baseFloor = uFloorColor + darkStudioRefl * (0.34 + floorFresnel * 0.95);

    float apertureMirror = exp(-pow((plinthR - 1.56) * 1.25, 2.0)) * smoothstep(1.38, 1.62, plinthR);
    float broadAura = exp(-plinthR * plinthR * 0.14) * smoothstep(1.36, 1.88, plinthR);
    float shimmer = 0.90 + 0.10 * satinGrain;

    vec3 accentRefl = uMirrorAccent * (apertureMirror * 0.14 + broadAura * 0.045)
      * uBeamIntensity * shimmer * (0.50 + floorFresnel * 0.65);

    vec3 windRefl = vec3(0.24, 0.42, 0.58) * broadAura * uWindActive * (0.06 + floorFresnel * 0.14);

    // Grounded specimen contact shadow ellipse
    float shadowFactor = 1.0 - contactShadow * 0.48 - broadShadow * 0.22;
    float aoRing = smoothstep(1.36, 1.58, plinthR) * (1.0 - smoothstep(1.58, 2.06, plinthR));

    // Whisper-quiet hairline datum rings (zero spoke clutter)
    float ringPhase = fract(dist / (uRingSpacing * 1.45));
    float rings = (smoothstep(0.986, 1.0, ringPhase) + smoothstep(0.014, 0.0, ringPhase))
      * smoothstep(1.58, 1.85, plinthR)
      * (1.0 - smoothstep(0.45, 0.72, radial));

    float brushDist = length(p - uBrushPoint.xz);
    float brushBeacon = uBrushActive * (1.0 - smoothstep(0.0, 1.65, brushDist)) * 0.34;

    float etchStrength = rings * 0.22 + brushBeacon;
    vec3 etchColor = mix(uColor, uMirrorAccent, clamp(brushBeacon * 1.4, 0.0, 0.8)) * etchStrength * 0.42;

    vec3 color = (baseFloor + accentRefl + windRefl + etchColor) * shadowFactor * (1.0 - aoRing * 0.55);

    float edgeFade = 1.0 - smoothstep(0.38, 0.98, radial);
    float alpha = clamp(edgeFade * (0.94 + etchStrength * 0.06), 0.0, 0.98);

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface GridUniforms {
  uTime: { value: number };
  uColor: { value: Color };
  uRadius: { value: number };
  uRingSpacing: { value: number };
  uSpokeCount: { value: number };
  uBrushPoint: { value: Vector3 };
  uBrushActive: { value: number };
  uModelOffset: { value: Vector3 };
  uModelSpan: { value: number };
  uBeamIntensity: { value: number };
  uWindActive: { value: number };
  uMirrorAccent: { value: Color };
  uFloorColor: { value: Color };
}

export function createFloorGridMaterial(): {
  material: ShaderMaterial;
  uniforms: GridUniforms;
} {
  const uniforms: GridUniforms = {
    uTime: { value: 0 },
    uColor: { value: new Color("#666a72") },
    uRadius: { value: 14 },
    uRingSpacing: { value: 0.78 },
    uSpokeCount: { value: 48 },
    uBrushPoint: { value: new Vector3() },
    uBrushActive: { value: 0 },
    uModelOffset: { value: new Vector3() },
    uModelSpan: { value: 1.35 },
    uBeamIntensity: { value: 1 },
    uWindActive: { value: 0 },
    uMirrorAccent: { value: new Color("#d69e52") },
    uFloorColor: { value: new Color("#06070a") },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: GRID_VERTEX,
    fragmentShader: GRID_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
  material.name = "holo-mirror-floor";

  return { material, uniforms };
}

/**
 * Animated procedural optical glass caustics projected across the dark mirror floor ring.
 * Dual-octave Voronoi interference webs dance organically around the obsidian projector base.
 */
const CAUSTICS_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const CAUSTICS_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uBuildActive;
  uniform vec3  uModelOffset;
  uniform vec3  uCausticPrimary;
  uniform vec3  uCausticSecondary;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

  vec2 causticHash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }

  float causticVoronoi(vec2 x, float t) {
    vec2 n = floor(x);
    vec2 f = fract(x);
    float md1 = 8.0;
    float md2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = causticHash2(n + g);
        o = 0.5 + 0.42 * sin(t + 6.28318 * o);
        vec2 r = g + o - f;
        float d = dot(r, r);
        if (d < md1) {
          md2 = md1;
          md1 = d;
        } else if (d < md2) {
          md2 = d;
        }
      }
    }
    float edge = sqrt(md2) - sqrt(md1);
    return exp(-edge * 11.2);
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0 || r < 0.44) {
      discard;
    }

    vec2 p = vWorldPosition.xz - uModelOffset.xz * 0.42;
    float t = uTime * 0.48;

    float c1 = causticVoronoi(p * 2.45 + vec2(t * 0.12, -t * 0.08), t);
    float c2 = causticVoronoi(p * 4.15 - vec2(t * 0.09, t * 0.14), t * 1.24 + 1.7);
    float web = clamp(c1 * 0.58 + c2 * 0.44 + c1 * c2 * 0.92, 0.0, 1.4);
    web = pow(web, 1.85);

    float innerFade = smoothstep(0.46, 0.58, r);
    float outerFade = pow(1.0 - smoothstep(0.58, 1.0, r), 1.45);
    float envelope = innerFade * outerFade;

    vec3 paleCore = mix(uCausticPrimary, vec3(1.0), 0.72);
    vec3 color = mix(uCausticPrimary, uCausticSecondary, clamp(c2 * 0.42, 0.0, 1.0));
    color = mix(color, paleCore, smoothstep(0.52, 1.15, web));

    float strength = web * envelope * uIntensity * (0.145 + uBuildActive * 0.12);
    if (strength < 0.002) {
      discard;
    }

    gl_FragColor = vec4(color * (0.88 + web * 0.36), clamp(strength, 0.0, 0.26));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface CausticsUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uBuildActive: { value: number };
  uModelOffset: { value: Vector3 };
  uCausticPrimary: { value: Color };
  uCausticSecondary: { value: Color };
}

export function createCausticsMaterial(): {
  material: ShaderMaterial;
  uniforms: CausticsUniforms;
} {
  const uniforms: CausticsUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0.85 },
    uBuildActive: { value: 0 },
    uModelOffset: { value: new Vector3() },
    uCausticPrimary: { value: new Color("#e0a34d") },
    uCausticSecondary: { value: new Color("#f08038") },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: CAUSTICS_VERTEX,
    fragmentShader: CAUSTICS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  material.name = "holo-optical-caustics";

  return { material, uniforms };
}

/**
 * Cinema-grade post-processing pass combining:
 * 1. Radial edge chromatic dispersion (zero at center, gentle optical lens split toward viewport corners)
 * 2. Soft studio lens vignette framing the 3D specimen
 * 3. Triangular-PDF filmic micro-dither eliminating 8-bit dark gradient banding
 */
export const OpticalCinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uChromaticAmount: { value: 0.0016 },
    uVignetteStrength: { value: 0.34 },
    uDitherAmount: { value: 0.0032 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;

    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uChromaticAmount;
    uniform float uVignetteStrength;
    uniform float uDitherAmount;

    varying vec2 vUv;

    float ditherHash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      // Radial cubic falloff: 100% razor-sharp center, subtle optical dispersion near lens perimeter
      vec2 shift = centered * (r2 * uChromaticAmount * 3.6);

      float r = texture2D(tDiffuse, clamp(vUv + shift, 0.0, 1.0)).r;
      vec4 baseSample = texture2D(tDiffuse, vUv);
      float b = texture2D(tDiffuse, clamp(vUv - shift, 0.0, 1.0)).b;

      vec3 color = vec3(r, baseSample.g, b);

      // Soft studio optical vignette framing the specimen cleanly
      float vignette = 1.0 - smoothstep(0.18, 0.92, r2 * 1.55) * uVignetteStrength;
      color *= vignette;

      // Triangular-PDF micro-dither removes banding in dark obsidian gradients
      float n1 = ditherHash(gl_FragCoord.xy);
      float n2 = ditherHash(gl_FragCoord.xy + vec2(17.1, 31.7));
      color += (n1 - n2) * uDitherAmount;

      gl_FragColor = vec4(max(color, vec3(0.0)), baseSample.a);
    }
  `,
};

const RETICLE_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RETICLE_FRAGMENT = /* glsl */ `
  uniform vec3  uColor;
  uniform float uTime;
  uniform float uCharge;
  uniform float uActive;

  varying vec2 vUv;

  void main() {
    vec2 centered = vUv - 0.5;
    float radius = length(centered) * 2.0;
    if (radius > 1.0) {
      discard;
    }
    float rawAngle = length(centered) > 1e-4 ? atan(centered.y, centered.x) : 0.0;
    float angle = rawAngle / 6.2831853 + 0.5;

    float ring = smoothstep(0.86, 0.9, radius) - smoothstep(0.96, 1.0, radius);
    float inner = smoothstep(0.1, 0.14, radius) - smoothstep(0.2, 0.24, radius);

    float arcMask = step(angle, uCharge);
    float chargeRing = (smoothstep(0.7, 0.74, radius) - smoothstep(0.82, 0.86, radius)) * arcMask;

    float ticks = step(0.86, fract(angle * 12.0)) * ring;
    float spin = smoothstep(0.985, 1.0, sin(angle * 6.2831853 * 3.0 - uTime * 3.0)) * ring;

    float strength = ring * 0.48 + inner * 0.72 + chargeRing * 1.15 + ticks * 0.35 + spin * 0.55;
    strength *= mix(0.45, 0.95, uActive);

    gl_FragColor = vec4(uColor * clamp(strength, 0.0, 1.2), clamp(strength, 0.0, 0.92));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface ReticleUniforms {
  uColor: { value: Color };
  uTime: { value: number };
  uCharge: { value: number };
  uActive: { value: number };
}

export function createReticleMaterial(color: string): {
  material: ShaderMaterial;
  uniforms: ReticleUniforms;
} {
  const uniforms: ReticleUniforms = {
    uColor: { value: new Color(color) },
    uTime: { value: 0 },
    uCharge: { value: 0 },
    uActive: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: RETICLE_VERTEX,
    fragmentShader: RETICLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: AdditiveBlending,
  });
  material.name = "hand-reticle";

  return { material, uniforms };
}

const SYMMETRY_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SYMMETRY_FRAGMENT = /* glsl */ `
  uniform vec3  uColor;
  uniform float uTime;
  uniform float uOpacity;

  varying vec2 vUv;

  void main() {
    vec2 grid = abs(fract(vUv * 18.0) - 0.5);
    float lines = smoothstep(0.46, 0.5, max(grid.x, grid.y));

    float sweep = smoothstep(0.97, 1.0, sin(vUv.y * 10.0 - uTime * 1.2));
    float edgeFade = 1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5));

    float strength = (lines * 0.3 + sweep * 0.5) * edgeFade;

    gl_FragColor = vec4(uColor * strength, strength * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSymmetryPlaneMaterial(): {
  material: ShaderMaterial;
  uniforms: { uColor: { value: Color }; uTime: { value: number }; uOpacity: { value: number } };
} {
  const uniforms = {
    uColor: { value: new Color("#b6bac2") },
    uTime: { value: 0 },
    uOpacity: { value: 0 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: SYMMETRY_VERTEX,
    fragmentShader: SYMMETRY_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.name = "symmetry-plane";

  return { material, uniforms };
}

export const SHADER_RESOLUTION_HINT = new Vector2(1920, 1080);

/**
 * Architectural translucent cyan-platinum Fresnel ghost silhouette for Before/After sculpt comparison.
 */
const GHOST_COMPARE_VERTEX = /* glsl */ `
  ${AERO_FLEX_GLSL}

  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;
  varying vec3 vLocalPosition;

  void main() {
    vLocalPosition = position;
    vec3 flexedPos = position;
    flexedPos.y += aeroFlexY(position.z);
    vec3 flexedNormal = aeroFlexNormal(normal, position.z);
    vec4 worldPosition = modelMatrix * vec4(flexedPos, 1.0);
    vWorldNormal = normalize(mat3(modelMatrix) * flexedNormal);
    vViewDirection = normalize(cameraPosition - worldPosition.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const GHOST_COMPARE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3  uColor;

  varying vec3 vWorldNormal;
  varying vec3 vViewDirection;
  varying vec3 vLocalPosition;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vWorldNormal), normalize(vViewDirection))), 0.0, 1.0);
    float fresnel = pow(max(1.0 - ndotv, 1e-4), 2.2);
    float contour = 1.0 - smoothstep(0.0, 0.014, abs(fract(vLocalPosition.z * 4.5 + 0.5) - 0.5));
    float chord = 1.0 - smoothstep(0.0, 0.014, abs(fract(vLocalPosition.x * 4.5 + 0.5) - 0.5));
    float grid = max(contour, chord);
    float scan = smoothstep(0.92, 1.0, sin(vLocalPosition.x * 16.0 - uTime * 2.4));

    vec3 col = mix(uColor, vec3(0.86, 0.96, 1.0), fresnel * 0.55 + scan * 0.25);
    float alpha = (fresnel * 0.42 + grid * 0.16 + scan * 0.08 + 0.04) * uOpacity;
    if (alpha < 0.006) {
      discard;
    }

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.52));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface GhostCompareUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uColor: { value: Color };
  uFlexAmount: { value: number };
  uFlexSpan: { value: number };
}

export function createGhostCompareMaterial(): {
  material: ShaderMaterial;
  uniforms: GhostCompareUniforms;
} {
  const uniforms: GhostCompareUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.78 },
    uColor: { value: new Color("#48c8f5") },
    uFlexAmount: { value: 0 },
    uFlexSpan: { value: 1.35 },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: GHOST_COMPARE_VERTEX,
    fragmentShader: GHOST_COMPARE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    wireframe: false,
  });
  material.name = "baseline-ghost-compare";

  return { material, uniforms };
}

/**
 * Interactive Aerodynamic Wake Cross-Section Slicer Plane (perpendicular to X airflow).
 * Visualizes live velocity isolines, upper-surface suction lobe, lower compression pocket,
 * downwash deflection, and counter-rotating swirling wingtip vortices at ±halfSpan.
 */
const WAKE_SLICER_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const WAKE_SLICER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uStationX;
  uniform float uHalfSpan;
  uniform float uWindSpeed;
  uniform float uAoARad;
  uniform float uWakeIntensity;
  uniform vec3  uModelCenter;

  varying vec2 vUv;
  varying vec3 vWorldPosition;

  void main() {
    // Local plane coordinates centered on the floating wing
    float z = vWorldPosition.z - uModelCenter.z;
    float y = vWorldPosition.y - uModelCenter.y;

    // Frame border & precision optical ruler bezel
    vec2 edgeDist = min(vUv, 1.0 - vUv);
    float borderLine = 1.0 - smoothstep(0.002, 0.008, min(edgeDist.x, edgeDist.y));
    float cornerTicks = (1.0 - smoothstep(0.0, 0.015, min(edgeDist.x, edgeDist.y)))
      * step(0.86, max(abs(vUv.x - 0.5) * 2.0, abs(vUv.y - 0.5) * 2.0));

    // Machined optical telemetry reticle grid
    float gridZ = 1.0 - smoothstep(0.0, 0.010, abs(fract(z * 2.5 + 0.5) - 0.5));
    float gridY = 1.0 - smoothstep(0.0, 0.010, abs(fract(y * 2.5 + 0.5) - 0.5));
    float datumGrid = max(gridZ, gridY) * 0.14;

    // Downstream wake factor (0 upstream of leading edge, ramping to 1 across trailing wake)
    float downstream = smoothstep(-0.85, 0.45, uStationX);
    float chordZone = exp(-pow(uStationX * 1.15, 2.0));
    float safeSpan = max(uHalfSpan, 0.65);
    float spanMask = smoothstep(safeSpan * 1.25, safeSpan * 0.55, abs(z));

    // Downwash deflection of wake center behind wing
    float downwashY = -downstream * (0.08 + max(uAoARad, 0.0) * 0.72) * (0.6 + 0.4 * uWakeIntensity);
    float wakeY = y - downwashY;

    // Upper suction emerald lobe + lower compression amber pocket near chord
    float suctionLobe = exp(-pow((wakeY - 0.20) * 3.8, 2.0)) * spanMask * (0.45 + chordZone * 0.55);
    float compressLobe = exp(-pow((wakeY + 0.18) * 4.4, 2.0)) * spanMask * (0.35 + chordZone * 0.65);

    // Turbulent momentum-deficit wake sheet directly behind trailing edge
    float wakeSheet = exp(-pow(wakeY * mix(4.6, 2.8, downstream), 2.0)) * spanMask * downstream;
    float wakeRipples = 0.5 + 0.5 * sin(z * 9.5 + wakeY * 14.0 - uTime * (2.6 + uWindSpeed * 3.4));

    // Counter-rotating wingtip vortex cores at z = ±safeSpan
    vec2 pLeft = vec2(z + safeSpan * 0.94, wakeY - 0.03);
    vec2 pRight = vec2(z - safeSpan * 0.94, wakeY - 0.03);
    float rL = length(pLeft);
    float rR = length(pRight);
    float aL = atan(pLeft.y, pLeft.x);
    float aR = atan(pRight.y, pRight.x);

    float spinRate = uTime * (2.2 + uWindSpeed * 4.2);
    float swirlL = 0.5 + 0.5 * sin(aL * 3.0 - rL * 18.0 + spinRate);
    float swirlR = 0.5 + 0.5 * sin(-aR * 3.0 - rR * 18.0 + spinRate);

    float ringL = exp(-pow((rL - 0.20) * 6.8, 2.0)) * (0.45 + 0.55 * swirlL);
    float ringR = exp(-pow((rR - 0.20) * 6.8, 2.0)) * (0.45 + 0.55 * swirlR);
    float coreL = exp(-rL * rL * 22.0);
    float coreR = exp(-rR * rR * 22.0);
    float vortexStrength = (ringL + ringR) * (0.28 + downstream * 0.92) * (0.65 + uWakeIntensity * 0.55);
    float vortexCore = (coreL + coreR) * (0.22 + downstream * 0.78);

    // Velocity isoline contours across the wake field
    float fieldScalar = suctionLobe * 0.9 + compressLobe * 0.7 + wakeSheet * 0.8 + vortexStrength * 1.1;
    float isolines = smoothstep(0.86, 0.98, abs(sin(fieldScalar * 16.0 - uTime * 1.4))) * smoothstep(0.08, 0.35, fieldScalar);

    // Preserve authentic CFD aerospace airflow color palette (laminar cyan, suction emerald, compression amber, vortex crimson)
    vec3 baseGlass = vec3(0.02, 0.06, 0.11);
    vec3 col = baseGlass * 0.42;
    col += vec3(0.08, 0.72, 0.56) * suctionLobe * 0.66;
    col += vec3(0.94, 0.48, 0.10) * compressLobe * 0.64;
    col += vec3(0.16, 0.58, 0.94) * wakeSheet * (0.42 + 0.34 * wakeRipples);
    col += mix(vec3(0.20, 0.80, 0.98), vec3(0.96, 0.22, 0.26), clamp(uWakeIntensity * 0.88, 0.0, 1.0)) * vortexStrength * 0.92;
    col += vec3(1.0, 0.74, 0.36) * vortexCore * 0.68;
    col += vec3(0.80, 0.94, 1.0) * isolines * 0.30;
    col += vec3(0.46, 0.72, 0.90) * datumGrid * 0.72;
    col += vec3(0.36, 0.80, 0.72) * borderLine * 0.28 + vec3(0.92, 0.74, 0.42) * cornerTicks * 0.84;

    // Smooth radial vignette inside the glass pane so it blends cleanly without blowing out smoke ribbons
    float paneMask = smoothstep(0.0, 0.06, min(edgeDist.x, edgeDist.y));
    float fieldAlpha = clamp(
      0.045 * paneMask + fieldScalar * 0.34 + isolines * 0.14 + datumGrid * 0.24 + borderLine * 0.22 + cornerTicks * 0.52,
      0.0,
      0.72
    );

    gl_FragColor = vec4(col, fieldAlpha * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface WakeSlicerUniforms {
  uTime: { value: number };
  uOpacity: { value: number };
  uStationX: { value: number };
  uHalfSpan: { value: number };
  uWindSpeed: { value: number };
  uAoARad: { value: number };
  uWakeIntensity: { value: number };
  uModelCenter: { value: Vector3 };
}

export function createWakeSlicerMaterial(): {
  material: ShaderMaterial;
  uniforms: WakeSlicerUniforms;
} {
  const uniforms: WakeSlicerUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.92 },
    uStationX: { value: 0.55 },
    uHalfSpan: { value: 1.35 },
    uWindSpeed: { value: 0.5 },
    uAoARad: { value: 0.06 },
    uWakeIntensity: { value: 0.45 },
    uModelCenter: { value: new Vector3() },
  };

  const material = new ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, { value: unknown }>,
    vertexShader: WAKE_SLICER_VERTEX,
    fragmentShader: WAKE_SLICER_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: NormalBlending,
  });
  material.name = "wake-cross-section-slicer";

  return { material, uniforms };
}

