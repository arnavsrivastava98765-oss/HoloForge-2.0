import { Euler, Vector3 } from "three";
import type {
  AeroDynamicsSnapshot,
  LeanDirection,
  ShakeDriverBreakdown,
} from "../types";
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
  frontalAreaCm2?: number;
  massGrams?: number;
  asymmetrySigned?: number;
  balanceScore?: number;
  dragDelta?: number;
  reducedMotion?: boolean;
}

const DEFAULT_DRIVERS: ShakeDriverBreakdown = {
  dragLoad: 0,
  sizeLoad: 38,
  imbalanceLoad: 0,
  sizeMultiplier: 1,
  leanDirection: "Balanced",
};

/**
 * Pure, zero-GC 6-DOF spring-tethered aerodynamic rigid-body solver.
 *
 * Models a wind-tunnel sting mount where motion is driven directly by design geometry:
 * - Calm low-drag deadzone: sleek balanced airfoils (Cd <= 0.48) stay nearly glass-still
 * - Monotonic Drag & ΔCd escalation: higher Cd or rising Drag Graph (+ΔCd) rapidly intensifies buffet/flutter
 * - Size & Mass inertia: larger frontal area increases downstream pushback; heavier mass sways slower
 * - Asymmetric roll-toddle & yaw: uneven left/right drag tilts and toddles toward the higher-drag side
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
  private drivers: ShakeDriverBreakdown = { ...DEFAULT_DRIVERS };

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
    this.drivers = { ...DEFAULT_DRIVERS };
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

    // Physical size, mass inertia, drag graph trend, and lateral imbalance parameters
    const frontalAreaCm2 = input.frontalAreaCm2 ?? 200;
    const massGrams = input.massGrams ?? 1000;
    const asymmetrySigned = clamp(input.asymmetrySigned ?? 0, -1, 1);
    const dragDelta = input.dragDelta ?? 0;

    const areaRatio = clamp(frontalAreaCm2 / 200, 0.25, 4.5);
    const massRatio = clamp(massGrams / 1000, 0.2, 5.5);
    const inertiaFreqScale = clamp(1 / Math.sqrt(massRatio), 0.48, 1.55);

    // Calibrated zero-shake baseline: untouched default designs (dragDelta <= 0.005,
    // balanced, stabilityScore >= 92) stay strictly at 0.00 g with zero buffet/toddle.
    const dragRise = clamp((dragDelta - 0.005) / 0.34, 0, 1.5);
    const instabilityExcess = clamp((92 - input.stabilityScore) / 72, 0, 1.35);
    const imbalanceAbs = clamp01(Math.abs(asymmetrySigned));
    const imbalanceDrive = Math.pow(imbalanceAbs, 0.9) * 1.15;

    const leanDirection: LeanDirection =
      asymmetrySigned < -0.04
        ? "Port"
        : asymmetrySigned > 0.04
          ? "Stbd"
          : "Balanced";

    this.drivers = {
      dragLoad: Math.round(
        clamp((dragRise * 0.78 + instabilityExcess * 0.28) * 100, 0, 100),
      ),
      sizeLoad: Math.round(clamp((areaRatio / 2.6) * 100, 8, 100)),
      imbalanceLoad: Math.round(clamp(imbalanceAbs * 140, 0, 100)),
      sizeMultiplier: Number(areaRatio.toFixed(1)),
      leanDirection,
    };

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
      const cdFactor = clamp((input.dragCoefficient - 0.2) / 1.15, 0.05, 1.45);
      const forceRatio = clamp(input.dragForceNewtons / 45, 0, 2.2);
      const turbNorm = clamp01(input.turbulenceIndex / 100);
      const jitterScale = input.reducedMotion ? 0.16 : 1.0;

      // Steep nonlinear severity curve: exact 0.0 on untouched default presets,
      // escalating rapidly as sculpted drag (+ΔCd), instability, and asymmetry grow.
      const rawSeverity = clamp(
        dragRise * 0.62 + instabilityExcess * 0.42 + imbalanceDrive * 0.48,
        0,
        1.55,
      );
      const speedDrive = 0.24 + Math.pow(speedNorm, 1.25) * 1.18;
      const shakeIntensity =
        rawSeverity > 1e-4 ? Math.pow(rawSeverity, 1.75) * speedDrive : 0;

      // 1) Mean downstream drag pushback scaled by physical frontal area & drag force
      const steadyPushback = clamp(
        (forceRatio * 0.24 + cdFactor * speedRatio * areaRatio * 0.09) *
          activeFactor,
        0,
        0.78,
      );

      // 2) Mean lift heave, AoA pitching, and asymmetric drag-torque roll/yaw lean
      const aoaRad = (input.angleOfAttackDeg * Math.PI) / 180;
      const liftEfficiency = clamp(input.liftToDragRatio / 8, 0, 1);
      const liftHeave = clamp(
        (liftEfficiency * (0.042 + speedNorm * 0.07) +
          Math.sin(aoaRad) * 0.055 * (0.4 + speedNorm)) *
          activeFactor,
        -0.16,
        0.18,
      );

      const steadyPitch = clamp(
        (aoaRad * (0.28 + speedNorm * 0.36) -
          cdFactor * speedNorm * Math.sqrt(areaRatio) * 0.075) *
          activeFactor,
        -0.28,
        0.28,
      );

      // Higher-drag side gets pushed back (yaw) and dips/tilts (roll)
      const steadyYaw = clamp(
        -asymmetrySigned *
          (0.14 + speedNorm * 0.24) *
          Math.sqrt(areaRatio) *
          activeFactor,
        -0.34,
        0.34,
      );
      const steadyRoll = clamp(
        asymmetrySigned * (0.11 + speedNorm * 0.2) * activeFactor,
        -0.28,
        0.28,
      );

      this.targetPosition
        .copy(this.windDir)
        .multiplyScalar(steadyPushback)
        .addScaledVector(this.upAxis, liftHeave)
        .addScaledVector(
          this.sideAxis,
          asymmetrySigned * 0.055 * Math.sqrt(areaRatio) * activeFactor,
        );
      this.targetRotation.set(steadyRoll, steadyYaw, steadyPitch);

      // 3) Mass-scaled Kármán vortex shedding, structural flutter & lopsided roll-toddle
      const t = input.timeSeconds;
      const fBase = (6.4 + speedNorm * 11.2 + turbNorm * 4.4) * inertiaFreqScale;
      const fMid = fBase * 1.73;
      const fFlutter = fBase * 2.87;
      const fToddle = (4.2 + speedNorm * 4.6) * inertiaFreqScale;

      const waveA = Math.sin(t * fBase + 0.4);
      const waveB = Math.sin(t * fMid + 1.9);
      const waveC = Math.sin(t * fFlutter + 3.1);
      const waveSide =
        Math.cos(t * fBase * 0.88 + 0.7) * 0.65 +
        Math.sin(t * fMid * 1.15) * 0.35;
      const toddleWave =
        Math.sin(t * fToddle + 0.6) + 0.45 * Math.sin(t * fToddle * 2.0 + 1.2);

      const flutterBoost = clamp01((52 - input.stabilityScore) / 38);
      const harmonicMix =
        waveA * 0.44 +
        waveB * 0.34 +
        waveC * (0.22 + flutterBoost * 0.48);

      // Exact zero on baseline perfect designs: only non-zero when drag/instability/asymmetry rises
      const areaAmpScale = clamp(Math.pow(areaRatio, 0.22), 0.78, 1.38);
      const posBuffetAmp =
        shakeIntensity *
        (0.115 + speedNorm * 0.085) *
        areaAmpScale *
        activeFactor *
        jitterScale;

      const gustSurge =
        (waveB * 0.55 + waveC * 0.45) *
        shakeIntensity *
        (0.085 + speedNorm * 0.065) *
        areaAmpScale *
        activeFactor *
        jitterScale;

      const rotBuffetAmp =
        shakeIntensity *
        (0.24 + speedNorm * 0.16) *
        activeFactor *
        jitterScale;

      const toddleAmp =
        imbalanceDrive *
        (0.075 + speedNorm * 0.095) *
        activeFactor *
        jitterScale;
      const asymSign = asymmetrySigned >= 0 ? 1 : -1;

      this.buffetPosition
        .copy(this.windDir)
        .multiplyScalar(gustSurge)
        .addScaledVector(this.upAxis, harmonicMix * posBuffetAmp)
        .addScaledVector(
          this.sideAxis,
          waveSide * posBuffetAmp * 0.88 +
            asymSign * toddleWave * toddleAmp * 0.26,
        );

      this.buffetRotation.set(
        (waveSide * 0.72 + waveC * 0.28) * rotBuffetAmp * 1.15 +
          asymSign * toddleWave * toddleAmp * 1.35,
        (Math.sin(t * fBase * 0.76 + 2.3) * 0.65 + waveC * 0.35) *
          rotBuffetAmp *
          0.72 -
          asymSign * toddleWave * toddleAmp * 0.9,
        (waveA * 0.44 - waveB * 0.36 + waveC * (0.2 + flutterBoost * 0.36)) *
          rotBuffetAmp,
      );

      // Normalized signed seismograph signal (-1..1) and physical RMS G-load
      const signalAmp =
        shakeIntensity > 0
          ? clamp01(Math.pow(shakeIntensity, 0.72) * 1.95)
          : 0;
      const combinedWave =
        imbalanceAbs > 0.05
          ? harmonicMix * 0.7 + toddleWave * 0.25 * asymSign
          : harmonicMix;
      this.latestShakeSignal =
        signalAmp > 0 ? clamp(combinedWave * signalAmp, -1, 1) : 0;

      const targetG =
        shakeIntensity > 0
          ? shakeIntensity *
            (4.85 + speedNorm * 1.85 + flutterBoost * 1.65) *
            activeFactor
          : 0;
      const gLambda = targetG === 0 ? 0.0005 : 0.018;
      this.vibrationG =
        targetG === 0 && this.vibrationG < 0.005
          ? 0
          : damp(this.vibrationG, targetG, gLambda, dt);

      this.flutterWarning =
        input.enabled &&
        !this.autoSteadyActive &&
        rawSeverity > 0.05 &&
        (input.stabilityScore < 48 ||
          this.vibrationG >= 1.2 ||
          this.drivers.imbalanceLoad >= 42);
    }

    // Mass-scaled second-order spring-damper integration (heavier mass sways slower; Auto-Steady locks stiff)
    const lockBoost = this.steadyBlend;
    const kPos = 48 / Math.pow(massRatio, 0.45) + lockBoost * 98;
    const cPos = 10.6 / Math.pow(massRatio, 0.22) + lockBoost * 14.5;
    const kRot = 52 / Math.pow(massRatio, 0.55) + lockBoost * 104;
    const cRot = 11.0 / Math.pow(massRatio, 0.26) + lockBoost * 15.0;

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
      yawDeg: this.rotation.y * RAD_TO_DEG,
      flutterWarning: this.flutterWarning,
      autoSteadyActive: this.autoSteadyActive,
      shakeHistory: this.shakeOrdered.slice(),
      drivers: { ...this.drivers },
    };
  }
}
