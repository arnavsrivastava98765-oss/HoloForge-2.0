import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
} from "three";
import { HISTORY_LIMIT } from "../constants";
import type { BrushSettings, PresetId, SculptTool } from "../types";
import { createPresetGeometry } from "./GeometryFactory";
import {
  buildNeighborMap,
  recomputeNormals,
  type NeighborMap,
} from "../utils/geometry";
import { clamp, clamp01, smoothstep } from "../utils/math";

export interface StrokeInput {
  point: Vector3;
  normal: Vector3;
  brush: BrushSettings;
  /** Multiplier for pressure/velocity; 1 is a normal stroke. */
  intensity: number;
  deltaSeconds: number;
}

export interface OptimizeProgress {
  progress: number;
  done: boolean;
}

/**
 * Owns the sculptable geometry, its typed arrays, the undo/redo stack and
 * the Auto-Streamline optimiser. Pure data + math; no scene graph knowledge
 * beyond the single Mesh it manages.
 */
export class SculptMesh {
  public readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;

  private geometry: BufferGeometry;
  private positions: Float32Array;
  private normals: Float32Array;
  private indices: Uint32Array | Uint16Array;
  private neighbors: NeighborMap;
  private basePositions: Float32Array;

  private readonly undoStack: Float32Array[] = [];
  private readonly redoStack: Float32Array[] = [];

  private normalsDirty = false;
  private lastNormalUpdate = 0;
  private strokeActive = false;
  private geometryVersion = 0;

  private optimizeFrom: Float32Array | null = null;
  private optimizeTo: Float32Array | null = null;
  private optimizeElapsed = 0;
  private optimizeDuration = 1.2;
  private optimizing = false;

  private readonly scratchA = new Vector3();
  private readonly scratchB = new Vector3();
  private readonly scratchC = new Vector3();

  public constructor(preset: PresetId, material: ShaderMaterial) {
    this.geometry = createPresetGeometry(preset);
    this.positions = this.geometry.getAttribute("position")
      .array as Float32Array;
    this.normals = this.geometry.getAttribute("normal").array as Float32Array;
    this.indices = this.readIndices(this.geometry);
    this.neighbors = buildNeighborMap(this.indices, this.positions.length / 3);
    this.basePositions = new Float32Array(this.positions);

    this.mesh = new Mesh(this.geometry, material);
    this.mesh.name = "holoforge-sculpt-mesh";
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = true;
  }

  private readIndices(geometry: BufferGeometry): Uint32Array | Uint16Array {
    const index = geometry.getIndex();
    if (!index) {
      throw new Error("SculptMesh requires indexed geometry.");
    }
    return index.array as Uint32Array | Uint16Array;
  }

  public get currentGeometry(): BufferGeometry {
    return this.geometry;
  }

  public get vertexCount(): number {
    return this.positions.length / 3;
  }

  public get triangleCount(): number {
    return this.indices.length / 3;
  }

  public get version(): number {
    return this.geometryVersion;
  }

  public get isOptimizing(): boolean {
    return this.optimizing;
  }

  public get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Swaps in a brand new preset, discarding history. */
  public loadPreset(preset: PresetId): void {
    const next = createPresetGeometry(preset);

    this.geometry.dispose();
    this.geometry = next;
    this.mesh.geometry = next;

    this.positions = next.getAttribute("position").array as Float32Array;
    this.normals = next.getAttribute("normal").array as Float32Array;
    this.indices = this.readIndices(next);
    this.neighbors = buildNeighborMap(this.indices, this.positions.length / 3);
    this.basePositions = new Float32Array(this.positions);

    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.cancelOptimize();

    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
  }

  /** Swaps in a user-imported indexed BufferGeometry (STL/OBJ), rebuilding adjacency & history. */
  public loadCustomGeometry(next: BufferGeometry): void {
    this.geometry.dispose();
    this.geometry = next;
    this.mesh.geometry = next;

    this.positions = next.getAttribute("position").array as Float32Array;
    this.normals = next.getAttribute("normal").array as Float32Array;
    this.indices = this.readIndices(next);
    this.neighbors = buildNeighborMap(this.indices, this.positions.length / 3);
    this.basePositions = new Float32Array(this.positions);

    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.cancelOptimize();

    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
  }

  /** Creates a standalone clone of the untouched baseline geometry for Before/After ghost comparison. */
  public createBaselineGeometryCopy(): BufferGeometry {
    const copy = this.geometry.clone();
    const pos = copy.getAttribute("position") as BufferAttribute;
    (pos.array as Float32Array).set(this.basePositions);
    pos.needsUpdate = true;
    copy.computeVertexNormals();
    return copy;
  }

  /** Restores the untouched preset shape while keeping one undo step. */
  public resetToBase(): void {
    this.pushUndoSnapshot();
    this.positions.set(this.basePositions);
    this.cancelOptimize();
    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
  }

  public beginStroke(): void {
    if (this.strokeActive) {
      return;
    }
    this.strokeActive = true;
    this.pushUndoSnapshot();
  }

  public endStroke(): void {
    if (!this.strokeActive) {
      return;
    }
    this.strokeActive = false;
    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push(new Float32Array(this.positions));
    if (this.undoStack.length > HISTORY_LIMIT) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  public undo(): boolean {
    const snapshot = this.undoStack.pop();
    if (!snapshot) {
      return false;
    }

    this.redoStack.push(new Float32Array(this.positions));
    if (this.redoStack.length > HISTORY_LIMIT) {
      this.redoStack.shift();
    }

    this.positions.set(snapshot);
    this.cancelOptimize();
    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
    return true;
  }

  public redo(): boolean {
    const snapshot = this.redoStack.pop();
    if (!snapshot) {
      return false;
    }

    this.undoStack.push(new Float32Array(this.positions));
    if (this.undoStack.length > HISTORY_LIMIT) {
      this.undoStack.shift();
    }

    this.positions.set(snapshot);
    this.cancelOptimize();
    this.geometryVersion += 1;
    this.markGeometryUpdated(true);
    return true;
  }

  /** Applies one brush dab, mirroring across X when symmetry is enabled. */
  public applyStroke(input: StrokeInput): void {
    this.applyBrush(input.point, input.normal, input);

    if (input.brush.symmetry) {
      this.scratchA.set(-input.point.x, input.point.y, input.point.z);
      this.scratchB.set(-input.normal.x, input.normal.y, input.normal.z);
      this.applyBrush(this.scratchA, this.scratchB, input);
    }

    this.normalsDirty = true;
  }

  private applyBrush(
    center: Vector3,
    normal: Vector3,
    input: StrokeInput,
  ): void {
    const { brush, intensity, deltaSeconds } = input;
    const radius = brush.radius;
    const radiusSq = radius * radius;

    const frameScale = clamp(deltaSeconds * 60, 0.35, 1.8);
    const displacementStrength = brush.strength * intensity * frameScale * 0.16;
    const smoothStrength = brush.strength * intensity * frameScale;

    if (displacementStrength <= 0 || radius <= 0) {
      return;
    }

    switch (brush.tool) {
      case "pull":
        this.brushDisplace(center, normal, radiusSq, radius, displacementStrength, 1);
        break;
      case "carve":
        this.brushDisplace(center, normal, radiusSq, radius, displacementStrength, -1);
        break;
      case "inflate":
        this.brushInflate(center, radiusSq, radius, displacementStrength);
        break;
      case "smooth":
        this.brushSmooth(center, radiusSq, radius, smoothStrength);
        break;
      case "crease":
        this.brushCrease(center, normal, radiusSq, radius, displacementStrength);
        break;
      case "flatten":
        this.brushFlatten(center, normal, radiusSq, radius, smoothStrength);
        break;
      default: {
        const exhaustive: never = brush.tool;
        throw new Error(`Unknown sculpt tool: ${String(exhaustive)}`);
      }
    }
  }

  /** Pull / carve along the surface normal at the brush centre. */
  private brushDisplace(
    center: Vector3,
    normal: Vector3,
    radiusSq: number,
    radius: number,
    strength: number,
    sign: number,
  ): void {
    const p = this.positions;
    const nx = normal.x * sign;
    const ny = normal.y * sign;
    const nz = normal.z * sign;

    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > radiusSq) {
        continue;
      }

      const falloff = this.falloff(Math.sqrt(distSq), radius);
      if (falloff <= 0) {
        continue;
      }

      const amount = falloff * strength;
      p[i] += nx * amount;
      p[i + 1] += ny * amount;
      p[i + 2] += nz * amount;
    }
  }

  /** Inflate / pinch along each vertex's own normal. */
  private brushInflate(
    center: Vector3,
    radiusSq: number,
    radius: number,
    strength: number,
  ): void {
    const p = this.positions;
    const n = this.normals;

    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > radiusSq) {
        continue;
      }

      const falloff = Math.pow(this.falloff(Math.sqrt(distSq), radius), 1.6);
      if (falloff <= 0) {
        continue;
      }

      const amount = falloff * strength;
      p[i] += n[i] * amount;
      p[i + 1] += n[i + 1] * amount;
      p[i + 2] += n[i + 2] * amount;
    }
  }

  /** Laplacian fairing over the CSR adjacency map. */
  private brushSmooth(
    center: Vector3,
    radiusSq: number,
    radius: number,
    strength: number,
  ): void {
    const p = this.positions;
    const { offsets, neighbors } = this.neighbors;
    const blend = clamp01(strength * 3.2);

    for (let v = 0; v < this.vertexCount; v += 1) {
      const i = v * 3;
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > radiusSq) {
        continue;
      }

      const falloff = this.falloff(Math.sqrt(distSq), radius);
      if (falloff <= 0) {
        continue;
      }

      const start = offsets[v];
      const end = offsets[v + 1];
      const count = end - start;

      if (count === 0) {
        continue;
      }

      let sx = 0;
      let sy = 0;
      let sz = 0;

      for (let k = start; k < end; k += 1) {
        const ni = neighbors[k] * 3;
        sx += p[ni];
        sy += p[ni + 1];
        sz += p[ni + 2];
      }

      sx /= count;
      sy /= count;
      sz /= count;

      const t = blend * falloff;
      p[i] += (sx - p[i]) * t;
      p[i + 1] += (sy - p[i + 1]) * t;
      p[i + 2] += (sz - p[i + 2]) * t;
    }
  }

  /**
   * Aerospace Crease brush: pinches vertices laterally toward the stroke ridge along
   * the tangent plane while carving a crisp normal crest for leading edges & endplates.
   */
  private brushCrease(
    center: Vector3,
    normal: Vector3,
    radiusSq: number,
    radius: number,
    strength: number,
  ): void {
    const p = this.positions;
    const pinchGain = clamp01(strength * 5.2);
    const liftGain = strength * 0.85;

    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > radiusSq) {
        continue;
      }

      const falloff = this.falloff(Math.sqrt(distSq), radius);
      if (falloff <= 0) {
        continue;
      }

      // Remove normal component to isolate tangent-plane vector toward brush center
      const proj = dx * normal.x + dy * normal.y + dz * normal.z;
      const tx = dx - normal.x * proj;
      const ty = dy - normal.y * proj;
      const tz = dz - normal.z * proj;

      const pinch = falloff * (1 - falloff * 0.35) * pinchGain;
      const crest = Math.pow(falloff, 2.2) * liftGain;

      p[i] += -tx * pinch + normal.x * crest;
      p[i + 1] += -ty * pinch + normal.y * crest;
      p[i + 2] += -tz * pinch + normal.z * crest;
    }
  }

  /**
   * Aerospace Flatten brush: computes the weighted local tangent plane inside the brush
   * footprint and smoothly projects vertices onto it for clean fairings & control surfaces.
   */
  private brushFlatten(
    center: Vector3,
    normal: Vector3,
    radiusSq: number,
    radius: number,
    strength: number,
  ): void {
    const p = this.positions;
    const n = this.normals;
    const blend = clamp01(strength * 3.8);

    let wSum = 0;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;

    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > radiusSq) continue;

      const w = this.falloff(Math.sqrt(distSq), radius);
      if (w <= 0) continue;

      wSum += w;
      cx += p[i] * w;
      cy += p[i + 1] * w;
      cz += p[i + 2] * w;
      nx += n[i] * w;
      ny += n[i + 1] * w;
      nz += n[i + 2] * w;
    }

    if (wSum <= 1e-6) {
      return;
    }

    cx /= wSum;
    cy /= wSum;
    cz /= wSum;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-5) {
      nx /= nLen;
      ny /= nLen;
      nz /= nLen;
    } else {
      nx = normal.x;
      ny = normal.y;
      nz = normal.z;
    }

    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - center.x;
      const dy = p[i + 1] - center.y;
      const dz = p[i + 2] - center.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > radiusSq) continue;

      const falloff = this.falloff(Math.sqrt(distSq), radius);
      if (falloff <= 0) continue;

      const signedDist =
        (p[i] - cx) * nx + (p[i + 1] - cy) * ny + (p[i + 2] - cz) * nz;
      const factor = blend * falloff;
      p[i] -= nx * signedDist * factor;
      p[i + 1] -= ny * signedDist * factor;
      p[i + 2] -= nz * signedDist * factor;
    }
  }

  private falloff(distance: number, radius: number): number {
    return 1 - smoothstep(0, radius, distance);
  }

  /**
   * Builds the optimised target shape using multi-iteration Laplacian fairing
   * combined with aerodynamic leading-edge streamlining and wake tapering.
   */
  public startOptimize(windDirection: Vector3, durationSeconds = 1.2): void {
    if (this.optimizing) {
      return;
    }

    this.pushUndoSnapshot();

    const source = new Float32Array(this.positions);
    const workA = new Float32Array(this.positions);
    const workB = new Float32Array(this.positions);
    const workNormals = new Float32Array(this.normals);
    const wind = this.scratchC.copy(windDirection).normalize();

    const { offsets, neighbors } = this.neighbors;

    // 1. Three Laplacian fairing passes weighted toward blunt/bumpy vertices.
    const passes = 3;
    let current = workA;
    let next = workB;

    for (let pass = 0; pass < passes; pass += 1) {
      recomputeNormals(current, this.indices, workNormals);

      for (let v = 0; v < this.vertexCount; v += 1) {
        const i = v * 3;
        const start = offsets[v];
        const end = offsets[v + 1];
        const count = end - start;

        if (count === 0) {
          next[i] = current[i];
          next[i + 1] = current[i + 1];
          next[i + 2] = current[i + 2];
          continue;
        }

        let sx = 0;
        let sy = 0;
        let sz = 0;
        for (let k = start; k < end; k += 1) {
          const ni = neighbors[k] * 3;
          sx += current[ni];
          sy += current[ni + 1];
          sz += current[ni + 2];
        }
        sx /= count;
        sy /= count;
        sz /= count;

        const incidence = -(
          workNormals[i] * wind.x +
          workNormals[i + 1] * wind.y +
          workNormals[i + 2] * wind.z
        );
        const frontal = clamp01(incidence);
        const fairing = 0.14 + 0.24 * frontal;

        next[i] = current[i] + (sx - current[i]) * fairing;
        next[i + 1] = current[i + 1] + (sy - current[i + 1]) * fairing;
        next[i + 2] = current[i + 2] + (sz - current[i + 2]) * fairing;
      }

      const swap = current;
      current = next;
      next = swap;
    }

    recomputeNormals(current, this.indices, workNormals);

    // 2. Compute centroid and axial extent for streamline tapering.
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < current.length; i += 3) {
      cx += current[i];
      cy += current[i + 1];
      cz += current[i + 2];
    }
    const invCount = 1 / Math.max(1, this.vertexCount);
    cx *= invCount;
    cy *= invCount;
    cz *= invCount;

    let maxExtent = 1e-6;
    for (let i = 0; i < current.length; i += 3) {
      const rx = current[i] - cx;
      const ry = current[i + 1] - cy;
      const rz = current[i + 2] - cz;
      const axial = Math.abs(rx * wind.x + ry * wind.y + rz * wind.z);
      maxExtent = Math.max(maxExtent, axial);
    }

    // 3. Streamline leading edges upstream, slim thickness, taper trailing wake.
    const target = new Float32Array(current);
    for (let v = 0; v < this.vertexCount; v += 1) {
      const i = v * 3;
      const rx = current[i] - cx;
      const ry = current[i + 1] - cy;
      const rz = current[i + 2] - cz;

      const axialNorm =
        (rx * wind.x + ry * wind.y + rz * wind.z) / maxExtent;
      const upstream = clamp01(-axialNorm);
      const downstream = clamp01(axialNorm);

      const incidence = -(
        workNormals[i] * wind.x +
        workNormals[i + 1] * wind.y +
        workNormals[i + 2] * wind.z
      );
      const frontal = clamp01(incidence);

      // Sharpen blunt leading noses upstream along -wind.
      const noseExtend = 0.14 * Math.pow(frontal, 1.8) * (0.25 + 0.75 * upstream);
      // Taper wake downstream along +wind.
      const wakeExtend = 0.08 * Math.pow(downstream, 1.4) * (1 - frontal);
      // Slim vertical profile slightly to reduce frontal drag area while keeping wingspan (Z).
      const thicknessSlim = 0.11 * (0.35 + 0.65 * frontal + 0.25 * downstream);

      const tx =
        cx +
        rx +
        wind.x * (-noseExtend + wakeExtend);
      const ty =
        cy +
        ry * (1 - thicknessSlim) +
        wind.y * (-noseExtend + wakeExtend);
      const tz =
        cz +
        rz +
        wind.z * (-noseExtend + wakeExtend);

      if (
        Number.isFinite(tx) &&
        Number.isFinite(ty) &&
        Number.isFinite(tz)
      ) {
        target[i] = tx;
        target[i + 1] = ty;
        target[i + 2] = tz;
      }
    }

    this.optimizeFrom = source;
    this.optimizeTo = target;
    this.optimizeElapsed = 0;
    this.optimizeDuration = Math.max(0.2, durationSeconds);
    this.optimizing = true;
  }

  public cancelOptimize(): void {
    this.optimizing = false;
    this.optimizeFrom = null;
    this.optimizeTo = null;
    this.optimizeElapsed = 0;
  }

  /** Advances the optimiser morph. Call once per frame. */
  public updateOptimize(deltaSeconds: number): OptimizeProgress {
    if (!this.optimizing || !this.optimizeFrom || !this.optimizeTo) {
      return { progress: 0, done: true };
    }

    this.optimizeElapsed += deltaSeconds;
    const raw = clamp01(this.optimizeElapsed / this.optimizeDuration);
    const eased = raw * raw * (3 - 2 * raw);

    const from = this.optimizeFrom;
    const to = this.optimizeTo;
    const p = this.positions;

    for (let i = 0; i < p.length; i += 1) {
      p[i] = from[i] + (to[i] - from[i]) * eased;
    }

    this.normalsDirty = true;
    this.markGeometryUpdated(false);

    if (raw >= 1) {
      this.optimizing = false;
      this.optimizeFrom = null;
      this.optimizeTo = null;
      this.geometryVersion += 1;
      this.markGeometryUpdated(true);
      return { progress: 1, done: true };
    }

    return { progress: raw, done: false };
  }

  /** Flushes buffers to the GPU and refreshes normals at a throttled rate. */
  public flush(nowMs: number, force = false): void {
    const positionAttribute = this.geometry.getAttribute(
      "position",
    ) as BufferAttribute;
    positionAttribute.needsUpdate = true;

    const shouldUpdateNormals =
      this.normalsDirty && (force || nowMs - this.lastNormalUpdate > 45);

    if (shouldUpdateNormals) {
      recomputeNormals(this.positions, this.indices, this.normals);
      (this.geometry.getAttribute("normal") as BufferAttribute).needsUpdate =
        true;
      this.normalsDirty = false;
      this.lastNormalUpdate = nowMs;
    }

    if (force) {
      this.geometry.computeBoundingBox();
      this.geometry.computeBoundingSphere();
    }
  }

  private markGeometryUpdated(full: boolean): void {
    this.normalsDirty = true;
    if (full) {
      recomputeNormals(this.positions, this.indices, this.normals);
      (this.geometry.getAttribute("normal") as BufferAttribute).needsUpdate =
        true;
      this.normalsDirty = false;
      this.lastNormalUpdate = performance.now();
      this.geometry.computeBoundingBox();
      this.geometry.computeBoundingSphere();
    }
    (this.geometry.getAttribute("position") as BufferAttribute).needsUpdate =
      true;
  }

  public setMaterial(material: ShaderMaterial): void {
    this.mesh.material = material;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
  }
}
