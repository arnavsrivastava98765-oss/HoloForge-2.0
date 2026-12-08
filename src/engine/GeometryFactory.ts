import { BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import type { PresetId } from "../types";
import {
  buildLoftedGeometry,
  centerAndScale,
  weldGeometry,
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

/** 5. High-resolution welded icosphere for free-form sculpting. */
export function createClaySphere(): BufferGeometry {
  const raw = new IcosahedronGeometry(1, 42);
  const welded = weldGeometry(raw, 1e-4);
  raw.dispose();
  return centerAndScale(welded, SCENE_TARGET_SIZE * 0.82);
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
    case "clay-sphere":
      return createClaySphere();
    default: {
      const exhaustive: never = preset;
      throw new Error(`Unknown preset: ${String(exhaustive)}`);
    }
  }
}
