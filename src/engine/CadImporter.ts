import {
  Box3,
  BufferGeometry,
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

export interface ImportedCadResult {
  geometry: BufferGeometry;
  meta: CustomModelMeta;
}

/**
 * Welds coincident STL/OBJ triangle vertices into a clean indexed BufferGeometry,
 * centers the mesh at origin, scales it proportionally to fit the holo-projector stage,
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

  // Strip non-position attributes before welding so faceted STL seams merge cleanly
  const clean = new BufferGeometry();
  clean.setAttribute("position", posAttr.clone());
  if (rawGeometry.getIndex()) {
    clean.setIndex(rawGeometry.getIndex()!.clone());
  }

  const nonIndexed = clean.index ? clean.toNonIndexed() : clean;
  if (clean !== nonIndexed) {
    clean.dispose();
  }

  const welded = mergeVertices(nonIndexed, 1e-4);
  nonIndexed.dispose();

  welded.computeBoundingBox();
  const box = welded.boundingBox ?? new Box3();
  const center = new Vector3();
  const size = new Vector3();
  box.getCenter(center);
  box.getSize(size);

  const maxDim = Math.max(size.x, size.y, size.z, 1e-5);
  const scale = TARGET_STAGE_MAX_SPAN / maxDim;

  welded.translate(-center.x, -center.y, -center.z);
  welded.scale(scale, scale, scale);
  welded.computeVertexNormals();
  welded.computeBoundingBox();
  welded.computeBoundingSphere();

  const index = welded.getIndex();
  const triangleCount = index
    ? Math.floor(index.count / 3)
    : Math.floor(welded.getAttribute("position").count / 3);

  const cleanName = rawName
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
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".stl")) {
    const buffer = await file.arrayBuffer();
    const loader = new STLLoader();
    const rawGeo = loader.parse(buffer);
    const result = normalizeImportedGeometry(rawGeo, file.name, "stl");
    rawGeo.dispose();
    return result;
  }

  if (lower.endsWith(".obj")) {
    const text = await file.text();
    const loader = new OBJLoader();
    const group = loader.parse(text);
    group.updateMatrixWorld(true);

    const parts: BufferGeometry[] = [];
    group.traverse((child) => {
      if (child instanceof Mesh && child.geometry instanceof BufferGeometry) {
        const cloned = child.geometry.clone();
        cloned.applyMatrix4(child.matrixWorld);
        const stripped = new BufferGeometry();
        stripped.setAttribute("position", cloned.getAttribute("position").clone());
        if (cloned.getIndex()) {
          stripped.setIndex(cloned.getIndex()!.clone());
        }
        const flat = stripped.index ? stripped.toNonIndexed() : stripped;
        if (stripped !== flat) {
          stripped.dispose();
        }
        cloned.dispose();
        parts.push(flat);
      }
    });

    if (parts.length === 0) {
      throw new Error("OBJ file contains no mesh surfaces.");
    }

    const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
    if (!merged) {
      for (const p of parts) p.dispose();
      throw new Error("Unable to combine OBJ mesh groups.");
    }
    if (parts.length > 1) {
      for (const p of parts) p.dispose();
    }

    const result = normalizeImportedGeometry(merged, file.name, "obj");
    merged.dispose();
    return result;
  }

  throw new Error("Unsupported file format. Please drop an .STL or .OBJ 3D model.");
}

/**
 * Pure 3D Laser Caliper calculation converting two mesh-local points into real-world mm.
 */
export function computeCaliperMeasurement(
  pointA: readonly [number, number, number],
  pointB: readonly [number, number, number],
  localWidthX: number,
  realWidthMm: number,
  displayScale = 1,
): { distanceMm: number; deltaMm: BoundsMm } {
  const mmPerUnit = (realWidthMm * Math.max(0.4, displayScale)) / Math.max(1e-5, localWidthX);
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
