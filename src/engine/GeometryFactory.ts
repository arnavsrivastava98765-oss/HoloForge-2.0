import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import type { PresetId } from "../types";
import {
  buildLoftedGeometry,
  centerAndScale,
} from "../utils/geometry";
import { clamp01, lerp, smoothstep, TAU } from "../utils/math";

const SCENE_TARGET_SIZE = 2.7;

/** NACA 4-digit thickness distribution with a closed trailing edge. */
function nacaThickness(xc: number, thickness: number): number {
  const x = clamp01(xc);
  return (
    5 *
    thickness *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x)
  );
}

function nacaCamber(xc: number, camber: number, camberPos: number): number {
  const x = clamp01(xc);
  const p = Math.max(0.05, camberPos);

  if (x < p) {
    return (camber / (p * p)) * (2 * p * x - x * x);
  }
  return (
    (camber / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x)
  );
}

interface AirfoilOptions {
  thickness: number;
  camber: number;
  camberPos: number;
  /** Extra upward curl applied to the rear of the section (F1 style). */
  rearKick?: number;
  /** Secondary upper-surface bulge hinting a second element. */
  flapBulge?: number;
}

/**
 * Closed airfoil loop sampled with cosine spacing.
 * Index 0 is the trailing edge; increasing index sweeps the upper surface first.
 */
function airfoilLoop(samples: number, options: AirfoilOptions): Vector3[] {
  const points: Vector3[] = new Array(samples);
  const rearKick = options.rearKick ?? 0;
  const flapBulge = options.flapBulge ?? 0;

  for (let k = 0; k < samples; k += 1) {
    const s = k / samples;
    const angle = s * TAU;
    const xc = 0.5 * (1 + Math.cos(angle));
    const upper = Math.sin(angle) >= 0;

    const yt = nacaThickness(xc, options.thickness);
    let yc = nacaCamber(xc, options.camber, options.camberPos);

    if (rearKick !== 0) {
      yc += rearKick * Math.pow(smoothstep(0.45, 1, xc), 1.6);
    }

    let y = upper ? yc + yt : yc - yt;

    if (upper && flapBulge !== 0) {
      const d = (xc - 0.34) / 0.1;
      y += flapBulge * Math.exp(-d * d);
    }

    points[k] = new Vector3(xc - 0.25, y, 0);
  }

  return points;
}

/** Superellipse loop; p < 1 rounds toward a rectangle, p > 1 toward a lens. */
function superellipseLoop(
  samples: number,
  halfWidth: number,
  halfHeight: number,
  power: number,
  centerY = 0,
): Vector3[] {
  const points: Vector3[] = new Array(samples);

  for (let k = 0; k < samples; k += 1) {
    const angle = (k / samples) * TAU;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const x = Math.sign(cos) * Math.pow(Math.abs(cos), power) * halfWidth;
    const y =
      Math.sign(sin) * Math.pow(Math.abs(sin), power) * halfHeight + centerY;

    points[k] = new Vector3(x, y, 0);
  }

  return points;
}

function blendLoops(a: Vector3[], b: Vector3[], t: number): Vector3[] {
  const blend = clamp01(t);
  return a.map((point, i) => point.clone().lerp(b[i], blend));
}

function placeSection(
  loop: Vector3[],
  chord: number,
  spanPosition: number,
  offsetX: number,
  offsetY: number,
  twistRad: number,
): Vector3[] {
  const cos = Math.cos(twistRad);
  const sin = Math.sin(twistRad);

  return loop.map((point) => {
    const x = point.x * chord;
    const y = point.y * chord;
    return new Vector3(
      x * cos - y * sin + offsetX,
      x * sin + y * cos + offsetY,
      spanPosition,
    );
  });
}

/** 1. Swept drone airfoil wing with taper, dihedral and washout twist. */
export function createDroneWing(): BufferGeometry {
  const loopSamples = 144;
  const spanSections = 112;
  const halfSpan = 1.5;

  const profile = airfoilLoop(loopSamples, {
    thickness: 0.14,
    camber: 0.035,
    camberPos: 0.4,
  });

  const sections: Vector3[][] = [];

  for (let i = 0; i < spanSections; i += 1) {
    const t = i / (spanSections - 1);
    const signed = t * 2 - 1;
    const absolute = Math.abs(signed);

    const chord = lerp(1, 0.42, Math.pow(absolute, 1.15));
    const sweep = 0.34 * absolute;
    const dihedral = 0.16 * Math.pow(absolute, 1.6);
    const twist = -0.075 * Math.pow(absolute, 1.4);
    const tipRound = 1 - 0.35 * Math.pow(smoothstep(0.86, 1, absolute), 0.8);

    const scaled = profile.map(
      (point) => new Vector3(point.x, point.y * tipRound, 0),
    );

    sections.push(
      placeSection(scaled, chord, signed * halfSpan, sweep, dihedral, twist),
    );
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** 2. Multi-element F1 front wing with vertical endplates at both tips. */
export function createF1FrontWing(): BufferGeometry {
  const loopSamples = 144;
  const spanSections = 120;
  const halfSpan = 1.6;

  const mainPlane = airfoilLoop(loopSamples, {
    thickness: 0.1,
    camber: 0.085,
    camberPos: 0.42,
    rearKick: 0.17,
    flapBulge: 0.028,
  });

  const endplate = superellipseLoop(loopSamples, 0.5, 0.52, 0.42, 0.22);

  const sections: Vector3[][] = [];

  for (let i = 0; i < spanSections; i += 1) {
    const t = i / (spanSections - 1);
    const signed = t * 2 - 1;
    const absolute = Math.abs(signed);

    const plateBlend = smoothstep(0.9, 1, absolute);
    const loop = blendLoops(mainPlane, endplate, plateBlend);

    const chord = lerp(1, 0.86, Math.pow(absolute, 1.5));
    const centerLift = 0.1 * Math.pow(smoothstep(0.45, 0, absolute), 1.2);
    const outboardRise = 0.12 * Math.pow(absolute, 2.2);
    const twist = lerp(0.06, -0.02, absolute);

    sections.push(
      placeSection(
        loop,
        chord,
        signed * halfSpan,
        0.04 * absolute,
        centerLift + outboardRise,
        twist * (1 - plateBlend),
      ),
    );
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** 3. Blended wing-body stealth UAV hull with a chevron planform. */
export function createStealthUavHull(): BufferGeometry {
  const loopSamples = 128;
  const sectionCount = 120;
  const length = 2.6;

  const sections: Vector3[][] = [];

  for (let i = 0; i < sectionCount; i += 1) {
    const t = i / (sectionCount - 1);

    // Planform half-width: sharp nose, maximum span at 62% body length.
    const planform =
      Math.pow(smoothstep(0, 0.62, t), 0.72) *
      (1 - 0.82 * Math.pow(smoothstep(0.62, 1, t), 1.35));

    const halfWidth = Math.max(0.012, planform * 1.45);

    const bodyRise =
      0.3 *
      Math.exp(-Math.pow((t - 0.42) / 0.3, 2)) *
      (1 - 0.35 * smoothstep(0.75, 1, t));
    const halfHeight = Math.max(0.01, bodyRise * 0.62 + 0.02);

    // Flatter underside, domed spine.
    const loop = superellipseLoop(loopSamples, halfWidth, halfHeight, 0.78);
    const shaped = loop.map((point) => {
      const flatten = point.y < 0 ? 0.52 : 1;
      return new Vector3(point.x, point.y * flatten, 0);
    });

    const x = t * length - length * 0.5;
    sections.push(
      shaped.map((point) => new Vector3(x, point.y + bodyRise * 0.1, point.x)),
    );
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** 4. Contoured wrist splint shell: C-section sweep with real wall thickness. */
export function createWristSplint(): BufferGeometry {
  const arcSamples = 70;
  const sectionCount = 110;
  const length = 2.4;
  const openingDeg = 128;

  const sections: Vector3[][] = [];

  for (let i = 0; i < sectionCount; i += 1) {
    const t = i / (sectionCount - 1);

    // Forearm taper into the narrower wrist, with a soft hand flare.
    const radius =
      lerp(0.62, 0.42, smoothstep(0, 0.72, t)) +
      0.09 * smoothstep(0.82, 1, t);
    const wall = lerp(0.075, 0.055, t);

    const innerRadius = Math.max(0.05, radius - wall);
    const start = (-openingDeg / 2) * (Math.PI / 180) - Math.PI / 2;
    const end = (openingDeg / 2) * (Math.PI / 180) - Math.PI / 2;

    const loop: Vector3[] = [];

    for (let k = 0; k < arcSamples; k += 1) {
      const angle = lerp(start, end, k / (arcSamples - 1));
      loop.push(
        new Vector3(Math.cos(angle) * radius, -Math.sin(angle) * radius, 0),
      );
    }

    for (let k = 0; k < arcSamples; k += 1) {
      const angle = lerp(end, start, k / (arcSamples - 1));
      loop.push(
        new Vector3(
          Math.cos(angle) * innerRadius,
          -Math.sin(angle) * innerRadius,
          0,
        ),
      );
    }

    // Anatomical bend of the forearm axis.
    const axisDrop = -0.22 * Math.pow(t, 2.1) + 0.05 * Math.sin(t * Math.PI);
    const x = t * length - length * 0.5;

    sections.push(
      loop.map(
        (point) => new Vector3(x, point.y + axisDrop, point.x * 0.92),
      ),
    );
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** Lightweight indexed geometry merger for multi-element CAD assemblies. */
function mergeIndexedGeometries(parts: BufferGeometry[]): BufferGeometry {
  let vertCount = 0;
  let idxCount = 0;

  for (const part of parts) {
    if (!part.getAttribute("normal")) {
      part.computeVertexNormals();
    }
    vertCount += part.getAttribute("position").count;
    const idx = part.getIndex();
    idxCount += idx ? idx.count : part.getAttribute("position").count;
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices =
    vertCount >= 65535 ? new Uint32Array(idxCount) : new Uint16Array(idxCount);

  let vOffset = 0;
  let iOffset = 0;
  for (const part of parts) {
    const pos = part.getAttribute("position") as BufferAttribute;
    const norm = part.getAttribute("normal") as BufferAttribute;
    const idx = part.getIndex();
    for (let i = 0; i < pos.count; i += 1) {
      const dst = (vOffset + i) * 3;
      positions[dst] = pos.getX(i);
      positions[dst + 1] = pos.getY(i);
      positions[dst + 2] = pos.getZ(i);
      normals[dst] = norm.getX(i);
      normals[dst + 1] = norm.getY(i);
      normals[dst + 2] = norm.getZ(i);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i += 1) {
        indices[iOffset + i] = idx.getX(i) + vOffset;
      }
      iOffset += idx.count;
    } else {
      for (let i = 0; i < pos.count; i += 1) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }
    vOffset += pos.count;
    part.dispose();
  }

  const merged = new BufferGeometry();
  merged.setAttribute("position", new BufferAttribute(positions, 3));
  merged.setAttribute("normal", new BufferAttribute(normals, 3));
  merged.setIndex(new BufferAttribute(indices, 1));
  return merged;
}

/** 5. GT3 RS / Le Mans Hypercar Swan-Neck Rear Wing with inverted top pylons. */
export function createSwanNeckWing(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const halfSpan = 1.48;

  // Main inverted high-downforce foil with sculpted endplates
  const baseFoil = airfoilLoop(92, {
    thickness: 0.14,
    camber: -0.078,
    camberPos: 0.42,
    rearKick: 0.16,
  });
  const endplateLoop = superellipseLoop(92, 0.56, 0.34, 0.58, 0.03);
  const mainSections: Vector3[][] = [];
  const secCount = 86;
  for (let i = 0; i < secCount; i += 1) {
    const s = (i / (secCount - 1)) * 2 - 1;
    const absS = Math.abs(s);
    const tipBlend = smoothstep(0.88, 0.96, absS);
    const loop = blendLoops(baseFoil, endplateLoop, tipBlend);
    const chord = lerp(1.06, 0.92, Math.pow(absS, 1.8));
    const sweep = 0.09 * Math.pow(absS, 1.6);
    const archY = 0.06 * (1 - absS * absS);
    const aoaPitch = lerp(-0.14, -0.1, absS);
    mainSections.push(
      placeSection(loop, chord, s * halfSpan, sweep, archY, aoaPitch * (1 - tipBlend)),
    );
  }
  parts.push(buildLoftedGeometry(mainSections, { capStart: true, capEnd: true }));

  // Twin inverted swan-neck gooseneck pylons mounted cleanly to the top surface
  for (const side of [-1, 1]) {
    const zBase = side * 0.42;
    const pylonSections: Vector3[][] = [];
    const pylonSteps = 22;
    for (let j = 0; j < pylonSteps; j += 1) {
      const t = j / (pylonSteps - 1);
      // Starts attached to upper foil, arches upward and forward like a GT3 gooseneck
      const archX = lerp(-0.08, -0.62, Math.pow(t, 0.85)) - Math.sin(t * Math.PI) * 0.14;
      const archY = lerp(0.02, 0.44, Math.pow(t, 0.72)) - 0.58 * Math.pow(smoothstep(0.45, 1, t), 1.6);
      const chordHalf = lerp(0.24, 0.12, t);
      const thickHalf = lerp(0.024, 0.032, Math.sin(t * Math.PI));
      const loop = superellipseLoop(32, chordHalf, thickHalf, 0.78);
      pylonSections.push(
        loop.map((p) => new Vector3(p.x + archX, archY, zBase + p.y)),
      );
    }
    parts.push(buildLoftedGeometry(pylonSections, { capStart: true, capEnd: true }));
  }

  // Secondary upper DRS Gurney flap ribbon
  const flapLoop = airfoilLoop(48, {
    thickness: 0.075,
    camber: -0.04,
    camberPos: 0.35,
    rearKick: 0.08,
  });
  const flapSections: Vector3[][] = [];
  for (let i = 0; i < 42; i += 1) {
    const s = (i / 41) * 2 - 1;
    const absS = Math.abs(s);
    flapSections.push(
      placeSection(
        flapLoop,
        lerp(0.32, 0.28, absS),
        s * (halfSpan * 0.86),
        0.38 + 0.06 * absS * absS,
        0.24 + 0.04 * (1 - absS * absS),
        -0.36,
      ),
    );
  }
  parts.push(buildLoftedGeometry(flapSections, { capStart: true, capEnd: true }));

  return centerAndScale(mergeIndexedGeometries(parts), SCENE_TARGET_SIZE);
}

/** 6. Concorde-inspired Supersonic Ogival Delta Wing with area-ruled spine. */
export function createOgivalDeltaWing(): BufferGeometry {
  const loopSamples = 112;
  const sectionCount = 96;
  const length = 2.9;
  const sections: Vector3[][] = [];

  for (let i = 0; i < sectionCount; i += 1) {
    const t = i / (sectionCount - 1);
    const x = t * length - length * 0.5;

    // Classic Concorde S-curve ogival leading-edge half-span growth
    const ogive =
      t < 0.88
        ? Math.pow(t / 0.88, 1.55) * (0.42 + 0.58 * smoothstep(0.08, 0.78, t))
        : lerp(1.0, 0.14, smoothstep(0.88, 1.0, t));
    const halfSpan = Math.max(0.025, ogive * 1.18);

    // Area-ruled fuselage spine blending smoothly into razor-thin delta wings
    const spineHeight =
      0.24 * Math.exp(-Math.pow((t - 0.34) / 0.24, 2)) +
      0.11 * Math.exp(-Math.pow((t - 0.68) / 0.22, 2));
    const noseDroop = -0.14 * Math.pow(smoothstep(0.35, 0, t), 1.7);
    const loop: Vector3[] = [];

    for (let k = 0; k < loopSamples; k += 1) {
      const ang = (k / loopSamples) * TAU;
      const cos = Math.cos(ang);
      const upper = Math.sin(ang) >= 0;
      const absZ = Math.abs(cos);

      const z = cos * halfSpan;
      const wingThick =
        (0.068 * Math.pow(1 - absZ, 0.85) + 0.014) *
        (1 - 0.45 * Math.pow(t, 2));
      const spineBlend = Math.exp(-Math.pow(absZ / Math.max(0.14, 0.26 / (halfSpan + 0.35)), 2.2));
      const tipDroop = -0.095 * Math.pow(absZ, 2.3) * smoothstep(0.25, 0.85, t);
      const yUpper =
        spineHeight * spineBlend + wingThick * 0.95 + tipDroop + noseDroop;
      const yLower =
        -wingThick * 0.58 - spineHeight * 0.24 * spineBlend + tipDroop + noseDroop;

      loop.push(new Vector3(x, upper ? yUpper : yLower, z));
    }

    sections.push(loop);
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** 7. Hypercar Aero Speedform Coupe — classic Porsche / Pininfarina tunnel clay buck. */
export function createSpeedformCoupe(): BufferGeometry {
  const loopSamples = 96;
  const sectionCount = 96;
  const length = 2.95;
  const sections: Vector3[][] = [];

  for (let i = 0; i < sectionCount; i += 1) {
    const t = i / (sectionCount - 1);
    const x = t * length - length * 0.5;

    // Wide planted stance with classic Coke-bottle waist pinch & teardrop fastback tail
    const noseTap = Math.pow(smoothstep(0, 0.16, t), 0.52);
    const tailTap = 1 - 0.62 * Math.pow(smoothstep(0.76, 1.0, t), 1.35);
    const wheelFlares =
      0.08 * Math.exp(-Math.pow((t - 0.22) / 0.11, 2)) +
      0.11 * Math.exp(-Math.pow((t - 0.72) / 0.12, 2));
    const waistPinch = -0.045 * Math.exp(-Math.pow((t - 0.46) / 0.13, 2));
    const halfWidth = Math.max(0.05, (0.58 * noseTap * tailTap) + wheelFlares + waistPinch);

    // Teardrop canopy dome rising cleanly from hood to fastback
    const beltHeight =
      (0.24 * Math.pow(smoothstep(0, 0.18, t), 0.65) +
        0.06 * Math.exp(-Math.pow((t - 0.7) / 0.18, 2))) *
      (1 - 0.28 * Math.pow(smoothstep(0.82, 1, t), 1.2));
    const canopyDome = 0.27 * Math.exp(-Math.pow((t - 0.43) / 0.23, 2)) * (1 - smoothstep(0.78, 0.96, t));
    const diffuserLift = 0.14 * Math.pow(smoothstep(0.74, 1, t), 1.6);

    const loop: Vector3[] = [];
    for (let k = 0; k < loopSamples; k += 1) {
      const ang = (k / loopSamples) * TAU;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const absZ = Math.abs(cos);

      const z = Math.sign(cos) * Math.pow(absZ, 0.86) * halfWidth;
      let y: number;
      if (sin >= 0) {
        const crown = Math.pow(sin, 0.76);
        const greenhouseMask = Math.exp(-Math.pow(absZ / 0.68, 2.6));
        const fenderHump = 0.065 * Math.exp(-Math.pow((absZ - 0.68) / 0.22, 2)) *
          (Math.exp(-Math.pow((t - 0.22) / 0.12, 2)) + Math.exp(-Math.pow((t - 0.72) / 0.13, 2)));
        y = beltHeight * crown + canopyDome * Math.pow(sin, 0.9) * greenhouseMask + fenderHump;
      } else {
        // Flat ground-effect floor curving up cleanly at the rear diffuser
        y = -0.14 * Math.pow(-sin, 0.35) + diffuserLift * Math.pow(-sin, 0.5);
      }

      loop.push(new Vector3(x, y, z));
    }

    sections.push(loop);
  }

  return centerAndScale(
    buildLoftedGeometry(sections, { capStart: true, capEnd: true }),
    SCENE_TARGET_SIZE,
  );
}

/** 8. VTOL Annular Ducted Fan Shroud with NACA bell-mouth lip & central hub vanes. */
export function createDuctedFanShroud(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const profile = airfoilLoop(52, {
    thickness: 0.18,
    camber: -0.045,
    camberPos: 0.32,
  });

  // Revolve NACA shroud loop around X airflow axis (creates hollow annular ring!)
  const ringSegments = 64;
  const ringR = 0.86;
  const shroudVerts: number[] = [];
  const shroudIdx: number[] = [];
  const profLen = profile.length;

  for (let i = 0; i <= ringSegments; i += 1) {
    const theta = (i / ringSegments) * TAU;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    for (let k = 0; k < profLen; k += 1) {
      const p = profile[k];
      const radial = ringR - p.y * 0.85;
      const x = p.x * 1.15;
      shroudVerts.push(x, radial * ct, radial * st);
    }
  }
  for (let i = 0; i < ringSegments; i += 1) {
    for (let k = 0; k < profLen; k += 1) {
      const kn = (k + 1) % profLen;
      const a = i * profLen + k;
      const b = (i + 1) * profLen + k;
      const c = (i + 1) * profLen + kn;
      const d = i * profLen + kn;
      shroudIdx.push(a, b, c, a, c, d);
    }
  }
  const shroudGeo = new BufferGeometry();
  shroudGeo.setAttribute("position", new BufferAttribute(new Float32Array(shroudVerts), 3));
  shroudGeo.setIndex(shroudIdx);
  shroudGeo.computeVertexNormals();
  parts.push(shroudGeo);

  // Central aerodynamic spinner nose cone hub
  const hubSections: Vector3[][] = [];
  for (let i = 0; i < 24; i += 1) {
    const t = i / 23;
    const r = Math.max(0.015, 0.2 * Math.sin(Math.pow(t, 0.72) * Math.PI));
    const loop = superellipseLoop(28, r, r, 1.0);
    const x = t * 0.96 - 0.34;
    hubSections.push(loop.map((p) => new Vector3(x, p.y, p.x)));
  }
  parts.push(buildLoftedGeometry(hubSections, { capStart: true, capEnd: true }));

  // 5 radial airfoil stator vanes bridging hub to shroud
  const vaneCount = 5;
  for (let v = 0; v < vaneCount; v += 1) {
    const angle = (v / vaneCount) * TAU;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const vaneLoop = superellipseLoop(20, 0.16, 0.022, 0.8);
    const vaneSections: Vector3[][] = [];
    for (let s = 0; s < 6; s += 1) {
      const r = lerp(0.14, ringR - 0.02, s / 5);
      const twist = lerp(0.32, 0.12, s / 5);
      const ct = Math.cos(twist);
      const st = Math.sin(twist);
      vaneSections.push(
        vaneLoop.map((p) => {
          const lx = p.x * ct - p.y * st + 0.14;
          const lt = p.x * st + p.y * ct;
          return new Vector3(lx, r * ca - lt * sa, r * sa + lt * ca);
        }),
      );
    }
    parts.push(buildLoftedGeometry(vaneSections, { capStart: true, capEnd: true }));
  }

  return centerAndScale(mergeIndexedGeometries(parts), SCENE_TARGET_SIZE * 0.86);
}

export function createPresetGeometry(preset: PresetId): BufferGeometry {
  switch (preset) {
    case "drone-wing":
      return createDroneWing();
    case "f1-front-wing":
      return createF1FrontWing();
    case "stealth-uav":
      return createStealthUavHull();
    case "wrist-splint":
      return createWristSplint();
    case "swan-neck-wing":
      return createSwanNeckWing();
    case "ogival-delta":
      return createOgivalDeltaWing();
    case "speedform-coupe":
      return createSpeedformCoupe();
    case "ducted-fan":
      return createDuctedFanShroud();
    default: {
      const exhaustive: never = preset;
      throw new Error(`Unknown preset: ${String(exhaustive)}`);
    }
  }
}
