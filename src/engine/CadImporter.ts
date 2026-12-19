import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Material,
  Mesh,
  Vector3,
} from "three";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
import type { BoundsMm, CustomModelMeta } from "../types";
import { safeNumber } from "../utils/math";

const TARGET_STAGE_MAX_SPAN = 2.42;
const DEFAULT_IMPORT_REAL_WIDTH_MM = 260;
export const MAX_CAD_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_CAD_TRIANGLES = 250_000;

export interface ImportedCadResult {
  geometry: BufferGeometry;
  meta: CustomModelMeta;
}

/**
 * Validates raw STL buffers before invoking STLLoader to prevent OOM allocations
 * on malformed binary headers (`84 + faces * 50`) or oversized ASCII regex inputs.
 */
export function validateStlBuffer(buffer: ArrayBuffer): void {
  if (buffer.byteLength === 0) {
    throw new Error("STL file is empty.");
  }
  if (buffer.byteLength > MAX_CAD_FILE_BYTES) {
    throw new Error("STL file exceeds the 25 MB browser safety limit.");
  }

  // Detect ASCII vs binary STL cleanly: binary headers have exact byteLength = 84 + faces * 50
  const prefixBytes = new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength));
  let prefixText = "";
  for (let i = 0; i < prefixBytes.length; i += 1) {
    prefixText += String.fromCharCode(prefixBytes[i]);
  }
  const looksAscii = /^\s*solid\b/i.test(prefixText);

  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const faceCount = view.getUint32(80, true);
    const expectedBinaryLength = 84 + faceCount * 50;

    if (expectedBinaryLength === buffer.byteLength) {
      if (faceCount === 0) {
        throw new Error("Binary STL contains zero triangles.");
      }
      if (faceCount > MAX_CAD_TRIANGLES) {
        throw new Error(
          `Binary STL exceeds the ${MAX_CAD_TRIANGLES.toLocaleString()} triangle limit (${faceCount.toLocaleString()} faces).`,
        );
      }
      return;
    }

    if (!looksAscii) {
      throw new Error(
        "Binary STL header length mismatch — file appears corrupted or truncated.",
      );
    }
  } else if (!looksAscii) {
    throw new Error("Unrecognized STL header — file is too small or corrupted.");
  }
}

function flipTriangleWinding(geometry: BufferGeometry): void {
  const pos = geometry.getAttribute("position") as BufferAttribute;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const bx = pos.getX(i + 1);
    const by = pos.getY(i + 1);
    const bz = pos.getZ(i + 1);
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, bx, by, bz);
  }
  pos.needsUpdate = true;
}

/**
 * Welds coincident STL/OBJ triangle vertices into a clean indexed BufferGeometry,
 * centers the mesh at origin, scales it proportionally to fit the holo-projector stage
 * *before* welding (so mm/cm/m meshes weld identically), validates finite vertices,
 * and computes smooth vertex normals so live brushes & AeroMetrics work seamlessly.
 */
export function normalizeImportedGeometry(
  rawGeometry: BufferGeometry,
  rawName: string,
  format: "stl" | "obj",
): ImportedCadResult {
  const posAttr = rawGeometry.getAttribute("position");
  if (!posAttr || posAttr.count < 3) {
    throw new Error("CAD file does not contain valid 3D triangle geometry.");
  }

  const rawTriangles = rawGeometry.getIndex()
    ? Math.floor(rawGeometry.getIndex()!.count / 3)
    : Math.floor(posAttr.count / 3);
  if (rawTriangles > MAX_CAD_TRIANGLES) {
    throw new Error(
      `Mesh exceeds the ${MAX_CAD_TRIANGLES.toLocaleString()} triangle browser limit (${rawTriangles.toLocaleString()} faces).`,
    );
  }

  const arr = posAttr.array;
  for (let i = 0; i < arr.length; i += 1) {
    if (!Number.isFinite(arr[i])) {
      throw new Error("CAD file contains invalid non-finite vertex coordinates.");
    }
  }

  // Strip non-position attributes before scaling & welding so faceted STL seams merge cleanly
  const clean = new BufferGeometry();
  clean.setAttribute("position", posAttr.clone());
  if (rawGeometry.getIndex()) {
    clean.setIndex(rawGeometry.getIndex()!.clone());
  }

  const nonIndexed = clean.index ? clean.toNonIndexed() : clean;
  if (clean !== nonIndexed) {
    clean.dispose();
  }

  // Normalize to stage scale *before* welding so mm/m units share identical weld tolerance.
  nonIndexed.computeBoundingBox();
  const box = nonIndexed.boundingBox ?? new Box3();
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z, 1e-5);
  const scale = TARGET_STAGE_MAX_SPAN / maxDim;
  nonIndexed.translate(-center.x, -center.y, -center.z);
  nonIndexed.scale(scale, scale, scale);

  const welded = mergeVertices(nonIndexed, 1e-4);
  nonIndexed.dispose();

  welded.computeVertexNormals();
  welded.computeBoundingBox();
  welded.computeBoundingSphere();

  const index = welded.getIndex();
  const triangleCount = index
    ? Math.floor(index.count / 3)
    : Math.floor(welded.getAttribute("position").count / 3);

  const cleanName =
    rawName
      .replace(/\.(stl|obj)$/i, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .slice(0, 32) || "Custom CAD Mesh";

  return {
    geometry: welded,
    meta: {
      name: cleanName,
      format,
      realWidthMm: DEFAULT_IMPORT_REAL_WIDTH_MM,
      triangleCount,
    },
  };
}

/**
 * Parses a user-provided `.stl` or `.obj` File entirely client-side into a sculptable,
 * aero-analyzed BufferGeometry ready for HoloEngine.
 */
export async function parseCustomCadFile(file: File): Promise<ImportedCadResult> {
  if (file.size > MAX_CAD_FILE_BYTES) {
    throw new Error("CAD file exceeds the 25 MB browser safety limit.");
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith(".stl")) {
    const buffer = await file.arrayBuffer();
    validateStlBuffer(buffer);
    const loader = new STLLoader();
    const rawGeo = loader.parse(buffer);
    try {
      return normalizeImportedGeometry(rawGeo, file.name, "stl");
    } finally {
      rawGeo.dispose();
    }
  }

  if (lower.endsWith(".obj")) {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    group.updateMatrixWorld(true);

    const parts: BufferGeometry[] = [];
    let merged: BufferGeometry | null = null;

    try {
      group.traverse((child) => {
        if (child instanceof Mesh && child.geometry instanceof BufferGeometry) {
          const pos = child.geometry.getAttribute("position");
          if (!pos || pos.count < 3) {
            return;
          }
          const cloned = child.geometry.clone();
          cloned.applyMatrix4(child.matrixWorld);

          const stripped = new BufferGeometry();
          stripped.setAttribute(
            "position",
            cloned.getAttribute("position").clone(),
          );
          if (cloned.getIndex()) {
            stripped.setIndex(cloned.getIndex()!.clone());
          }
          const flat = stripped.index ? stripped.toNonIndexed() : stripped;
          if (stripped !== flat) {
            stripped.dispose();
          }
          cloned.dispose();

          if (child.matrixWorld.determinant() < 0) {
            flipTriangleWinding(flat);
          }
          parts.push(flat);
        }
      });

      if (parts.length === 0) {
        throw new Error("OBJ file contains no valid mesh surfaces.");
      }

      merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
      if (!merged) {
        throw new Error("Unable to combine OBJ mesh groups.");
      }

      return normalizeImportedGeometry(merged, file.name, "obj");
    } finally {
      for (const p of parts) {
        p.dispose();
      }
      if (merged && parts.length > 1) {
        merged.dispose();
      }
      group.traverse((child) => {
        if (child instanceof Mesh) {
          if (child.geometry instanceof BufferGeometry) {
            child.geometry.dispose();
          }
          const mat = child.material;
          if (Array.isArray(mat)) {
            mat.forEach((m) => m instanceof Material && m.dispose());
          } else if (mat instanceof Material) {
            mat.dispose();
          }
        }
      });
    }
  }

  throw new Error("Unsupported file format. Please drop an .STL or .OBJ 3D model.");
}

/**
 * Pure 3D Laser Caliper calculation converting two mesh-local points into real-world mm
 * using the canonical max bounding span matching AeroMetrics and STL/OBJ/GLB export.
 */
export function computeCaliperMeasurement(
  pointA: readonly [number, number, number],
  pointB: readonly [number, number, number],
  localMaxSpan: number,
  realWidthMm: number,
  displayScale = 1,
): { distanceMm: number; deltaMm: BoundsMm } {
  const mmPerUnit =
    (realWidthMm * Math.max(0.4, displayScale)) / Math.max(1e-5, localMaxSpan);
  const dx = Math.abs(pointB[0] - pointA[0]) * mmPerUnit;
  const dy = Math.abs(pointB[1] - pointA[1]) * mmPerUnit;
  const dz = Math.abs(pointB[2] - pointA[2]) * mmPerUnit;
  const dist = Math.hypot(dx, dy, dz);

  return {
    distanceMm: safeNumber(dist, 0),
    deltaMm: {
      width: safeNumber(dx, 0),
      height: safeNumber(dy, 0),
      depth: safeNumber(dz, 0),
    },
  };
}
