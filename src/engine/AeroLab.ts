import { BufferGeometry, Vector3 } from "three";
import type {
  AeroChallengeEvaluation,
  AeroChallengeTarget,
  AeroMetricsSnapshot,
  BaselineMetrics,
  ChallengeGrade,
  PolarSample,
  PolarSweepResult,
  PresetId,
} from "../types";
import { clamp } from "../utils/math";
import { AeroMetrics } from "./AeroMetrics";

const POLAR_ANGLES_DEG = [-5, -3, -1, 1, 3, 5, 7, 9, 11, 13, 15] as const;

export const AERO_CHALLENGES: Record<PresetId, AeroChallengeTarget> = {
  "drone-wing": {
    presetId: "drone-wing",
    title: "Long-Endurance Glide Spec",
    brief: "Streamline the leading camber and wingtips to cut drag while maintaining Rock Solid stability.",
    targetCd: 0.42,
    targetLd: 4.35,
    minStability: 90,
  },
  "f1-front-wing": {
    presetId: "f1-front-wing",
    title: "Monza Low-Drag Aero Spec",
    brief: "Sharpen endplate creases and flatten upper fairings for clean high-speed efficiency.",
    targetCd: 0.46,
    targetLd: 3.10,
    minStability: 88,
  },
  "stealth-uav": {
    presetId: "stealth-uav",
    title: "Stealth Recon Cruise Spec",
    brief: "Refine chine edges and flying-wing washout to minimize radar-bluff drag.",
    targetCd: 0.44,
    targetLd: 3.40,
    minStability: 88,
  },
  "wrist-splint": {
    presetId: "wrist-splint",
    title: "Ergonomic Aero Shell Spec",
    brief: "Smooth structural ridges and sculpt tapered contours for minimal flow separation.",
    targetCd: 0.50,
    targetLd: 1.65,
    minStability: 85,
  },
  "swan-neck-wing": {
    presetId: "swan-neck-wing",
    title: "GT3 High-Efficiency Downforce",
    brief: "Streamline the swan-neck pylons and rear kick camber for maximum L/D efficiency.",
    targetCd: 0.44,
    targetLd: 3.6,
    minStability: 88,
  },
  "ogival-delta": {
    presetId: "ogival-delta",
    title: "Mach-2 Vortex Lift Spec",
    brief: "Refine the S-curve leading edge droop and dorsal spine to stabilize vortex flow.",
    targetCd: 0.36,
    targetLd: 4.5,
    minStability: 90,
  },
  "speedform-coupe": {
    presetId: "speedform-coupe",
    title: "Teardrop Fastback Aero Spec",
    brief: "Pinch the greenhouse tail and smooth fender crowns to cut bluff-body wake drag.",
    targetCd: 0.34,
    targetLd: 3.2,
    minStability: 90,
  },
  "ducted-fan": {
    presetId: "ducted-fan",
    title: "eVTOL Quiet Shroud Spec",
    brief: "Fair the bell-mouth inlet lip and align stator trailing edges for laminar thrust.",
    targetCd: 0.48,
    targetLd: 2.2,
    minStability: 86,
  },
};

/**
 * Runs a deterministic Angle-of-Attack (-5° to +15°) aerodynamic polar sweep
 * on the live 3D geometry using the exact triangle-integrated AeroMetrics solver.
 */
export function runAoAPolarSweep(
  geometry: BufferGeometry,
  realWidthMm: number,
  speedKmh: number,
  displayScale = 1,
): PolarSweepResult {
  const windDir = new Vector3();
  const solver = new AeroMetrics();
  const points: PolarSample[] = [];

  let optimalAoA = 3;
  let peakLd = -Infinity;
  let minCd = Infinity;
  let stallAoA = 15;

  for (const aoaDeg of POLAR_ANGLES_DEG) {
    solver.reset();
    AeroMetrics.windVector(aoaDeg, windDir);
    const snap = solver.compute({
      geometry,
      windDirection: windDir,
      realWidthMm,
      displayScale,
      speedKmh,
      angleOfAttackDeg: aoaDeg,
    });

    const cd = Number(snap.dragCoefficient.toFixed(4));
    const ld = Number(snap.liftToDragRatio.toFixed(3));
    const signedCl = snap.liftCoefficient ?? ld * cd;
    const cl = Number(signedCl.toFixed(4));

    points.push({
      aoaDeg,
      cd,
      cl,
      ld,
      flowRegime: snap.flowRegime,
    });

    if (ld > peakLd) {
      peakLd = ld;
      optimalAoA = aoaDeg;
    }
    if (cd < minCd) {
      minCd = cd;
    }
  }

  // Detect aerodynamic stall onset: first positive AoA after peak where flow separates
  // or efficiency drops noticeably past peak lift-to-drag.
  for (const sample of points) {
    if (sample.aoaDeg <= Math.max(5, optimalAoA)) continue;
    if (
      sample.flowRegime === "Separated" ||
      (peakLd > 0.1 && sample.ld < peakLd * 0.86)
    ) {
      stallAoA = sample.aoaDeg;
      break;
    }
  }

  return {
    points,
    optimalAoA,
    peakLd: Number.isFinite(peakLd) ? peakLd : 0,
    stallAoA,
    minCd: Number.isFinite(minCd) ? minCd : 0,
  };
}

/**
 * Evaluates live geometry against open-ended aerospace engineering targets.
 * Returns normalized progress bars (0..1) and a live engineering grade (C -> B -> A -> S-Spec).
 */
export function evaluateAeroChallenge(
  presetId: PresetId,
  metrics: AeroMetricsSnapshot,
  baseline: BaselineMetrics | null,
): AeroChallengeEvaluation {
  const target = AERO_CHALLENGES[presetId];

  // Anchor drag improvement smoothly so even baseline geometry has an honest starting score
  // and sculpting lower Cd visibly drives the bar toward 100%.
  const refHighCd = Math.max(
    target.targetCd * 1.48,
    baseline ? baseline.dragCoefficient * 1.18 : target.targetCd * 1.48,
  );
  const cdSpan = Math.max(0.05, refHighCd - target.targetCd);
  const cdProgress = clamp(
    (refHighCd - metrics.dragCoefficient) / cdSpan,
    0,
    1,
  );

  // Evaluate lift-to-drag ratio relative to the spec target (never lowering spec below baseline).
  const effectiveTargetLd = target.targetLd;
  const ldProgress = clamp(
    metrics.liftToDragRatio / Math.max(0.12, effectiveTargetLd),
    0,
    1,
  );

  const stabilityMet = metrics.stabilityScore >= target.minStability;
  const stabilityFactor = stabilityMet
    ? 1
    : clamp(metrics.stabilityScore / Math.max(1, target.minStability), 0, 0.95);

  const overallProgress = clamp(
    cdProgress * 0.56 + ldProgress * 0.30 + stabilityFactor * 0.14,
    0,
    1,
  );

  let grade: ChallengeGrade = "C";
  if (overallProgress >= 0.94 && stabilityMet && cdProgress >= 0.92) {
    grade = "S-Spec";
  } else if (overallProgress >= 0.80 && stabilityMet) {
    grade = "A";
  } else if (overallProgress >= 0.58) {
    grade = "B";
  }

  return {
    target,
    cdProgress,
    ldProgress,
    stabilityMet,
    overallProgress,
    grade,
    completed: grade === "S-Spec",
  };
}
