import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from "three";
import { PARTICLE_COUNT } from "../constants";
import type { FlowVizMode, SmokeRakeMode } from "../types";
import { clamp, clamp01, damp, mulberry32 } from "../utils/math";
import {
  createParticleMaterial,
  createStreamRibbonMaterial,
  type RibbonUniforms,
} from "./shaders";
import type { SpatialField } from "./SpatialField";

const BOUND_X = 5.4;
const BOUND_Y = 3.0;
const BOUND_Z = 3.0;
const DEFLECT_RANGE = 0.95;

// Streamline ribbon mesh constants (pre-allocated, zero GC)
const RIBBON_COUNT = 28;
const RIBBON_SEGMENTS = 60;
const RIBBON_STEP = 0.118;
const RIBBON_UPSTREAM = -3.15;

// Counter-rotating wingtip helical vortex filaments (4 left + 4 right)
const VORTEX_COUNT = 8;
const VORTEX_SEGMENTS = 68;

export interface WindUpdate {
  deltaSeconds: number;
  timeSeconds: number;
  enabled: boolean;
  speedKmh: number;
  windDirection: Vector3;
  rakeMode: SmokeRakeMode;
  rakeOffset: number;
  smokeDensity: number;
  wakeIntensity: number;
  dragCoefficient: number;
  liftToDragRatio: number;
  field: SpatialField;
  modelOffset?: Vector3;
}

interface RibbonBatch {
  mesh: Mesh<BufferGeometry, ShaderMaterial>;
  geometry: BufferGeometry;
  material: ShaderMaterial;
  uniforms: RibbonUniforms;
  positions: Float32Array;
  tangents: Float32Array;
  states: Float32Array;
  widths: Float32Array;
  count: number;
  segments: number;
}

function allocateRibbonBatch(
  count: number,
  segments: number,
  widthScale: number,
  name: string,
  seedOffset: number,
): RibbonBatch {
  const vertsPerRibbon = segments * 2;
  const totalVerts = count * vertsPerRibbon;
  const trisPerRibbon = (segments - 1) * 2;
  const indices = new Uint32Array(count * trisPerRibbon * 3);

  const positions = new Float32Array(totalVerts * 3);
  const tangents = new Float32Array(totalVerts * 3);
  const sides = new Float32Array(totalVerts);
  const uvs = new Float32Array(totalVerts * 2);
  const states = new Float32Array(totalVerts * 3);
  const widths = new Float32Array(totalVerts);
  const seeds = new Float32Array(totalVerts);

  const rng = mulberry32(0x1f3a9c11 + seedOffset);
  let idxPtr = 0;

  for (let r = 0; r < count; r += 1) {
    const ribbonSeed = rng();
    const baseVert = r * vertsPerRibbon;

    for (let s = 0; s < segments; s += 1) {
      const u = s / (segments - 1);
      const v0 = baseVert + s * 2;
      const v1 = v0 + 1;

      sides[v0] = -1;
      sides[v1] = 1;

      uvs[v0 * 2] = u;
      uvs[v0 * 2 + 1] = 0;
      uvs[v1 * 2] = u;
      uvs[v1 * 2 + 1] = 1;

      seeds[v0] = ribbonSeed;
      seeds[v1] = ribbonSeed;

      widths[v0] = 0.04;
      widths[v1] = 0.04;

      tangents[v0 * 3] = 1;
      tangents[v1 * 3] = 1;

      if (s < segments - 1) {
        const n0 = v0 + 2;
        const n1 = v1 + 2;
        indices[idxPtr++] = v0;
        indices[idxPtr++] = v1;
        indices[idxPtr++] = n0;
        indices[idxPtr++] = v1;
        indices[idxPtr++] = n1;
        indices[idxPtr++] = n0;
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aTangent", new BufferAttribute(tangents, 3));
  geometry.setAttribute("aSide", new BufferAttribute(sides, 1));
  geometry.setAttribute("aUv", new BufferAttribute(uvs, 2));
  geometry.setAttribute("aState", new BufferAttribute(states, 3));
  geometry.setAttribute("aWidth", new BufferAttribute(widths, 1));
  geometry.setAttribute("aSeed", new BufferAttribute(seeds, 1));

  const bundle = createStreamRibbonMaterial(widthScale);
  const mesh = new Mesh(geometry, bundle.material);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 4;

  return {
    mesh,
    geometry,
    material: bundle.material,
    uniforms: bundle.uniforms,
    positions,
    tangents,
    states,
    widths,
    count,
    segments,
  };
}

/**
 * Hybrid Ultra-Graphics CFD Wind Tunnel:
 * 1. Continuous camera-aligned volumetric F1 smoke streamline ribbons
 * 2. Counter-rotating helical wingtip vortex filaments anchored to live bounds
 * 3. Upstream machined titanium smoke-rake nozzle bar
 * 4. Design-reactive swirling vortex & turbulent wake GPU particles
 */
export class WindTunnel {
  public readonly group = new Group();
  public readonly points: Points<BufferGeometry, ShaderMaterial>;

  private readonly smokeRibbons: RibbonBatch;
  private readonly vortexRibbons: RibbonBatch;

  private readonly emitterGroup = new Group();
  private readonly emitterBarMaterial: MeshBasicMaterial;
  private readonly emitterBarGeometry: CylinderGeometry;
  private readonly emitterBarMesh: Mesh<CylinderGeometry, MeshBasicMaterial>;

  private readonly lightShaftGroup = new Group();
  private readonly lightShaftGeo: PlaneGeometry;
  private readonly lightShaftMats: ShaderMaterial[] = [];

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

  // Scratch vectors (zero per-frame heap allocations)
  private readonly gradient = new Vector3();
  private readonly velocity = new Vector3();
  private readonly tangent = new Vector3();
  private readonly baseFlow = new Vector3();
  private readonly side = new Vector3();
  private readonly flowUp = new Vector3();
  private readonly worldUp = new Vector3(0, 1, 0);
  private readonly spineCurr = new Vector3();
  private readonly spinePrev = new Vector3();
  private readonly spineDir = new Vector3();
  private readonly ribbonTan = new Vector3();

  private opacity = 0;
  private flowMode: FlowVizMode = "vapor";

  public constructor(pixelRatio: number, count: number = PARTICLE_COUNT) {
    this.count = count;
    this.random = mulberry32(0x5eed1234);
    this.group.name = "holoforge-ultra-wind-tunnel";

    // Layer 1: Volumetric F1 Smoke Streamline Ribbons (silky tapered vapor wisps)
    this.smokeRibbons = allocateRibbonBatch(
      RIBBON_COUNT,
      RIBBON_SEGMENTS,
      0.38,
      "cfd-smoke-streamlines",
      0,
    );
    this.group.add(this.smokeRibbons.mesh);

    // Layer 2: Counter-Rotating Helical Wingtip Vortex Filaments
    this.vortexRibbons = allocateRibbonBatch(
      VORTEX_COUNT,
      VORTEX_SEGMENTS,
      0.34,
      "cfd-wingtip-vortices",
      97,
    );
    this.group.add(this.vortexRibbons.mesh);

    // Layer 3: Upstream Machined Titanium Smoke-Rake Emitter Bar
    this.emitterBarGeometry = new CylinderGeometry(0.012, 0.012, 2.2, 10);
    this.emitterBarMaterial = new MeshBasicMaterial({
      color: "#8fa7c7",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.emitterBarMesh = new Mesh(
      this.emitterBarGeometry,
      this.emitterBarMaterial,
    );
    this.emitterGroup.add(this.emitterBarMesh);
    this.emitterGroup.visible = false;
    this.group.add(this.emitterGroup);

    // Layer 3b: Soft feathered overhead wind-tunnel light shafts (zero hard plane edges)
    this.lightShaftGeo = new PlaneGeometry(6.8, 5.8);
    this.lightShaftGroup.name = "tunnel-overhead-light-shafts";
    const shaftZs = [-1.45, 0.0, 1.45];
    for (let i = 0; i < shaftZs.length; i += 1) {
      const mat = new ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uTint: {
            value:
              i === 1
                ? new Vector3(0.86, 0.90, 0.96)
                : new Vector3(0.68, 0.75, 0.84),
          },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOpacity;
          uniform vec3 uTint;
          varying vec2 vUv;
          void main() {
            float xFade = smoothstep(0.0, 0.42, vUv.x) * (1.0 - smoothstep(0.58, 1.0, vUv.x));
            float yFade = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
            float beam = pow(xFade, 1.65) * yFade;
            float alpha = beam * uOpacity;
            if (alpha < 0.001) discard;
            gl_FragColor = vec4(uTint, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      });
      const shaft = new Mesh(this.lightShaftGeo, mat);
      shaft.position.set(0.0, 1.55, shaftZs[i]);
      shaft.rotation.x = 0.08 * (i - 1);
      shaft.renderOrder = 2;
      this.lightShaftMats.push(mat);
      this.lightShaftGroup.add(shaft);
    }
    this.lightShaftGroup.visible = false;
    this.group.add(this.lightShaftGroup);

    // Layer 4: Swirling Turbulent Wake & Vortex Particles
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
    this.group.add(this.points);
  }

  private computeFlowBasis(wind: Vector3): void {
    this.side.crossVectors(wind, this.worldUp);
    if (this.side.lengthSq() < 1e-6) {
      this.side.set(0, 0, 1);
    } else {
      this.side.normalize();
    }
    this.flowUp.crossVectors(this.side, wind).normalize();
  }

  private respawn(
    index: number,
    scatter: boolean,
    windDirection: Vector3,
  ): void {
    const i3 = index * 3;
    this.computeFlowBasis(windDirection);

    // Triangular distribution focuses 80% of particles cleanly inside the model slipstream & wake corridor
    const transverseY = (this.random() + this.random() - 1) * BOUND_Y * 0.54;
    const transverseZ = (this.random() + this.random() - 1) * BOUND_Z * 0.64;
    const upstreamDistance = scatter
      ? (this.random() * 2 - 1) * BOUND_X * 0.88
      : -BOUND_X * 0.78;

    this.positions[i3] =
      windDirection.x * upstreamDistance +
      this.side.x * transverseZ +
      this.flowUp.x * transverseY;
    this.positions[i3 + 1] =
      windDirection.y * upstreamDistance +
      this.side.y * transverseZ +
      this.flowUp.y * transverseY;
    this.positions[i3 + 2] =
      windDirection.z * upstreamDistance +
      this.side.z * transverseZ +
      this.flowUp.z * transverseY;

    this.velocities[i3] = windDirection.x;
    this.velocities[i3 + 1] = windDirection.y;
    this.velocities[i3 + 2] = windDirection.z;

    this.speeds[index] = 0.5 + this.random() * 0.42;
    this.pressures[index] = 0.08 + this.random() * 0.1;
    this.lives[index] = scatter ? this.random() : 0;
    this.lifespans[index] = 2.0 + this.random() * 2.2;
  }

  public setPixelRatio(pixelRatio: number): void {
    this.uniforms.uPixelRatio.value = pixelRatio;
  }

  public setFlowVizMode(mode: FlowVizMode): void {
    this.flowMode = mode;
    const numeric = mode === "speed" ? 1 : mode === "vortex" ? 2 : 0;
    this.smokeRibbons.uniforms.uFlowMode.value = numeric;
    this.vortexRibbons.uniforms.uFlowMode.value = numeric === 0 ? 0 : numeric;
  }

  public update(input: WindUpdate): void {
    const deltaSeconds = Math.min(0.05, Math.max(0, input.deltaSeconds));
    const targetOpacity = input.enabled ? 1 : 0;

    const fadeSmooth = input.enabled ? 0.0025 : 0.0015;
    this.opacity = damp(this.opacity, targetOpacity, fadeSmooth, deltaSeconds);
    if (!input.enabled && this.opacity < 0.01) {
      this.opacity = 0;
    }
    const density = clamp(input.smokeDensity, 0.3, 1);

    this.uniforms.uOpacity.value = this.opacity * (0.14 + density * 0.22);
    this.smokeRibbons.uniforms.uOpacity.value = this.opacity * 0.92;
    this.smokeRibbons.uniforms.uDensity.value = density;
    this.vortexRibbons.uniforms.uOpacity.value =
      this.opacity *
      (this.flowMode === "vortex"
        ? 0.44 + input.wakeIntensity * 0.56
        : 0.20 + input.wakeIntensity * 0.34);
    this.vortexRibbons.uniforms.uDensity.value = density;

    const visible = input.enabled || this.opacity > 0.008;
    this.points.visible = visible;
    this.smokeRibbons.mesh.visible = visible;
    this.vortexRibbons.mesh.visible = visible;
    this.emitterGroup.visible = visible;
    this.lightShaftGroup.visible = visible;

    if (!visible) {
      return;
    }

    const shaftStrength =
      this.opacity * (0.022 + clamp01((input.speedKmh - 20) / 280) * 0.036);
    for (let i = 0; i < this.lightShaftMats.length; i += 1) {
      this.lightShaftMats[i].uniforms.uOpacity.value =
        i === 1 ? shaftStrength * 1.1 : shaftStrength * 0.65;
    }

    const wind = this.baseFlow.copy(input.windDirection);
    if (wind.lengthSq() < 1e-8) {
      wind.set(1, 0, 0);
    }
    wind.normalize();
    this.computeFlowBasis(wind);

    const speedNorm = clamp01((input.speedKmh - 20) / 280);
    const flowSpeedUniform = 2.2 + speedNorm * 6.4;
    this.smokeRibbons.uniforms.uTime.value = input.timeSeconds;
    this.smokeRibbons.uniforms.uFlowSpeed.value = flowSpeedUniform;
    this.vortexRibbons.uniforms.uTime.value = input.timeSeconds;
    this.vortexRibbons.uniforms.uFlowSpeed.value = flowSpeedUniform * 1.15;

    this.updateEmitterBar(wind, input.rakeMode, input.rakeOffset, input.field);
    this.updateSmokeRibbons(input, wind, speedNorm);
    this.updateWingtipVortices(input, wind, speedNorm);
    this.updateParticles(input, wind, speedNorm, deltaSeconds);
  }

  private updateEmitterBar(
    wind: Vector3,
    rakeMode: SmokeRakeMode,
    rakeOffset: number,
    field: SpatialField,
  ): void {
    const spanZ = Math.max(1.2, field.tightMax.z - field.tightMin.z);
    const centerY = (field.tightMin.y + field.tightMax.y) * 0.5;
    const centerZ = (field.tightMin.z + field.tightMax.z) * 0.5;

    this.emitterBarMaterial.opacity = 0;

    let offsetY = centerY;
    let offsetZ = centerZ;

    if (rakeMode === "vertical") {
      offsetZ = centerZ + rakeOffset * Math.min(1.65, spanZ * 0.48);
      this.emitterBarMesh.rotation.set(0, 0, 0);
      this.emitterBarMesh.scale.set(1, 0.85, 1);
    } else if (rakeMode === "grid") {
      offsetY = centerY + rakeOffset * 0.72;
      this.emitterBarMesh.rotation.set(Math.PI / 2, 0, 0);
      this.emitterBarMesh.scale.set(1, Math.min(1.5, spanZ * 0.52), 1);
    } else {
      offsetZ = centerZ;
      offsetY = centerY + rakeOffset * 0.45;
      this.emitterBarMesh.rotation.set(Math.PI / 2, 0, 0);
      this.emitterBarMesh.scale.set(1, Math.min(1.6, spanZ * 0.56), 1);
    }

    this.emitterGroup.position
      .copy(wind)
      .multiplyScalar(RIBBON_UPSTREAM)
      .addScaledVector(this.flowUp, offsetY)
      .addScaledVector(this.side, offsetZ);
  }

  private updateSmokeRibbons(
    input: WindUpdate,
    wind: Vector3,
    speedNorm: number,
  ): void {
    const batch = this.smokeRibbons;
    const { positions, tangents, states, widths, count, segments } = batch;
    const field = input.field;

    const ox = input.modelOffset?.x ?? 0;
    const oy = input.modelOffset?.y ?? 0;
    const oz = input.modelOffset?.z ?? 0;

    const minY = field.tightMin.y + oy;
    const maxY = field.tightMax.y + oy;
    const minZ = field.tightMin.z + oz;
    const maxZ = field.tightMax.z + oz;
    const trailingX = field.tightMax.x + ox;
    const centerY = (minY + maxY) * 0.5;
    const centerZ = (minZ + maxZ) * 0.5;
    const halfHeight = Math.max(0.45, (maxY - minY) * 0.5);
    const halfSpan = Math.max(0.75, (maxZ - minZ) * 0.5);

    const wakeIntensity = clamp(input.wakeIntensity, 0.1, 1);
    const dragFactor = clamp((input.dragCoefficient - 0.25) / 1.1, 0.08, 1);
    const shedFreq = 4.6 + speedNorm * 7.8;

    for (let r = 0; r < count; r += 1) {
      let emitY = centerY;
      let emitZ = centerZ;
      let baseWidth = 0.042;

      if (input.rakeMode === "vertical") {
        // Dense vertical center sheet + subtle flanking ribbons to frame full 3D curvature
        const sheetIndex = r < 14 ? 0 : r < 21 ? -1 : 1;
        const localIdx = r < 14 ? r : r < 21 ? r - 14 : r - 21;
        const localTotal = r < 14 ? 14 : 7;
        const t = localTotal > 1 ? (localIdx / (localTotal - 1)) * 2 - 1 : 0;

        emitY = centerY + t * Math.max(0.56, halfHeight * 1.32);
        const sweepCenter = centerZ + input.rakeOffset * halfSpan * 0.92;
        emitZ =
          sheetIndex === 0
            ? sweepCenter
            : sweepCenter + sheetIndex * Math.min(1.05, halfSpan * 0.54);
        baseWidth = sheetIndex === 0 ? 0.036 : 0.028;
      } else if (input.rakeMode === "grid") {
        // 7 spanwise columns × 4 vertical layers covering full cross-section
        const cols = 7;
        const rows = 4;
        const col = r % cols;
        const row = Math.floor(r / cols);
        const tz = (col / (cols - 1)) * 2 - 1;
        const ty = (row / (rows - 1)) * 2 - 1;
        emitZ = centerZ + tz * Math.min(2.15, halfSpan * 1.12);
        emitY =
          centerY +
          input.rakeOffset * 0.55 +
          ty * Math.max(0.62, halfHeight * 1.65);
        baseWidth = 0.038;
      } else {
        // Wingtip Focus: concentrate dual rakes right onto outer left/right tips + endplates
        const isRight = r % 2 === 0;
        const sideSign = isRight ? 1 : -1;
        const pairIdx = Math.floor(r / 2);
        const totalPairs = Math.floor(count / 2);
        const ty = (pairIdx / Math.max(1, totalPairs - 1)) * 2 - 1;
        const spanFocus = clamp(0.84 + input.rakeOffset * 0.28, 0.35, 1.15);
        const tipZ = centerZ + sideSign * halfSpan * spanFocus;
        const jitterZ = ((pairIdx % 3) - 1) * 0.14;
        emitZ = tipZ + jitterZ;
        emitY = centerY + ty * Math.max(0.75, halfHeight * 1.75);
        baseWidth = 0.042;
      }

      // Starting point upstream along wind basis
      this.spineCurr
        .copy(wind)
        .multiplyScalar(RIBBON_UPSTREAM)
        .addScaledVector(this.flowUp, emitY)
        .addScaledVector(this.side, emitZ);
      this.spineDir.copy(wind);

      let maxEncounteredDrag = 0;
      let wakeAccum = 0;
      const ribbonPhase = r * 1.17;
      const baseVert = r * segments * 2;

      for (let s = 0; s < segments; s += 1) {
        const u = s / (segments - 1);
        const x = this.spineCurr.x;
        const y = this.spineCurr.y;
        const z = this.spineCurr.z;

        const dist = field.sampleDistance(x - ox, y - oy, z - oz);
        const proximity = clamp01(1 - dist / DEFLECT_RANGE);

        let localSuction = 0.12 + speedNorm * 0.14;
        let localPressure = 0.08 + speedNorm * 0.08;
        let localTurb = wakeAccum;

        if (proximity > 0.002 && field.isBuilt) {
          field.sampleGradient(x - ox, y - oy, z - oz, this.gradient);
          const impact = Math.max(0, -this.spineDir.dot(this.gradient));

          // Project incoming wind tangentially across the sculpted surface
          this.tangent
            .copy(wind)
            .addScaledVector(this.gradient, -wind.dot(this.gradient));

          if (this.tangent.lengthSq() < 1e-6) {
            this.tangent.crossVectors(this.gradient, this.side).normalize();
          } else {
            this.tangent.normalize();
          }

          const deflect = proximity * proximity;
          this.spineDir
            .lerp(this.tangent, deflect * 0.58)
            .addScaledVector(
              this.gradient,
              deflect * (0.28 + impact * 0.95),
            )
            .normalize();

          // Hard safety push outside surface so smoke hugs cleanly without clipping inside
          if (dist < 0.09) {
            this.spineCurr.addScaledVector(this.gradient, 0.09 - dist);
          }

          localSuction = clamp01(
            0.22 + proximity * 0.68 * (1 - impact * 0.5) + speedNorm * 0.15,
          );
          localPressure = clamp01(
            0.16 + proximity * 0.38 + impact * proximity * 0.85,
          );
          maxEncounteredDrag = Math.max(
            maxEncounteredDrag,
            proximity * (0.42 + impact * 0.88),
          );
        } else {
          // Gently recover toward freestream flow
          this.spineDir.lerp(wind, 0.085).normalize();
        }

        // Design-reactive downstream Kármán vortex street & turbulent wake curl
        const downstream =
          x * wind.x + y * wind.y + z * wind.z - trailingX * 0.72;
        const radialFromBody = Math.hypot(
          (y - centerY) / Math.max(0.65, halfHeight * 1.8),
          (z - centerZ) / Math.max(0.85, halfSpan * 1.25),
        );

        if (downstream > -0.15 && radialFromBody < 1.35) {
          const wakeEnvelope =
            clamp01((downstream + 0.15) / 2.2) *
            clamp01(1 - radialFromBody / 1.35);
          const dragTrigger = clamp01(
            maxEncounteredDrag * 0.9 + wakeIntensity * 0.65 + dragFactor * 0.45,
          );
          const eddyAmp =
            wakeEnvelope *
            dragTrigger *
            (0.055 + wakeIntensity * 0.175);

          const karmanPhase =
            downstream * (3.1 + wakeIntensity * 2.4) -
            input.timeSeconds * shedFreq +
            ribbonPhase;
          const swirlSign = z >= centerZ ? 1 : -1;

          // Alternating Kármán vortex shedding + spanwise roll-up curl aligned to flow basis
          this.spineDir.addScaledVector(
            this.flowUp,
            Math.sin(karmanPhase) * eddyAmp,
          );
          this.spineDir.addScaledVector(
            this.side,
            Math.cos(karmanPhase * 0.86) * eddyAmp * 0.82 * swirlSign,
          );
          this.spineDir.normalize();

          wakeAccum = clamp01(
            Math.max(
              wakeAccum * 0.97,
              wakeEnvelope * (0.34 + wakeIntensity * 0.82) * (0.58 + maxEncounteredDrag * 0.68),
            ),
          );
          localTurb = wakeAccum;
          localPressure = Math.max(localPressure, wakeAccum * (0.72 + dragFactor * 0.35));
        }

        // Write symmetric pair of vertices for camera-aligned ribbon strip
        const v0 = baseVert + s * 2;
        const v1 = v0 + 1;
        const p0 = v0 * 3;
        const p1 = v1 * 3;

        positions[p0] = this.spineCurr.x;
        positions[p0 + 1] = this.spineCurr.y;
        positions[p0 + 2] = this.spineCurr.z;
        positions[p1] = this.spineCurr.x;
        positions[p1 + 1] = this.spineCurr.y;
        positions[p1 + 2] = this.spineCurr.z;

        if (s === 0) {
          this.ribbonTan.copy(this.spineDir);
        } else {
          this.ribbonTan.subVectors(this.spineCurr, this.spinePrev);
          if (this.ribbonTan.lengthSq() < 1e-8) {
            this.ribbonTan.copy(this.spineDir);
          } else {
            this.ribbonTan.normalize();
          }
        }

        tangents[p0] = this.ribbonTan.x;
        tangents[p0 + 1] = this.ribbonTan.y;
        tangents[p0 + 2] = this.ribbonTan.z;
        tangents[p1] = this.ribbonTan.x;
        tangents[p1 + 1] = this.ribbonTan.y;
        tangents[p1 + 2] = this.ribbonTan.z;

        states[p0] = localSuction;
        states[p0 + 1] = localPressure;
        states[p0 + 2] = localTurb;
        states[p1] = localSuction;
        states[p1 + 1] = localPressure;
        states[p1 + 2] = localTurb;

        // Smoke ribbon naturally widens and diffuses in turbulent wake
        const width =
          baseWidth *
          (0.85 + Math.sin(u * Math.PI) * 0.35 + localTurb * (0.85 + wakeIntensity * 0.75));
        widths[v0] = width;
        widths[v1] = width;

        this.spinePrev.copy(this.spineCurr);

        // Step forward along spine
        const stepLen = RIBBON_STEP * (1 + localSuction * 0.14 - localTurb * 0.08);
        this.spineCurr.addScaledVector(this.spineDir, stepLen);
      }
    }

    (batch.geometry.getAttribute("position") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aTangent") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aState") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aWidth") as BufferAttribute).needsUpdate = true;
  }

  private updateWingtipVortices(
    input: WindUpdate,
    wind: Vector3,
    speedNorm: number,
  ): void {
    const batch = this.vortexRibbons;
    const { positions, tangents, states, widths, count, segments } = batch;
    const field = input.field;

    const ox = input.modelOffset?.x ?? 0;
    const oy = input.modelOffset?.y ?? 0;
    const oz = input.modelOffset?.z ?? 0;

    const tipLeftZ = field.tightMin.z + oz;
    const tipRightZ = field.tightMax.z + oz;
    const centerY = (field.tightMin.y + field.tightMax.y) * 0.5 + oy;
    const anchorX = field.tightMax.x * 0.42 + ox;

    const wakeIntensity = clamp(input.wakeIntensity, 0.12, 1);
    const liftFactor = clamp(input.liftToDragRatio / 6.0, 0.22, 1);
    const spinSpeed = 5.5 + speedNorm * 9.5;
    const vortexLength = 3.6 + speedNorm * 1.4;

    for (let v = 0; v < count; v += 1) {
      const isRight = v >= count / 2;
      const filamentIdx = v % (count / 2);
      const sideSign = isRight ? 1 : -1;
      const tipZ = isRight ? tipRightZ : tipLeftZ;
      const phaseOffset = (filamentIdx / (count / 2)) * Math.PI * 2;
      const radialScale = 0.72 + (filamentIdx % 2) * 0.36;
      const baseVert = v * segments * 2;

      for (let s = 0; s < segments; s += 1) {
        const u = s / (segments - 1);
        const axial = anchorX + u * vortexLength;

        // Helical core starts razor-tight at wingtip, then expands & sheds downstream
        const baseRadius =
          (0.055 + u * (0.24 + wakeIntensity * 0.34)) * radialScale;
        const twistAngle =
          sideSign *
            (u * (12.0 + liftFactor * 9.0) - input.timeSeconds * spinSpeed) +
          phaseOffset;

        // Subtle downwash drift + turbulent tail wobble
        const downwash = -u * (0.14 + liftFactor * 0.18);
        const tailWobble =
          u *
          u *
          wakeIntensity *
          0.22 *
          Math.sin(u * 9.0 - input.timeSeconds * 4.2 + sideSign);

        const localY =
          centerY + downwash + Math.sin(twistAngle) * baseRadius + tailWobble;
        const localZ =
          tipZ +
          sideSign * (0.04 + u * 0.12) +
          Math.cos(twistAngle) * baseRadius;

        this.spineCurr
          .copy(wind)
          .multiplyScalar(axial)
          .addScaledVector(this.flowUp, localY)
          .addScaledVector(this.side, localZ);

        const v0 = baseVert + s * 2;
        const v1 = v0 + 1;
        const p0 = v0 * 3;
        const p1 = v1 * 3;

        positions[p0] = this.spineCurr.x;
        positions[p0 + 1] = this.spineCurr.y;
        positions[p0 + 2] = this.spineCurr.z;
        positions[p1] = this.spineCurr.x;
        positions[p1 + 1] = this.spineCurr.y;
        positions[p1 + 2] = this.spineCurr.z;

        if (s === 0) {
          this.ribbonTan.copy(wind);
        } else {
          this.ribbonTan.subVectors(this.spineCurr, this.spinePrev);
          if (this.ribbonTan.lengthSq() < 1e-8) {
            this.ribbonTan.copy(wind);
          } else {
            this.ribbonTan.normalize();
          }
        }

        tangents[p0] = this.ribbonTan.x;
        tangents[p0 + 1] = this.ribbonTan.y;
        tangents[p0 + 2] = this.ribbonTan.z;
        tangents[p1] = this.ribbonTan.x;
        tangents[p1 + 1] = this.ribbonTan.y;
        tangents[p1 + 2] = this.ribbonTan.z;

        // Color transitions from emerald-cyan core at the tip to tungsten/crimson vortex wake
        const suction = clamp01((1 - u) * 0.85);
        const pressure = clamp01(0.24 + u * 0.45 + wakeIntensity * 0.25);
        const turb = clamp01(u * (0.45 + wakeIntensity * 0.65));

        states[p0] = suction;
        states[p0 + 1] = pressure;
        states[p0 + 2] = turb;
        states[p1] = suction;
        states[p1 + 1] = pressure;
        states[p1 + 2] = turb;

        const width = 0.026 + u * (0.042 + wakeIntensity * 0.036);
        widths[v0] = width;
        widths[v1] = width;

        this.spinePrev.copy(this.spineCurr);
      }
    }

    (batch.geometry.getAttribute("position") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aTangent") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aState") as BufferAttribute).needsUpdate = true;
    (batch.geometry.getAttribute("aWidth") as BufferAttribute).needsUpdate = true;
  }

  private updateParticles(
    input: WindUpdate,
    wind: Vector3,
    speedNorm: number,
    deltaSeconds: number,
  ): void {
    const worldSpeed = 1.25 + speedNorm * 4.4;
    const deltaMovement = deltaSeconds * worldSpeed;
    const wakeIntensity = clamp(input.wakeIntensity, 0.12, 1);

    const ox = input.modelOffset?.x ?? 0;
    const oy = input.modelOffset?.y ?? 0;
    const oz = input.modelOffset?.z ?? 0;

    const trailingX = input.field.tightMax.x * 0.65 + ox;
    const centerY = (input.field.tightMin.y + input.field.tightMax.y) * 0.5 + oy;
    const centerZ = (input.field.tightMin.z + input.field.tightMax.z) * 0.5 + oz;
    const wakeRadiusSq = Math.max(
      1.8,
      Math.pow((input.field.tightMax.z - input.field.tightMin.z) * 0.72, 2),
    );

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

      const distance = input.field.sampleDistance(x - ox, y - oy, z - oz);
      const proximity = clamp01(1 - distance / DEFLECT_RANGE);

      let pressureTarget = 0.08 + speedNorm * 0.1;
      let localAcceleration = 1;

      if (proximity > 0.001 && input.field.isBuilt) {
        input.field.sampleGradient(x - ox, y - oy, z - oz, this.gradient);

        const velLen = this.velocity.length() || 1;
        const incoming = Math.max(
          0,
          -(
            this.velocity.x * this.gradient.x +
            this.velocity.y * this.gradient.y +
            this.velocity.z * this.gradient.z
          ) / velLen,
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
        const pushAway = 0.55 + incoming * 1.4;

        this.velocity
          .lerp(this.tangent, deflection * 0.36)
          .addScaledVector(this.gradient, deflection * pushAway * deltaSeconds)
          .normalize();

        localAcceleration = 1 + proximity * 0.62;
        pressureTarget =
          0.22 +
          proximity * 0.38 +
          incoming * proximity * 0.42 +
          speedNorm * 0.1;
      }

      const downstream = x * wind.x + y * wind.y + z * wind.z;
      const dy = y - centerY - wind.y * downstream;
      const dz = z - centerZ - wind.z * downstream;
      const radialSq = dy * dy + dz * dz;

      if (downstream > trailingX && radialSq < wakeRadiusSq) {
        const wakeStrength =
          clamp01((downstream - trailingX) / 3.2) *
          clamp01(1 - radialSq / wakeRadiusSq) *
          (0.42 + wakeIntensity * 0.95);

        const phase =
          downstream * (3.8 + wakeIntensity * 2.2) +
          this.seeds[i] * Math.PI * 2 -
          input.timeSeconds * (5.2 + speedNorm * 5.0);

        // Counter-rotating swirling eddy forces in wake cone aligned to flow basis
        const swirlDir = dz >= 0 ? 1 : -1;
        this.velocity.addScaledVector(
          this.flowUp,
          (Math.sin(phase) * 0.95 + (dz / (Math.sqrt(wakeRadiusSq) + 0.1)) * swirlDir * 0.55) *
            wakeStrength *
            deltaSeconds *
            1.4,
        );
        this.velocity.addScaledVector(
          this.side,
          (Math.cos(phase * 0.85) * 0.95 - (dy / (Math.sqrt(wakeRadiusSq) + 0.1)) * swirlDir * 0.55) *
            wakeStrength *
            deltaSeconds *
            1.4,
        );
        this.velocity.normalize();

        pressureTarget = Math.max(
          pressureTarget,
          0.62 + wakeStrength * 0.38,
        );
        localAcceleration *= 0.88 + wakeStrength * 0.24;
      }

      this.velocity.lerp(wind, deltaSeconds * (0.52 - proximity * 0.32));
      this.velocity.normalize();

      const particleSpeed =
        deltaMovement * localAcceleration * (0.78 + this.seeds[i] * 0.44);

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
        (clamp01(localAcceleration / 1.6) - speeds[i]) *
        Math.min(1, deltaSeconds * 8);

      pressures[i] +=
        (clamp01(pressureTarget) - pressures[i]) *
        Math.min(1, deltaSeconds * 10);

      lives[i] += deltaSeconds / this.lifespans[i];

      const axial = x * wind.x + y * wind.y + z * wind.z;
      const outside =
        Math.abs(x) > BOUND_X * 1.35 ||
        Math.abs(y) > BOUND_Y * 1.4 ||
        Math.abs(z) > BOUND_Z * 1.4 ||
        axial > BOUND_X * 0.95;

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
    this.smokeRibbons.geometry.dispose();
    this.smokeRibbons.material.dispose();
    this.vortexRibbons.geometry.dispose();
    this.vortexRibbons.material.dispose();
    this.emitterBarGeometry.dispose();
    this.emitterBarMaterial.dispose();
    this.lightShaftGeo.dispose();
    for (const mat of this.lightShaftMats) {
      mat.dispose();
    }
    this.geometry.dispose();
    this.material.dispose();
  }
}
