import {
  BufferAttribute,
  BufferGeometry,
  Points,
  type ShaderMaterial,
  Vector3,
} from "three";
import { PARTICLE_COUNT } from "../constants";
import { clamp, clamp01, damp, mulberry32 } from "../utils/math";
import { createParticleMaterial } from "./shaders";
import type { SpatialField } from "./SpatialField";

const BOUND_X = 5.4;
const BOUND_Y = 3;
const BOUND_Z = 3;
const DEFLECT_RANGE = 0.95;
const WAKE_START = 0.65;

export interface WindUpdate {
  deltaSeconds: number;
  enabled: boolean;
  speedKmh: number;
  windDirection: Vector3;
  field: SpatialField;
}

/**
 * GPU-rendered airflow particles advected on the CPU against a coarse spatial
 * field. Particle seeding is deterministic, so the demo remains repeatable.
 */
export class WindTunnel {
  public readonly points: Points<BufferGeometry, ShaderMaterial>;

  private readonly geometry: BufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly uniforms: ReturnType<
    typeof createParticleMaterial
  >["uniforms"];

  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly speeds: Float32Array;
  private readonly pressures: Float32Array;
  private readonly lives: Float32Array;
  private readonly lifespans: Float32Array;
  private readonly seeds: Float32Array;

  private readonly count: number;
  private readonly random: () => number;

  private readonly gradient = new Vector3();
  private readonly velocity = new Vector3();
  private readonly tangent = new Vector3();
  private readonly baseFlow = new Vector3();
  private readonly side = new Vector3();
  private readonly up = new Vector3(0, 1, 0);

  private opacityTarget = 0;

  public constructor(pixelRatio: number, count: number = PARTICLE_COUNT) {
    this.count = count;
    this.random = mulberry32(0x5eed1234);

    this.positions = new Float32Array(count * 3);
    this.velocities = new Float32Array(count * 3);
    this.speeds = new Float32Array(count);
    this.pressures = new Float32Array(count);
    this.lives = new Float32Array(count);
    this.lifespans = new Float32Array(count);
    this.seeds = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      this.seeds[i] = this.random();
      this.respawn(i, true, new Vector3(1, 0, 0));
    }

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute(
      "position",
      new BufferAttribute(this.positions, 3),
    );
    this.geometry.setAttribute(
      "aSpeed",
      new BufferAttribute(this.speeds, 1),
    );
    this.geometry.setAttribute(
      "aPressure",
      new BufferAttribute(this.pressures, 1),
    );
    this.geometry.setAttribute("aLife", new BufferAttribute(this.lives, 1));

    const bundle = createParticleMaterial(pixelRatio);
    this.material = bundle.material;
    this.uniforms = bundle.uniforms;

    this.points = new Points(this.geometry, this.material);
    this.points.name = "holoforge-airflow";
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 3;
  }

  private respawn(
    index: number,
    scatter: boolean,
    windDirection: Vector3,
  ): void {
    const i3 = index * 3;

    this.side.crossVectors(windDirection, this.up);
    if (this.side.lengthSq() < 1e-6) {
      this.side.set(0, 0, 1);
    } else {
      this.side.normalize();
    }

    const transverseY = (this.random() * 2 - 1) * BOUND_Y;
    const transverseZ = (this.random() * 2 - 1) * BOUND_Z;
    const upstreamDistance = scatter
      ? (this.random() * 2 - 1) * BOUND_X
      : -BOUND_X;

    this.positions[i3] =
      windDirection.x * upstreamDistance +
      this.side.x * transverseZ +
      this.up.x * transverseY;
    this.positions[i3 + 1] =
      windDirection.y * upstreamDistance +
      this.side.y * transverseZ +
      this.up.y * transverseY;
    this.positions[i3 + 2] =
      windDirection.z * upstreamDistance +
      this.side.z * transverseZ +
      this.up.z * transverseY;

    this.velocities[i3] = windDirection.x;
    this.velocities[i3 + 1] = windDirection.y;
    this.velocities[i3 + 2] = windDirection.z;

    this.speeds[index] = 0.5 + this.random() * 0.42;
    this.pressures[index] = 0.08 + this.random() * 0.1;
    this.lives[index] = scatter ? this.random() : 0;
    this.lifespans[index] = 2.2 + this.random() * 2.4;
  }

  public setPixelRatio(pixelRatio: number): void {
    this.uniforms.uPixelRatio.value = pixelRatio;
  }

  public update(input: WindUpdate): void {
    const deltaSeconds = Math.min(0.05, Math.max(0, input.deltaSeconds));
    this.opacityTarget = input.enabled ? 1 : 0;

    this.uniforms.uOpacity.value = damp(
      this.uniforms.uOpacity.value,
      this.opacityTarget,
      0.025,
      deltaSeconds,
    );

    if (input.enabled) {
      this.points.visible = true;
    } else if (this.uniforms.uOpacity.value < 0.008) {
      this.points.visible = false;
      return;
    }

    const wind = this.baseFlow.copy(input.windDirection);
    if (wind.lengthSq() < 1e-8) {
      wind.set(1, 0, 0);
    }
    wind.normalize();

    const speedNormalised = clamp01((input.speedKmh - 20) / 280);
    const worldSpeed = 1.15 + speedNormalised * 4.2;
    const deltaMovement = deltaSeconds * worldSpeed;

    const positions = this.positions;
    const velocities = this.velocities;
    const pressures = this.pressures;
    const speeds = this.speeds;
    const lives = this.lives;

    for (let i = 0; i < this.count; i += 1) {
      const i3 = i * 3;
      let x = positions[i3];
      let y = positions[i3 + 1];
      let z = positions[i3 + 2];

      this.velocity.set(
        velocities[i3],
        velocities[i3 + 1],
        velocities[i3 + 2],
      );

      const distance = input.field.sampleDistance(x, y, z);
      const proximity = clamp01(1 - distance / DEFLECT_RANGE);

      let pressureTarget = 0.08 + speedNormalised * 0.12;
      let localAcceleration = 1;

      if (proximity > 0.001 && input.field.isBuilt) {
        input.field.sampleGradient(x, y, z, this.gradient);

        const incoming = Math.max(
          0,
          -this.velocity.clone().normalize().dot(this.gradient),
        );

        this.tangent
          .copy(wind)
          .addScaledVector(this.gradient, -wind.dot(this.gradient));

        if (this.tangent.lengthSq() < 1e-7) {
          this.tangent.crossVectors(this.gradient, this.side).normalize();
        } else {
          this.tangent.normalize();
        }

        const deflection = proximity * proximity;
        const pushAway = 0.48 + incoming * 1.2;

        this.velocity
          .lerp(this.tangent, deflection * 0.32)
          .addScaledVector(this.gradient, deflection * pushAway * deltaSeconds)
          .normalize();

        localAcceleration = 1 + proximity * 0.52;
        pressureTarget =
          0.2 +
          proximity * 0.44 +
          incoming * proximity * 0.32 +
          speedNormalised * 0.12;
      }

      const downstream = x * wind.x + y * wind.y + z * wind.z;
      const radialSq =
        Math.pow(y - wind.y * downstream, 2) +
        Math.pow(z - wind.z * downstream, 2);

      if (downstream > WAKE_START && radialSq < 2.7) {
        const wakeStrength =
          clamp01((downstream - WAKE_START) / 3.2) *
          clamp01(1 - radialSq / 2.7);

        const phase =
          downstream * 4.1 +
          this.seeds[i] * Math.PI * 2 +
          lives[i] * Math.PI * 4;

        this.velocity.y +=
          Math.sin(phase) * wakeStrength * deltaSeconds * 0.8;
        this.velocity.z +=
          Math.cos(phase * 0.83) * wakeStrength * deltaSeconds * 0.8;
        this.velocity.normalize();

        pressureTarget = Math.max(
          pressureTarget,
          0.84 + wakeStrength * 0.16,
        );
        localAcceleration *= 0.92 + wakeStrength * 0.18;
      }

      this.velocity.lerp(wind, deltaSeconds * (0.55 - proximity * 0.35));
      this.velocity.normalize();

      const particleSpeed =
        deltaMovement * localAcceleration * (0.8 + this.seeds[i] * 0.4);

      x += this.velocity.x * particleSpeed;
      y += this.velocity.y * particleSpeed;
      z += this.velocity.z * particleSpeed;

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;

      velocities[i3] = this.velocity.x;
      velocities[i3 + 1] = this.velocity.y;
      velocities[i3 + 2] = this.velocity.z;

      speeds[i] +=
        (clamp01(localAcceleration / 1.55) - speeds[i]) *
        Math.min(1, deltaSeconds * 8);

      pressures[i] +=
        (clamp01(pressureTarget) - pressures[i]) *
        Math.min(1, deltaSeconds * 10);

      lives[i] += deltaSeconds / this.lifespans[i];

      const axial = x * wind.x + y * wind.y + z * wind.z;
      const outside =
        Math.abs(x) > BOUND_X * 1.4 ||
        Math.abs(y) > BOUND_Y * 1.45 ||
        Math.abs(z) > BOUND_Z * 1.45 ||
        axial > BOUND_X;

      if (lives[i] >= 1 || outside) {
        this.respawn(i, false, wind);
      }
    }

    (
      this.geometry.getAttribute("position") as BufferAttribute
    ).needsUpdate = true;
    (this.geometry.getAttribute("aSpeed") as BufferAttribute).needsUpdate =
      true;
    (
      this.geometry.getAttribute("aPressure") as BufferAttribute
    ).needsUpdate = true;
    (this.geometry.getAttribute("aLife") as BufferAttribute).needsUpdate =
      true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
