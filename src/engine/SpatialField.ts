import { Box3, BufferGeometry, Vector3 } from "three";
import { SDF_RESOLUTION } from "../constants";
import { clamp } from "../utils/math";

/**
 * Coarse occupancy/distance field approximation built from mesh vertices.
 *
 * It is NOT an exact signed distance field: it rasterises vertices into a
 * 32^3 grid, then runs a two-pass chamfer sweep to propagate approximate
 * distances. That is accurate enough to visibly deflect airflow and cheap
 * enough to rebuild in a few milliseconds after every stroke.
 */
export class SpatialField {
  public readonly resolution: number;
  public readonly min = new Vector3();
  public readonly max = new Vector3();
  public readonly tightMin = new Vector3(-1, -0.4, -1);
  public readonly tightMax = new Vector3(1, 0.4, 1);
  public readonly cellSize = new Vector3();

  private readonly distances: Float32Array;
  private readonly occupancy: Uint8Array;
  private readonly inverseCell = new Vector3(1, 1, 1);
  private lastBuildMs = 0;
  private built = false;

  public constructor(resolution: number = SDF_RESOLUTION) {
    this.resolution = resolution;
    const cells = resolution * resolution * resolution;
    this.distances = new Float32Array(cells);
    this.occupancy = new Uint8Array(cells);
  }

  public get isBuilt(): boolean {
    return this.built;
  }

  public get buildTimeMs(): number {
    return this.lastBuildMs;
  }

  /** Rebuilds the field from current geometry positions. */
  public build(geometry: BufferGeometry, padding = 0.9): void {
    const started = performance.now();
    const position = geometry.getAttribute("position");

    if (!position) {
      this.built = false;
      return;
    }

    const array = position.array as Float32Array;

    const bounds = new Box3();
    bounds.setFromArray(array);

    if (
      !Number.isFinite(bounds.min.x) ||
      !Number.isFinite(bounds.max.x) ||
      bounds.isEmpty()
    ) {
      this.built = false;
      return;
    }

    this.tightMin.copy(bounds.min);
    this.tightMax.copy(bounds.max);

    bounds.expandByScalar(padding);
    this.min.copy(bounds.min);
    this.max.copy(bounds.max);

    const n = this.resolution;
    this.cellSize.set(
      (this.max.x - this.min.x) / n,
      (this.max.y - this.min.y) / n,
      (this.max.z - this.min.z) / n,
    );

    this.inverseCell.set(
      1 / Math.max(1e-6, this.cellSize.x),
      1 / Math.max(1e-6, this.cellSize.y),
      1 / Math.max(1e-6, this.cellSize.z),
    );

    this.occupancy.fill(0);

    // Rasterise vertices into occupancy cells.
    for (let i = 0; i < array.length; i += 3) {
      const ix = Math.floor((array[i] - this.min.x) * this.inverseCell.x);
      const iy = Math.floor((array[i + 1] - this.min.y) * this.inverseCell.y);
      const iz = Math.floor((array[i + 2] - this.min.z) * this.inverseCell.z);

      if (ix < 0 || iy < 0 || iz < 0 || ix >= n || iy >= n || iz >= n) {
        continue;
      }

      this.occupancy[this.cellIndex(ix, iy, iz)] = 1;
    }

    this.propagateDistances();

    this.built = true;
    this.lastBuildMs = performance.now() - started;
  }

  private cellIndex(x: number, y: number, z: number): number {
    const n = this.resolution;
    return x + n * (y + n * z);
  }

  /** Two-pass chamfer distance transform in grid units. */
  private propagateDistances(): void {
    const n = this.resolution;
    const far = n * 3;
    const d = this.distances;

    for (let i = 0; i < d.length; i += 1) {
      d[i] = this.occupancy[i] === 1 ? 0 : far;
    }

    const relax = (
      index: number,
      neighbour: number,
      cost: number,
    ): void => {
      const candidate = d[neighbour] + cost;
      if (candidate < d[index]) {
        d[index] = candidate;
      }
    };

    const direct = 1;
    const edge = Math.SQRT2;

    // Forward sweep.
    for (let z = 0; z < n; z += 1) {
      for (let y = 0; y < n; y += 1) {
        for (let x = 0; x < n; x += 1) {
          const index = this.cellIndex(x, y, z);
          if (d[index] === 0) {
            continue;
          }
          if (x > 0) relax(index, this.cellIndex(x - 1, y, z), direct);
          if (y > 0) relax(index, this.cellIndex(x, y - 1, z), direct);
          if (z > 0) relax(index, this.cellIndex(x, y, z - 1), direct);
          if (x > 0 && y > 0) relax(index, this.cellIndex(x - 1, y - 1, z), edge);
          if (x > 0 && z > 0) relax(index, this.cellIndex(x - 1, y, z - 1), edge);
          if (y > 0 && z > 0) relax(index, this.cellIndex(x, y - 1, z - 1), edge);
        }
      }
    }

    // Backward sweep.
    for (let z = n - 1; z >= 0; z -= 1) {
      for (let y = n - 1; y >= 0; y -= 1) {
        for (let x = n - 1; x >= 0; x -= 1) {
          const index = this.cellIndex(x, y, z);
          if (d[index] === 0) {
            continue;
          }
          if (x < n - 1) relax(index, this.cellIndex(x + 1, y, z), direct);
          if (y < n - 1) relax(index, this.cellIndex(x, y + 1, z), direct);
          if (z < n - 1) relax(index, this.cellIndex(x, y, z + 1), direct);
          if (x < n - 1 && y < n - 1)
            relax(index, this.cellIndex(x + 1, y + 1, z), edge);
          if (x < n - 1 && z < n - 1)
            relax(index, this.cellIndex(x + 1, y, z + 1), edge);
          if (y < n - 1 && z < n - 1)
            relax(index, this.cellIndex(x, y + 1, z + 1), edge);
        }
      }
    }

    // Convert grid units to world units using the smallest cell dimension.
    const scale = Math.min(this.cellSize.x, this.cellSize.y, this.cellSize.z);
    for (let i = 0; i < d.length; i += 1) {
      d[i] *= scale;
    }
  }

  /** Trilinear-ish sampled distance. Returns a large value outside bounds. */
  public sampleDistance(x: number, y: number, z: number): number {
    if (!this.built) {
      return 999;
    }

    const n = this.resolution;
    const fx = (x - this.min.x) * this.inverseCell.x - 0.5;
    const fy = (y - this.min.y) * this.inverseCell.y - 0.5;
    const fz = (z - this.min.z) * this.inverseCell.z - 0.5;

    if (
      fx < -1 ||
      fy < -1 ||
      fz < -1 ||
      fx > n ||
      fy > n ||
      fz > n
    ) {
      return 999;
    }

    const x0 = clamp(Math.floor(fx), 0, n - 1);
    const y0 = clamp(Math.floor(fy), 0, n - 1);
    const z0 = clamp(Math.floor(fz), 0, n - 1);
    const x1 = clamp(x0 + 1, 0, n - 1);
    const y1 = clamp(y0 + 1, 0, n - 1);
    const z1 = clamp(z0 + 1, 0, n - 1);

    const tx = clamp(fx - x0, 0, 1);
    const ty = clamp(fy - y0, 0, 1);
    const tz = clamp(fz - z0, 0, 1);

    const d = this.distances;

    const c000 = d[this.cellIndex(x0, y0, z0)];
    const c100 = d[this.cellIndex(x1, y0, z0)];
    const c010 = d[this.cellIndex(x0, y1, z0)];
    const c110 = d[this.cellIndex(x1, y1, z0)];
    const c001 = d[this.cellIndex(x0, y0, z1)];
    const c101 = d[this.cellIndex(x1, y0, z1)];
    const c011 = d[this.cellIndex(x0, y1, z1)];
    const c111 = d[this.cellIndex(x1, y1, z1)];

    const c00 = c000 + (c100 - c000) * tx;
    const c10 = c010 + (c110 - c010) * tx;
    const c01 = c001 + (c101 - c001) * tx;
    const c11 = c011 + (c111 - c011) * tx;

    const c0 = c00 + (c10 - c00) * ty;
    const c1 = c01 + (c11 - c01) * ty;

    return c0 + (c1 - c0) * tz;
  }

  /** Central-difference gradient; points away from the surface. */
  public sampleGradient(
    x: number,
    y: number,
    z: number,
    target: Vector3,
  ): Vector3 {
    if (!this.built) {
      return target.set(0, 1, 0);
    }

    const ex = this.cellSize.x;
    const ey = this.cellSize.y;
    const ez = this.cellSize.z;

    const dx =
      this.sampleDistance(x + ex, y, z) - this.sampleDistance(x - ex, y, z);
    const dy =
      this.sampleDistance(x, y + ey, z) - this.sampleDistance(x, y - ey, z);
    const dz =
      this.sampleDistance(x, y, z + ez) - this.sampleDistance(x, y, z - ez);

    // Clamp sentinel jumps at grid boundary so gradients never violently snap inward.
    if (
      Math.abs(dx) > 50 ||
      Math.abs(dy) > 50 ||
      Math.abs(dz) > 50
    ) {
      return target.set(0, 1, 0);
    }

    target.set(dx, dy, dz);

    const length = target.length();
    if (length < 1e-6) {
      return target.set(0, 1, 0);
    }

    return target.divideScalar(length);
  }

  public getBoundsSize(target: Vector3): Vector3 {
    return target.copy(this.max).sub(this.min);
  }

  public reset(): void {
    this.built = false;
    this.occupancy.fill(0);
    this.distances.fill(0);
  }
}
