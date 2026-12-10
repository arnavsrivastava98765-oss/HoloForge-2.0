import { Euler, Vector3 } from "three";
import type { AeroDynamicsSnapshot } from "../types";
import { clamp, clamp01, damp } from "../utils/math";

const SHAKE_HISTORY_LENGTH = 60;
const SHAKE_SAMPLE_INTERVAL_SEC = 1 / 30;
const RAD_TO_DEG = 180 / Math.PI;

export interface AeroPhysicsInput {
  deltaSeconds: number;
  timeSeconds: number;
  enabled: boolean;
  sculpting: boolean;
  speedKmh: number;
  angleOfAttackDeg: number;
  windDirection: Vector3;
  dragCoefficient: number;
  liftToDragRatio: number;
  dragForceNewtons: number;
  turbulenceIndex: number;
  stabilityScore: number;
  reducedMotion?: boolean;
}

/**
 * Pure, zero-GC 6-DOF spring-tethered aerodynamic rigid-body solver.
 *
 * Models a wind-tunnel sting mount:
 * - Downstream drag pushback proportional to live drag force & Cd
 * - Lift heave and angle-of-attack aerodynamic pitching torque
 * - Multi-harmonic Kármán vortex buffeting and structural flutter
 * - Auto-Steady sculpting lock that smoothly stabilizes the specimen during strokes
 */
export class AeroPhysics {
  public readonly position = new Vector3();
  public readonly rotation = new Euler(0, 0, 0, "YXZ");

  private readonly meanPosition = new Vector3();
  private readonly meanRotation = new Vector3();
  private readonly buffetPosition = new Vector3();
  private readonly buffetRotation = new Vector3();

  private readonly velocity = new Vector3();
  private readonly angularVelocity = new Vector3();

  private readonly targetPosition = new Vector3();
  private readonly targetRotation = new Vector3();
  private readonly windDir = new Vector3(1, 0, 0);
  private readonly sideAxis = new Vector3(0, 0, 1);
  private readonly upAxis = new Vector3(0, 1, 0);
  private readonly worldUp = new Vector3(0, 1, 0);

  private windBlend = 0;
  private steadyBlend = 0;
  private postSculptGrace = 0;

  private vibrationG = 0;
  private dragDisplacementMm = 0;
  private flutterWarning = false;
  private autoSteadyActive = false;

  private readonly shakeRing = new Float32Array(SHAKE_HISTORY_LENGTH);
  private readonly shakeOrdered: number[] = new Array(SHAKE_HISTORY_LENGTH).fill(0);
  private shakeCursor = 0;
  private shakeAccumulator = 0;
  private latestShakeSignal = 0;

  public reset(): void {
    this.position.set(0, 0, 0);
    this.meanPosition.set(0, 0, 0);
    this.meanRotation.set(0, 0, 0);
    this.buffetPosition.set(0, 0, 0);
    this.buffetRotation.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.rotation.set(0, 0, 0, "YXZ");
    this.windBlend = 0;
    this.steadyBlend = 0;
    this.postSculptGrace = 0;
    this.vibrationG = 0;
    this.dragDisplacementMm = 0;
    this.flutterWarning = false;
    this.autoSteadyActive = false;
    this.shakeRing.fill(0);
    this.shakeOrdered.fill(0);
    this.shakeCursor = 0;
    this.shakeAccumulator = 0;
    this.latestShakeSignal = 0;
  }

  public softenImpulse(): void {
    // Soften momentum cleanly on preset switch without jarring pops
    this.velocity.multiplyScalar(0.25);
    this.angularVelocity.multiplyScalar(0.25);
  }

  public update(input: AeroPhysicsInput): void {
    const dt = clamp(input.deltaSeconds, 0, 0.05);
    if (dt <= 0) {
      return;
    }

    const windTarget = input.enabled ? 1 : 0;
    this.windBlend = damp(this.windBlend, windTarget, 0.014, dt);

    if (input.sculpting) {
      this.postSculptGrace = 0.22;
    } else if (this.postSculptGrace > 0) {
      this.postSculptGrace = Math.max(0, this.postSculptGrace - dt);
    }

    const wantSteady = input.enabled && (input.sculpting || this.postSculptGrace > 0);
    const steadyLambda = wantSteady ? 0.00018 : 0.012;
    this.steadyBlend = damp(this.steadyBlend, wantSteady ? 1 : 0, steadyLambda, dt);
    this.autoSteadyActive = input.enabled && this.steadyBlend > 0.12;

    const activeFactor = this.windBlend * (1 - this.steadyBlend);

    this.windDir.copy(input.windDirection);
    if (this.windDir.lengthSq() < 1e-8) {
      this.windDir.set(1, 0, 0);
    } else {
      this.windDir.normalize();
    }

    this.sideAxis.crossVectors(this.windDir, this.worldUp);
    if (this.sideAxis.lengthSq() < 1e-6) {
      this.sideAxis.set(0, 0, 1);
    } else {
      this.sideAxis.normalize();
    }
    this.upAxis.crossVectors(this.sideAxis, this.windDir).normalize();

    if (activeFactor < 0.001) {
      this.targetPosition.set(0, 0, 0);
      this.targetRotation.set(0, 0, 0);
      this.buffetPosition.set(0, 0, 0);
      this.buffetRotation.set(0, 0, 0);
      this.latestShakeSignal = damp(this.latestShakeSignal, 0, 0.005, dt);
      this.vibrationG = damp(this.vibrationG, 0, 0.004, dt);
      this.flutterWarning = false;
    } else {
      const speedNorm = clamp01((input.speedKmh - 20) / 280);
      const speedRatio = clamp(input.speedKmh / 140, 0.12, 2.25);
      const cdFactor = clamp((input.dragCoefficient - 0.25) / 1.15, 0.04, 1.35);
      const forceRatio = clamp(input.dragForceNewtons / 52, 0, 1.55);
      const turbNorm = clamp01(input.turbulenceIndex / 100);
      const instability = clamp01((100 - input.stabilityScore) / 100);
      const buffetCurve = Math.pow(instability, 1.48);
      const jitterScale = input.reducedMotion ? 0.16 : 1.0;

      // 1) Mean downstream drag pushback along wind axis (spring-damped sting mount)
      const steadyPushback = clamp(
        (0.018 + forceRatio * 0.34 + cdFactor * speedRatio * 0.145) * activeFactor,
        0,
        0.64,
      );

      // 2) Mean lift heave & aerodynamic pitching response
      const aoaRad = (input.angleOfAttackDeg * Math.PI) / 180;
      const liftEfficiency = clamp(input.liftToDragRatio / 8, 0, 1);
      const liftHeave = clamp(
        (liftEfficiency * (0.045 + speedNorm * 0.075) +
          Math.sin(aoaRad) * 0.06 * (0.4 + speedNorm)) *
          activeFactor,
        -0.16,
        0.18,
      );

      const steadyPitch = clamp(
        (aoaRad * (0.28 + speedNorm * 0.36) - cdFactor * speedNorm * 0.085) *
          activeFactor,
        -0.26,
        0.26,
      );

      this.targetPosition
        .copy(this.windDir)
        .multiplyScalar(steadyPushback)
        .addScaledVector(this.upAxis, liftHeave);
      this.targetRotation.set(0, 0, steadyPitch);

      // 3) Live multi-harmonic Kármán vortex shedding & structural flutter tremor
      // Superimposed cleanly over the spring-damped mean pose so fast shake stays razor-crisp
      const t = input.timeSeconds;
      const fBase = 6.2 + speedNorm * 11.5 + turbNorm * 4.5;
      const fMid = fBase * 1.73;
      const fFlutter = fBase * 2.87;

      const waveA = Math.sin(t * fBase + 0.4);
      const waveB = Math.sin(t * fMid + 1.9);
      const waveC = Math.sin(t * fFlutter + 3.1);
      const waveSide =
        Math.cos(t * fBase * 0.88 + 0.7) * 0.65 +
        Math.sin(t * fMid * 1.15) * 0.35;

      const flutterBoost = clamp01((52 - input.stabilityScore) / 38);
      const harmonicMix =
        waveA * 0.44 +
        waveB * 0.34 +
        waveC * (0.22 + flutterBoost * 0.48);

      const posBuffetAmp =
        (0.002 + buffetCurve * (0.068 + speedNorm * 0.082)) *
        activeFactor *
        jitterScale;

      const gustSurge =
        (waveB * 0.55 + waveC * 0.45) *
        (0.003 + buffetCurve * 0.058 * (0.5 + speedNorm)) *
        activeFactor *
        jitterScale;

      const rotBuffetAmp =
        (0.004 + buffetCurve * (0.14 + speedNorm * 0.14)) *
        activeFactor *
        jitterScale;

      this.buffetPosition
        .copy(this.windDir)
        .multiplyScalar(gustSurge)
        .addScaledVector(this.upAxis, harmonicMix * posBuffetAmp)
        .addScaledVector(this.sideAxis, waveSide * posBuffetAmp * 0.88);

      this.buffetRotation.set(
        (waveSide * 0.72 + waveC * 0.28) * rotBuffetAmp * 1.15,
        (Math.sin(t * fBase * 0.76 + 2.3) * 0.65 + waveC * 0.35) *
          rotBuffetAmp *
          0.72,
        (waveA * 0.44 - waveB * 0.36 + waveC * (0.2 + flutterBoost * 0.36)) *
          rotBuffetAmp,
      );

      // Compute normalized signed waveform signal (-1..1) and physical RMS G-load
      const signalAmp = clamp01(0.05 + buffetCurve * (0.82 + speedNorm * 0.42));
      this.latestShakeSignal = clamp(harmonicMix * signalAmp, -1, 1);

      const targetG =
        (0.03 + buffetCurve * (2.25 + speedNorm * 2.45 + flutterBoost * 1.15)) *
        activeFactor;
      this.vibrationG = damp(this.vibrationG, targetG, 0.018, dt);

      this.flutterWarning =
        input.enabled &&
        !this.autoSteadyActive &&
        (input.stabilityScore < 48 || this.vibrationG >= 1.25);
    }

    // Second-order spring-damper integration for mean sting deflection (stiffens during Auto-Steady lock)
    const lockBoost = this.steadyBlend;
    const kPos = 44 + lockBoost * 96;
    const cPos = 10.2 + lockBoost * 14.5;
    const kRot = 48 + lockBoost * 102;
    const cRot = 10.8 + lockBoost * 15.0;

    const subSteps = dt > 0.02 ? 2 : 1;
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step += 1) {
      const ax =
        (this.targetPosition.x - this.meanPosition.x) * kPos -
        this.velocity.x * cPos;
      const ay =
        (this.targetPosition.y - this.meanPosition.y) * kPos -
        this.velocity.y * cPos;
      const az =
        (this.targetPosition.z - this.meanPosition.z) * kPos -
        this.velocity.z * cPos;

      this.velocity.x += ax * subDt;
      this.velocity.y += ay * subDt;
      this.velocity.z += az * subDt;

      this.meanPosition.x += this.velocity.x * subDt;
      this.meanPosition.y += this.velocity.y * subDt;
      this.meanPosition.z += this.velocity.z * subDt;

      const rx =
        (this.targetRotation.x - this.meanRotation.x) * kRot -
        this.angularVelocity.x * cRot;
      const ry =
        (this.targetRotation.y - this.meanRotation.y) * kRot -
        this.angularVelocity.y * cRot;
      const rz =
        (this.targetRotation.z - this.meanRotation.z) * kRot -
        this.angularVelocity.z * cRot;

      this.angularVelocity.x += rx * subDt;
      this.angularVelocity.y += ry * subDt;
      this.angularVelocity.z += rz * subDt;

      this.meanRotation.x += this.angularVelocity.x * subDt;
      this.meanRotation.y += this.angularVelocity.y * subDt;
      this.meanRotation.z += this.angularVelocity.z * subDt;
    }

    // Snap micro-epsilon cleanly to zero when fully at rest in standby
    if (
      !input.enabled &&
      this.windBlend < 0.002 &&
      this.meanPosition.lengthSq() < 1e-6
    ) {
      this.meanPosition.set(0, 0, 0);
      this.velocity.set(0, 0, 0);
      this.meanRotation.set(0, 0, 0);
      this.angularVelocity.set(0, 0, 0);
      this.buffetPosition.set(0, 0, 0);
      this.buffetRotation.set(0, 0, 0);
    }

    this.position.copy(this.meanPosition).add(this.buffetPosition);
    this.rotation.set(
      this.meanRotation.x + this.buffetRotation.x,
      this.meanRotation.y + this.buffetRotation.y,
      this.meanRotation.z + this.buffetRotation.z,
      "YXZ",
    );

    // Physical downstream deflection along wind axis (scaled to mm for CAD telemetry)
    const downstreamUnits = Math.max(0, this.position.dot(this.windDir));
    this.dragDisplacementMm = downstreamUnits * 95;

    // Sample scrolling seismograph at a steady ~30 Hz cadence
    this.shakeAccumulator += dt;
    while (this.shakeAccumulator >= SHAKE_SAMPLE_INTERVAL_SEC) {
      this.shakeAccumulator -= SHAKE_SAMPLE_INTERVAL_SEC;
      this.shakeRing[this.shakeCursor] = this.latestShakeSignal;
      this.shakeCursor = (this.shakeCursor + 1) % SHAKE_HISTORY_LENGTH;
    }
  }

  public getSnapshot(): AeroDynamicsSnapshot {
    for (let i = 0; i < SHAKE_HISTORY_LENGTH; i += 1) {
      const idx = (this.shakeCursor + i) % SHAKE_HISTORY_LENGTH;
      this.shakeOrdered[i] = this.shakeRing[idx];
    }

    return {
      dragDisplacementMm: this.dragDisplacementMm,
      vibrationG: this.vibrationG,
      pitchDeg: this.rotation.z * RAD_TO_DEG,
      rollDeg: this.rotation.x * RAD_TO_DEG,
      flutterWarning: this.flutterWarning,
      autoSteadyActive: this.autoSteadyActive,
      shakeHistory: this.shakeOrdered.slice(),
    };
  }
}
