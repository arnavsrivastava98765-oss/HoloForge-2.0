import { BufferGeometry, Vector3 } from "three";
import {
  PLA_DENSITY_GRAMS_PER_CM3,
} from "../constants";
import type { AeroMetricsSnapshot, FlowRegime, StabilityGrade } from "../types";
import { clamp, safeNumber } from "../utils/math";

/**
 * Practical print factor: a typical 3-perimeter / 20%-infill part uses roughly
 * 38% of its solid volume in filament. Declared explicitly so the HUD number
 * is defensible rather than arbitrary.
 */
const PRINT_MATERIAL_FACTOR = 0.38;

/** Rough FDM throughput at 0.2mm layers, 60mm/s: ~11 cm³ of extrusion per hour. */
const PRINT_THROUGHPUT_CM3_PER_HOUR = 11;

/** Reference dynamic pressure normalisation so Cd lands in a readable range. */
const CD_NORMALISATION = 2.0;

/** Standard sea-level air density in kg/m³ for drag force calculation. */
const AIR_DENSITY_KG_M3 = 1.225;

export interface AeroInput {
  geometry: BufferGeometry;
  windDirection: Vector3;
  /** Real-world width in millimetres for the active preset. */
  realWidthMm: number;
  /** Live visual/physical scale multiplier (scales frontal area by scale^2 and mass by scale^3). */
  displayScale?: number;
  /** Airflow velocity in km/h (used for drag force & Reynolds turbulence scaling). */
  speedKmh?: number;
  /** Angle of attack in degrees (used for stall separation turbulence). */
  angleOfAttackDeg?: number;
  /** Ambient fluid density in kg/m³ (defaults to Sea Level air 1.225). */
  densityKgM3?: number;
}

export function classifyFlowRegime(turbulenceIndex: number): FlowRegime {
  if (turbulenceIndex < 28) return "Laminar";
  if (turbulenceIndex < 52) return "Transitional";
  if (turbulenceIndex < 74) return "Turbulent";
  return "Separated";
}

export function classifyStabilityGrade(stabilityScore: number): StabilityGrade {
  if (stabilityScore >= 80) return "Rock Solid";
  if (stabilityScore >= 62) return "Steady";
  if (stabilityScore >= 45) return "Minor Buffet";
  if (stabilityScore >= 26) return "Unstable";
  return "Critical Flutter";
}

export class AeroMetrics {
  private readonly history: number[] = [];
  private readonly historyLimit = 60;

  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly edge1 = new Vector3();
  private readonly edge2 = new Vector3();
  private readonly faceNormal = new Vector3();
  private readonly wind = new Vector3();
  private readonly lift = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  private last: AeroMetricsSnapshot | null = null;
  private baselineCd: number | null = null;
  private baselineGeomTurb: number | null = null;

  public get sparkline(): readonly number[] {
    return this.history;
  }

  public get latest(): AeroMetricsSnapshot | null {
    return this.last;
  }

  public reset(): void {
    this.history.length = 0;
    this.last = null;
    this.baselineCd = null;
    this.baselineGeomTurb = null;
  }

  /**
   * Integrates drag, lift, separation turbulence, frontal area and signed volume
   * over every triangle of the live geometry. No random values anywhere.
   */
  public compute(input: AeroInput): AeroMetricsSnapshot {
    const {
      geometry,
      realWidthMm,
      displayScale = 1,
      speedKmh = 120,
      angleOfAttackDeg = 3,
      densityKgM3 = AIR_DENSITY_KG_M3,
    } = input;

    const positionAttribute = geometry.getAttribute("position");
    const index = geometry.getIndex();

    if (!positionAttribute || !index) {
      return this.emptySnapshot();
    }

    const positions = positionAttribute.array as Float32Array;
    const indices = index.array as Uint32Array | Uint16Array;

    this.wind.copy(input.windDirection);
    if (this.wind.lengthSq() < 1e-9) {
      this.wind.set(1, 0, 0);
    }
    this.wind.normalize();

    // Lift acts perpendicular to the flow, in the vertical plane.
    this.lift.copy(this.up).addScaledVector(this.wind, -this.up.dot(this.wind));
    if (this.lift.lengthSq() < 1e-9) {
      this.lift.set(0, 1, 0);
    }
    this.lift.normalize();

    let signedVolume = 0;
    let frontalArea = 0;
    let dragIntegral = 0;
    let liftIntegral = 0;
    let separationIntegral = 0;
    let bluffStagnationIntegral = 0;
    let totalArea = 0;
    let dragMomentZ = 0;
    let absDragMomentZ = 0;
    let areaMomentZ = 0;
    let absAreaMomentZ = 0;

    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    const triangleCount = indices.length / 3;

    for (let t = 0; t < triangleCount; t += 1) {
      const ia = indices[t * 3] * 3;
      const ib = indices[t * 3 + 1] * 3;
      const ic = indices[t * 3 + 2] * 3;

      this.a.set(positions[ia], positions[ia + 1], positions[ia + 2]);
      this.b.set(positions[ib], positions[ib + 1], positions[ib + 2]);
      this.c.set(positions[ic], positions[ic + 1], positions[ic + 2]);

      // Signed tetrahedron volume against the origin.
      signedVolume +=
        (this.a.x * (this.b.y * this.c.z - this.b.z * this.c.y) -
          this.a.y * (this.b.x * this.c.z - this.b.z * this.c.x) +
          this.a.z * (this.b.x * this.c.y - this.b.y * this.c.x)) /
        6;

      this.edge1.subVectors(this.b, this.a);
      this.edge2.subVectors(this.c, this.a);
      this.faceNormal.crossVectors(this.edge1, this.edge2);

      const doubleArea = this.faceNormal.length();
      if (doubleArea < 1e-12) {
        continue;
      }

      const area = doubleArea * 0.5;
      this.faceNormal.divideScalar(doubleArea);
      totalArea += area;

      const centroidZ = (this.a.z + this.b.z + this.c.z) / 3;
      areaMomentZ += area * centroidZ;
      absAreaMomentZ += area * Math.abs(centroidZ);

      const incidence = -this.faceNormal.dot(this.wind);

      if (incidence > 0) {
        const projected = area * incidence;
        frontalArea += projected;
        // Pressure drag scales with the square of the incidence angle.
        const dragContribution = projected * incidence;
        dragIntegral += dragContribution;
        dragMomentZ += dragContribution * centroidZ;
        absDragMomentZ += dragContribution * Math.abs(centroidZ);

        if (incidence > 0.58) {
          bluffStagnationIntegral += area * (incidence - 0.58);
        }
      } else if (incidence < -0.32) {
        // Steep leeward faces drive boundary-layer flow separation & wake eddies.
        separationIntegral += area * (-incidence - 0.32);
      }

      // Pressure pushes inward along -faceNormal, so windward bottom faces create positive lift (+Y).
      const liftComponent = -this.faceNormal.dot(this.lift);
      liftIntegral += area * liftComponent * incidence;

      minX = Math.min(minX, this.a.x, this.b.x, this.c.x);
      minY = Math.min(minY, this.a.y, this.b.y, this.c.y);
      minZ = Math.min(minZ, this.a.z, this.b.z, this.c.z);
      maxX = Math.max(maxX, this.a.x, this.b.x, this.c.x);
      maxY = Math.max(maxY, this.a.y, this.b.y, this.c.y);
      maxZ = Math.max(maxZ, this.a.z, this.b.z, this.c.z);
    }

    if (!Number.isFinite(minX) || totalArea <= 0) {
      return this.emptySnapshot();
    }

    // Scene units -> real millimetres, matched canonically to max bounding span
    // so AeroMetrics, Laser Caliper, and STL/OBJ/GLB export agree identically.
    const safeScale = clamp(displayScale, 0.4, 2.2);
    const maxSceneSpan = Math.max(
      1e-6,
      maxX - minX,
      maxY - minY,
      maxZ - minZ,
    );
    const mmPerUnit = (realWidthMm * safeScale) / maxSceneSpan;
    const cmPerUnit = mmPerUnit / 10;

    const frontalAreaCm2 = frontalArea * cmPerUnit * cmPerUnit;
    const volumeCm3 = Math.abs(signedVolume) * cmPerUnit ** 3;

    const referenceArea = Math.max(1e-6, frontalArea);
    const dragCoefficient = clamp(
      (dragIntegral / referenceArea) * CD_NORMALISATION,
      0.012,
      2.4,
    );

    if (this.baselineCd === null) {
      this.baselineCd = dragCoefficient;
    }
    const dragDelta = dragCoefficient - this.baselineCd;

    const liftCoefficient = (liftIntegral / referenceArea) * CD_NORMALISATION;
    const liftToDragRatio = clamp(
      Math.abs(liftCoefficient) / Math.max(0.012, dragCoefficient),
      0,
      42,
    );

    // Port (-Z) vs Starboard (+Z) aerodynamic drag torque & mass distribution asymmetry
    const dragTorqueNorm =
      absDragMomentZ > 1e-6 ? clamp(dragMomentZ / absDragMomentZ, -1, 1) : 0;
    const massBiasNorm =
      absAreaMomentZ > 1e-6 ? clamp(areaMomentZ / absAreaMomentZ, -1, 1) : 0;
    const rawAsymmetry = clamp(
      dragTorqueNorm * 0.68 + massBiasNorm * 0.32,
      -1,
      1,
    );
    // Clean micro-floating-point symmetry tolerance so centered CAD meshes read exact 0.0 / 100%
    const asymmetrySigned = Math.abs(rawAsymmetry) < 0.012 ? 0 : rawAsymmetry;
    const balanceScore = Math.round(
      clamp(100 - Math.pow(Math.abs(asymmetrySigned), 0.85) * 145, 8, 100),
    );

    // Deterministic fluid turbulence & separation model driven directly by geometry
    const separationRatio = clamp(separationIntegral / totalArea, 0, 1);
    const bluffRatio = clamp(bluffStagnationIntegral / totalArea, 0, 1);
    const cdFactor = clamp((dragCoefficient - 0.22) / 1.05, 0, 1);
    const aoaStall = clamp((Math.abs(angleOfAttackDeg) - 5) / 15, 0, 1);
    const speedNorm = clamp((speedKmh - 20) / 280, 0, 1);

    const geomTurbulence =
      cdFactor * 0.42 + separationRatio * 1.45 + bluffRatio * 1.15;
    if (this.baselineGeomTurb === null) {
      this.baselineGeomTurb = geomTurbulence;
    }
    const geomTurbDelta = Math.max(
      0,
      (geomTurbulence - this.baselineGeomTurb) * 100,
    );

    const rawTurbulence =
      geomTurbulence + aoaStall * 0.22 + speedNorm * 0.12;

    const turbulenceIndex = Math.round(clamp(rawTurbulence * 100, 6, 98));
    const flowRegime = classifyFlowRegime(turbulenceIndex);
    const wakeIntensity = clamp(turbulenceIndex / 100, 0.1, 1);

    // Physical aerodynamic drag force: F_d = 0.5 * rho * v^2 * Cd * A
    const velocityMs = Math.max(0, speedKmh) / 3.6;
    const frontalAreaM2 = frontalAreaCm2 / 10000;
    const dragForceNewtons =
      0.5 * densityKgM3 * velocityMs * velocityMs * dragCoefficient * frontalAreaM2;

    // Aerodynamic stability score (0-100): calibrated so every untouched default preset
    // starts as a rock-solid perfect baseline (98%) and degrades smoothly as sculpting
    // raises drag (+ΔCd), wake turbulence, lateral imbalance, or extreme AoA stall.
    const dragRise = clamp((dragDelta - 0.005) / 0.36, 0, 1.5);
    const turbRise = clamp((geomTurbDelta - 1.5) / 28, 0, 1.4);
    const imbalancePenalty = clamp(Math.abs(asymmetrySigned) * 58, 0, 38);
    const aoaPenalty = clamp((Math.abs(angleOfAttackDeg) - 10) / 10, 0, 1) * 16;
    const streamlineBonus =
      dragDelta < -0.005 ? clamp(-dragDelta / 0.12, 0, 1) * 2 : 0;
    const stabilityScore = Math.round(
      clamp(
        98 -
          dragRise * 44 -
          turbRise * 24 -
          imbalancePenalty -
          aoaPenalty +
          streamlineBonus,
        6,
        99,
      ),
    );
    const stabilityGrade = classifyStabilityGrade(stabilityScore);

    const massGrams =
      volumeCm3 * PRINT_MATERIAL_FACTOR * PLA_DENSITY_GRAMS_PER_CM3;

    const printTimeMinutes =
      (volumeCm3 * PRINT_MATERIAL_FACTOR) /
      PRINT_THROUGHPUT_CM3_PER_HOUR *
      60;

    const snapshot: AeroMetricsSnapshot = {
      dragCoefficient: safeNumber(dragCoefficient, 0),
      liftCoefficient: safeNumber(liftCoefficient, 0),
      liftToDragRatio: safeNumber(liftToDragRatio, 0),
      frontalAreaCm2: safeNumber(frontalAreaCm2, 0),
      volumeCm3: safeNumber(volumeCm3, 0),
      massGrams: safeNumber(massGrams, 0),
      printTimeMinutes: safeNumber(printTimeMinutes, 0),
      triangleCount,
      boundsMm: {
        width: safeNumber((maxX - minX) * mmPerUnit, 0),
        height: safeNumber((maxY - minY) * mmPerUnit, 0),
        depth: safeNumber((maxZ - minZ) * mmPerUnit, 0),
      },
      turbulenceIndex,
      flowRegime,
      dragForceNewtons: safeNumber(dragForceNewtons, 0),
      wakeIntensity: safeNumber(wakeIntensity, 0.1),
      stabilityScore,
      stabilityGrade,
      asymmetrySigned: safeNumber(asymmetrySigned, 0),
      balanceScore,
      dragDelta: safeNumber(dragDelta, 0),
      sampledAt: performance.now(),
    };

    this.pushHistory(snapshot.dragCoefficient);
    this.last = snapshot;

    return snapshot;
  }

  private pushHistory(value: number): void {
    this.history.push(value);
    if (this.history.length > this.historyLimit) {
      this.history.shift();
    }
  }

  private emptySnapshot(): AeroMetricsSnapshot {
    const snapshot: AeroMetricsSnapshot = {
      dragCoefficient: 0,
      liftCoefficient: 0,
      liftToDragRatio: 0,
      frontalAreaCm2: 0,
      volumeCm3: 0,
      massGrams: 0,
      printTimeMinutes: 0,
      triangleCount: 0,
      boundsMm: { width: 0, height: 0, depth: 0 },
      turbulenceIndex: 0,
      flowRegime: "Laminar",
      dragForceNewtons: 0,
      wakeIntensity: 0,
      stabilityScore: 100,
      stabilityGrade: "Rock Solid",
      asymmetrySigned: 0,
      balanceScore: 100,
      dragDelta: 0,
      sampledAt: performance.now(),
    };
    this.last = snapshot;
    return snapshot;
  }

  /** Converts the wind HUD settings into a world-space flow vector. */
  public static windVector(
    angleOfAttackDeg: number,
    target: Vector3,
  ): Vector3 {
    const radians = (angleOfAttackDeg * Math.PI) / 180;
    return target
      .set(Math.cos(radians), Math.sin(radians), 0)
      .normalize();
  }
}
