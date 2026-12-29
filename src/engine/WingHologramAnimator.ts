import type { PresetId, VisualMode } from "../types";
import { clamp, clamp01, damp, smoothstep } from "../utils/math";

export interface WingHologramInput {
  deltaSeconds: number;
  timeSeconds: number;
  preset: PresetId;
  windEnabled: boolean;
  speedKmh: number;
  angleOfAttackDeg: number;
  liftToDragRatio: number;
  sculpting: boolean;
  visualMode: VisualMode;
  reducedMotion: boolean;
  minY: number;
  maxY: number;
  halfSpan: number;
}

export interface LaserBuildEval {
  active: number;
  ribBuildY: number;
  skinBuildY: number;
  beamBoost: number;
}

export interface WingHologramState {
  flexAmount: number;
  flexSpan: number;
  flapAngleRad: number;
  buildProgress: number;
  buildActive: number;
  ribBuildY: number;
  skinBuildY: number;
  beamIntensity: number;
  stageOpacity: number;
  skeletonOpacity: number;
  gimbalOuterAngle: number;
  gimbalInnerAngle: number;
}

const FLEX_EXPONENT = 2.15;

/**
 * Exact spanwise aeroelastic upward bending curve shared with the GPU vertex shaders.
 * Root (z = 0) stays strictly anchored at 0; wingtips (|z| = halfSpan) reach flexAmount.
 */
export function computeAeroelasticFlexOffset(
  z: number,
  halfSpan: number,
  flexAmount: number,
): number {
  const safeSpan = Math.max(halfSpan, 0.2);
  const ratio = clamp01(Math.abs(z) / safeSpan);
  return flexAmount * Math.pow(ratio, FLEX_EXPONENT);
}

/**
 * Computes structural wingtip flex target for the active preset and flow regime.
 * Relaxes cleanly to 0 during sculpting so raycast editing stays 1:1 with the mesh.
 */
export function computeTargetFlexAmount(params: {
  preset: PresetId;
  windEnabled: boolean;
  speedKmh: number;
  angleOfAttackDeg: number;
  liftToDragRatio: number;
  sculpting: boolean;
  timeSeconds: number;
  reducedMotion: boolean;
}): number {
  const {
    preset,
    windEnabled,
    speedKmh,
    angleOfAttackDeg,
    liftToDragRatio,
    sculpting,
    timeSeconds,
    reducedMotion,
  } = params;

  if (sculpting) {
    return 0;
  }

  // Non-wing presets stay rigid so curved/annular sculpting never distorts.
  const stiffnessFactor =
    preset === "drone-wing"
      ? 1.0
      : preset === "swan-neck-wing"
        ? 0.72
        : preset === "f1-front-wing"
          ? 0.68
          : preset === "stealth-uav"
            ? 0.52
            : preset === "ogival-delta"
              ? 0.42
              : 0;

  if (stiffnessFactor <= 0) {
    return 0;
  }

  // Subtle holographic zero-G breathing poise even when Wind Tunnel is in Standby.
  const idleBreath = reducedMotion
    ? 0.012
    : 0.022 + Math.sin(timeSeconds * 1.45) * 0.011;

  if (!windEnabled) {
    return idleBreath * stiffnessFactor;
  }

  const speedNorm = clamp((speedKmh - 20) / 280, 0, 1);
  const dynamicPressure = Math.pow(speedNorm, 1.55);
  const liftDrive = clamp(0.45 + liftToDragRatio * 0.11, 0.35, 1.55);
  const aoaFactor = clamp(1 + (angleOfAttackDeg / 18) * 0.55, 0.35, 1.65);

  // Aeroelastic tip deflection scales cleanly with dynamic pressure, L/D, and AoA.
  const staticLiftFlex =
    (0.042 + dynamicPressure * 0.22 * liftDrive * aoaFactor) * stiffnessFactor;

  const elasticShimmer = reducedMotion
    ? 0
    : (Math.sin(timeSeconds * 8.4) * 0.6 + Math.sin(timeSeconds * 13.7) * 0.4) *
      (0.004 + dynamicPressure * 0.014) *
      stiffnessFactor;

  return clamp(staticLiftFlex + elasticShimmer, -0.04, 0.28);
}

/**
 * Computes articulated control-surface deflection (ailerons, F1 DRS flaps, UAV elevons).
 * Bounded smoothly within +-15 deg and neutralized during active sculpt strokes.
 */
export function computeTargetFlapAngleRad(params: {
  preset: PresetId;
  windEnabled: boolean;
  speedKmh: number;
  angleOfAttackDeg: number;
  sculpting: boolean;
  timeSeconds: number;
  reducedMotion: boolean;
}): number {
  const {
    preset,
    windEnabled,
    speedKmh,
    angleOfAttackDeg,
    sculpting,
    timeSeconds,
    reducedMotion,
  } = params;

  if (sculpting) {
    return 0;
  }

  const maxRad = (15 * Math.PI) / 180; // ~0.2618 rad

  if (preset === "f1-front-wing") {
    // F1 upper cascade flaps pitch steeper for downforce, flattening slightly at top speed (DRS effect).
    const speedNorm = clamp((speedKmh - 20) / 280, 0, 1);
    const aoaRad = (angleOfAttackDeg / 18) * 0.16;
    const drsTrim = windEnabled ? -speedNorm * 0.11 : 0;
    const idleSweep = reducedMotion
      ? 0
      : Math.sin(timeSeconds * 1.15) * (windEnabled ? 0.045 : 0.075);
    return clamp(aoaRad + drsTrim + idleSweep, -maxRad, maxRad);
  }

  if (preset === "drone-wing" || preset === "stealth-uav") {
    // Trailing-edge ailerons / elevons react smoothly to AoA + calibrated autopilot flight trim.
    const aoaRad = (-angleOfAttackDeg / 18) * 0.18;
    const trimFreq = windEnabled ? 1.85 : 1.05;
    const trimAmp = reducedMotion ? 0 : windEnabled ? 0.065 : 0.095;
    const trimSweep = Math.sin(timeSeconds * trimFreq) * trimAmp;
    return clamp(aoaRad + trimSweep, -maxRad, maxRad);
  }

  return 0;
}

/**
 * Evaluates the two-stage bottom-up Laser Assembly Build sweep.
 * Stage 1 (0.00 -> 0.58): Internal ribs & spars materialize first.
 * Stage 2 (0.18 -> 0.98): Climbing tungsten-cyan laser ring weaves the titanium skin over the ribs.
 */
export function evaluateLaserBuild(
  progress: number,
  minY: number,
  maxY: number,
): LaserBuildEval {
  const p = clamp01(progress);
  const spanY = Math.max(0.25, maxY - minY);
  const padLow = Math.max(0.04, spanY * 0.08);
  const padHigh = Math.max(0.09, spanY * 0.14);
  const yStart = minY - padLow;
  const yEnd = maxY + padHigh;

  const ribT = smoothstep(0.0, 0.46, p);
  const skinT = smoothstep(0.14, 0.96, p);

  const ribBuildY = yStart + (yEnd - yStart) * ribT;
  const skinBuildY = yStart + (yEnd - yStart) * skinT;

  const active = p >= 0.999 ? 0 : 1 - smoothstep(0.92, 1.0, p);
  const beamBoost = active * Math.sin(p * Math.PI) * 0.85;

  return {
    active,
    ribBuildY,
    skinBuildY,
    beamBoost,
  };
}

/**
 * Stateful real-time controller driving synchronized GPU wingtip flex,
 * articulated flaps, bottom-up laser assembly builds, and holo-projector stage motion.
 */
export class WingHologramAnimator {
  private buildProgress = 1;
  private buildDuration = 1.05;
  private flexAmount = 0;
  private flapAngleRad = 0;
  private beamIntensity = 0.82;
  private stageOpacity = 1;
  private skeletonOpacity = 1;
  private gimbalOuterAngle = 0;
  private gimbalInnerAngle = 0;

  private readonly state: WingHologramState = {
    flexAmount: 0,
    flexSpan: 1.35,
    flapAngleRad: 0,
    buildProgress: 1,
    buildActive: 0,
    ribBuildY: 4,
    skinBuildY: 4,
    beamIntensity: 0.82,
    stageOpacity: 1,
    skeletonOpacity: 1,
    gimbalOuterAngle: 0,
    gimbalInnerAngle: 0,
  };

  /** Launches a dramatic bottom-up laser materialization sequence. */
  public triggerBuild(durationSeconds = 1.45, reducedMotion = false): void {
    this.buildDuration = Math.max(0.35, durationSeconds);
    this.buildProgress = reducedMotion ? 1 : 0;
  }

  /** Immediately marks the hologram fully materialized (e.g., instant reset). */
  public completeBuild(): void {
    this.buildProgress = 1;
  }

  public update(input: WingHologramInput): WingHologramState {
    const dt = clamp(input.deltaSeconds, 0, 0.05);

    if (this.buildProgress < 1) {
      if (input.reducedMotion) {
        this.buildProgress = 1;
      } else {
        this.buildProgress = Math.min(
          1,
          this.buildProgress + dt / this.buildDuration,
        );
      }
    }

    const build = evaluateLaserBuild(
      this.buildProgress,
      input.minY,
      input.maxY,
    );

    const targetFlex = computeTargetFlexAmount({
      preset: input.preset,
      windEnabled: input.windEnabled,
      speedKmh: input.speedKmh,
      angleOfAttackDeg: input.angleOfAttackDeg,
      liftToDragRatio: input.liftToDragRatio,
      sculpting: input.sculpting,
      timeSeconds: input.timeSeconds,
      reducedMotion: input.reducedMotion,
    });

    const targetFlap = computeTargetFlapAngleRad({
      preset: input.preset,
      windEnabled: input.windEnabled,
      speedKmh: input.speedKmh,
      angleOfAttackDeg: input.angleOfAttackDeg,
      sculpting: input.sculpting,
      timeSeconds: input.timeSeconds,
      reducedMotion: input.reducedMotion,
    });

    // Smoothly damp flex (faster relaxation when grabbing the wing to sculpt).
    const flexSmoothing = input.sculpting ? 0.00025 : 0.006;
    this.flexAmount = damp(this.flexAmount, targetFlex, flexSmoothing, dt);

    const flapSmoothing = input.sculpting ? 0.0004 : 0.008;
    this.flapAngleRad = damp(this.flapAngleRad, targetFlap, flapSmoothing, dt);

    const isHeatmap = input.visualMode === "heatmap";
    const speedNorm = clamp((input.speedKmh - 20) / 280, 0, 1);

    const targetBeam = isHeatmap
      ? 0.28
      : clamp(
          0.84 +
            (input.windEnabled ? 0.16 + speedNorm * 0.16 : 0) +
            build.beamBoost,
          0.25,
          1.65,
        );
    this.beamIntensity = damp(this.beamIntensity, targetBeam, 0.012, dt);

    const targetStageOpacity = input.sculpting ? 0.36 : isHeatmap ? 0.56 : 1.0;
    this.stageOpacity = damp(this.stageOpacity, targetStageOpacity, 0.015, dt);

    const targetSkeletonOpacity = isHeatmap ? 0.12 : 1.0;
    this.skeletonOpacity = damp(
      this.skeletonOpacity,
      targetSkeletonOpacity,
      0.01,
      dt,
    );

    if (!input.reducedMotion) {
      const spinBoost = 1 + build.active * 2.2 + (input.windEnabled ? 0.45 : 0);
      this.gimbalOuterAngle += dt * 0.24 * spinBoost;
      this.gimbalInnerAngle -= dt * 0.42 * spinBoost;
    }

    this.state.flexAmount = this.flexAmount;
    this.state.flexSpan = Math.max(input.halfSpan, 0.25);
    this.state.flapAngleRad = this.flapAngleRad;
    this.state.buildProgress = this.buildProgress;
    this.state.buildActive = build.active;
    this.state.ribBuildY = build.ribBuildY;
    this.state.skinBuildY = build.skinBuildY;
    this.state.beamIntensity = this.beamIntensity;
    this.state.stageOpacity = this.stageOpacity;
    this.state.skeletonOpacity = this.skeletonOpacity;
    this.state.gimbalOuterAngle = this.gimbalOuterAngle;
    this.state.gimbalInnerAngle = this.gimbalInnerAngle;

    return this.state;
  }

  public get current(): Readonly<WingHologramState> {
    return this.state;
  }
}
