import { BufferAttribute, BufferGeometry, Box3, Vector3 } from "three";

export interface NeighborMap {
  /** CSR offsets, length = vertexCount + 1. */
  offsets: Uint32Array;
  /** Flattened neighbour vertex indices. */
  neighbors: Uint32Array;
}

/**
 * Merges duplicate positions into a single shared vertex so sculpt strokes
 * never tear the surface apart along seams.
 */
export function weldGeometry(
  geometry: BufferGeometry,
  tolerance = 1e-4,
): BufferGeometry {
  const source = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = source.getAttribute("position") as BufferAttribute;
  const count = position.count;
  const inverse = 1 / tolerance;

  const lookup = new Map<string, number>();
  const positions: number[] = [];
  const indices: number[] = new Array<number>(count);

  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);

    const key = `${Math.round(x * inverse)},${Math.round(y * inverse)},${Math.round(
      z * inverse,
    )}`;

    const existing = lookup.get(key);
    if (existing === undefined) {
      const nextIndex = positions.length / 3;
      lookup.set(key, nextIndex);
      positions.push(x, y, z);
      indices[i] = nextIndex;
    } else {
      indices[i] = existing;
    }
  }

  const welded = new BufferGeometry();
  welded.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  welded.setIndex(
    new BufferAttribute(
      positions.length / 3 >= 65535
        ? new Uint32Array(indices)
        : new Uint16Array(indices),
      1,
    ),
  );

  welded.computeVertexNormals();
  welded.computeBoundingBox();
  welded.computeBoundingSphere();

  if (source !== geometry) {
    source.dispose();
  }

  return welded;
}

/** Centres geometry on its bounding box and scales it to a target max dimension. */
export function centerAndScale(
  geometry: BufferGeometry,
  targetMaxDimension: number,
): BufferGeometry {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new Box3();
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);

  geometry.translate(-center.x, -center.y, -center.z);

  const maxDimension = Math.max(size.x, size.y, size.z);
  if (maxDimension > 1e-6) {
    geometry.scale(
      targetMaxDimension / maxDimension,
      targetMaxDimension / maxDimension,
      targetMaxDimension / maxDimension,
    );
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Fast in-place vertex normal recomputation over raw typed arrays.
 * Much cheaper than BufferGeometry.computeVertexNormals during live sculpting.
 */
export function recomputeNormals(
  position: Float32Array,
  index: Uint32Array | Uint16Array,
  normal: Float32Array,
): void {
  normal.fill(0);

  for (let i = 0; i < index.length; i += 3) {
    const ia = index[i] * 3;
    const ib = index[i + 1] * 3;
    const ic = index[i + 2] * 3;

    const ax = position[ia];
    const ay = position[ia + 1];
    const az = position[ia + 2];
    const bx = position[ib];
    const by = position[ib + 1];
    const bz = position[ib + 2];
    const cx = position[ic];
    const cy = position[ic + 1];
    const cz = position[ic + 2];

    const e1x = bx - ax;
    const e1y = by - ay;
    const e1z = bz - az;
    const e2x = cx - ax;
    const e2y = cy - ay;
    const e2z = cz - az;

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    normal[ia] += nx;
    normal[ia + 1] += ny;
    normal[ia + 2] += nz;
    normal[ib] += nx;
    normal[ib + 1] += ny;
    normal[ib + 2] += nz;
    normal[ic] += nx;
    normal[ic + 1] += ny;
    normal[ic + 2] += nz;
  }

  for (let i = 0; i < normal.length; i += 3) {
    const nx = normal[i];
    const ny = normal[i + 1];
    const nz = normal[i + 2];
    const length = Math.hypot(nx, ny, nz);

    if (length > 1e-9) {
      normal[i] = nx / length;
      normal[i + 1] = ny / length;
      normal[i + 2] = nz / length;
    } else {
      normal[i] = 0;
      normal[i + 1] = 1;
      normal[i + 2] = 0;
    }
  }
}

/** Builds a compact CSR adjacency map used by the smooth/fair brush. */
export function buildNeighborMap(
  index: Uint32Array | Uint16Array,
  vertexCount: number,
): NeighborMap {
  const sets: Array<Set<number>> = new Array(vertexCount);
  for (let i = 0; i < vertexCount; i += 1) {
    sets[i] = new Set<number>();
  }

  for (let i = 0; i < index.length; i += 3) {
    const a = index[i];
    const b = index[i + 1];
    const c = index[i + 2];

    sets[a].add(b);
    sets[a].add(c);
    sets[b].add(a);
    sets[b].add(c);
    sets[c].add(a);
    sets[c].add(b);
  }

  const offsets = new Uint32Array(vertexCount + 1);
  let total = 0;
  for (let i = 0; i < vertexCount; i += 1) {
    offsets[i] = total;
    total += sets[i].size;
  }
  offsets[vertexCount] = total;

  const neighbors = new Uint32Array(total);
  let cursor = 0;
  for (let i = 0; i < vertexCount; i += 1) {
    for (const neighbor of sets[i]) {
      neighbors[cursor] = neighbor;
      cursor += 1;
    }
  }

  return { offsets, neighbors };
}

export interface LoftOptions {
  capStart: boolean;
  capEnd: boolean;
}

/**
 * Builds a watertight indexed surface from a list of equally sized closed
 * cross-section loops. Powers four of the five engineering presets.
 */
export function buildLoftedGeometry(
  sections: Vector3[][],
  options: LoftOptions = { capStart: true, capEnd: true },
): BufferGeometry {
  if (sections.length < 2) {
    throw new Error("A lofted surface needs at least two sections.");
  }

  const loopLength = sections[0].length;
  const sectionCount = sections.length;
  const surfaceVertexCount = loopLength * sectionCount;

  const capVertexCount = (options.capStart ? 1 : 0) + (options.capEnd ? 1 : 0);
  const positions = new Float32Array((surfaceVertexCount + capVertexCount) * 3);

  for (let s = 0; s < sectionCount; s += 1) {
    const loop = sections[s];
    if (loop.length !== loopLength) {
      throw new Error("All loft sections must contain the same point count.");
    }
    for (let j = 0; j < loopLength; j += 1) {
      const point = loop[j];
      const offset = (s * loopLength + j) * 3;
      positions[offset] = point.x;
      positions[offset + 1] = point.y;
      positions[offset + 2] = point.z;
    }
  }

  const indices: number[] = [];

  for (let s = 0; s < sectionCount - 1; s += 1) {
    for (let j = 0; j < loopLength; j += 1) {
      const next = (j + 1) % loopLength;
      const a = s * loopLength + j;
      const b = s * loopLength + next;
      const c = (s + 1) * loopLength + j;
      const d = (s + 1) * loopLength + next;

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  let capCursor = surfaceVertexCount;

  if (options.capStart) {
    const centroid = averagePoints(sections[0]);
    const base = capCursor * 3;
    positions[base] = centroid.x;
    positions[base + 1] = centroid.y;
    positions[base + 2] = centroid.z;

    for (let j = 0; j < loopLength; j += 1) {
      const next = (j + 1) % loopLength;
      indices.push(capCursor, j, next);
    }
    capCursor += 1;
  }

  if (options.capEnd) {
    const last = sections[sectionCount - 1];
    const centroid = averagePoints(last);
    const base = capCursor * 3;
    positions[base] = centroid.x;
    positions[base + 1] = centroid.y;
    positions[base + 2] = centroid.z;

    const ring = (sectionCount - 1) * loopLength;
    for (let j = 0; j < loopLength; j += 1) {
      const next = (j + 1) % loopLength;
      indices.push(capCursor, ring + next, ring + j);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setIndex(
    new BufferAttribute(
      positions.length / 3 >= 65535
        ? new Uint32Array(indices)
        : new Uint16Array(indices),
      1,
    ),
  );

  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return geometry;
}

function averagePoints(points: Vector3[]): Vector3 {
  const result = new Vector3();
  for (const point of points) {
    result.add(point);
  }
  return result.divideScalar(Math.max(1, points.length));
}

/** Signed-volume sum used by both telemetry and export sanity checks. */
export function computeSignedVolume(geometry: BufferGeometry): number {
  const position = geometry.getAttribute("position") as BufferAttribute;
  const index = geometry.getIndex();
  let volume = 0;

  const read = (i: number): [number, number, number] => [
    position.getX(i),
    position.getY(i),
    position.getZ(i),
  ];

  const triangleCount = index ? index.count / 3 : position.count / 3;

  for (let t = 0; t < triangleCount; t += 1) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const [ax, ay, az] = read(ia);
    const [bx, by, bz] = read(ib);
    const [cx, cy, cz] = read(ic);

    volume +=
      (ax * (by * cz - bz * cy) -
        ay * (bx * cz - bz * cx) +
        az * (bx * cy - by * cx)) /
      6;
  }

  return Math.abs(volume);
}
