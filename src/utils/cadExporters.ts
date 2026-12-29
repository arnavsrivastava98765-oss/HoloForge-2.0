import { BufferGeometry, type Mesh } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { sanitiseFilename } from "./download";

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

/** Exports live sculpted mesh as Wavefront OBJ with vertex normals. */
export function exportObjFile(geometry: BufferGeometry, specimenName: string): string {
  const pos = geometry.getAttribute("position");
  const norm = geometry.getAttribute("normal");
  const idx = geometry.getIndex();
  const lines: string[] = [
    `# HoloForge Studio OBJ Export — ${specimenName}`,
    `o ${sanitiseFilename(specimenName)}`,
  ];

  for (let i = 0; i < pos.count; i += 1) {
    lines.push(`v ${pos.getX(i).toFixed(5)} ${pos.getY(i).toFixed(5)} ${pos.getZ(i).toFixed(5)}`);
  }
  if (norm) {
    for (let i = 0; i < norm.count; i += 1) {
      lines.push(`vn ${norm.getX(i).toFixed(5)} ${norm.getY(i).toFixed(5)} ${norm.getZ(i).toFixed(5)}`);
    }
  }

  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i) + 1;
      const b = idx.getX(i + 1) + 1;
      const c = idx.getX(i + 2) + 1;
      lines.push(norm ? `f ${a}//${a} ${b}//${b} ${c}//${c}` : `f ${a} ${b} ${c}`);
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      const a = i + 1;
      lines.push(norm ? `f ${a}//${a} ${a + 1}//${a + 1} ${a + 2}//${a + 2}` : `f ${a} ${a + 1} ${a + 2}`);
    }
  }

  const filename = `HoloForge_${sanitiseFilename(specimenName)}.obj`;
  triggerDownload(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }), filename);
  return filename;
}

/** Exports live sculpted mesh as binary GLB for Blender, Unreal, or KeyShot. */
export async function exportGlbFile(mesh: Mesh, specimenName: string): Promise<string> {
  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      mesh,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error("Expected binary GLB output."));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      { binary: true },
    );
  });

  const filename = `HoloForge_${sanitiseFilename(specimenName)}.glb`;
  triggerDownload(new Blob([buffer], { type: "model/gltf-binary" }), filename);
  return filename;
}

/**
 * Generates a laser-cuttable / printable SVG blueprint slicing the live 3D wing
 * into 5 numbered cross-section airfoil ribs complete with spar alignment holes.
 */
export function exportAirfoilRibsSvg(
  geometry: BufferGeometry,
  specimenName: string,
  realWidthMm: number,
): string {
  const pos = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!pos || !box) {
    throw new Error("Geometry unavailable for rib slicing.");
  }

  const spanX = Math.max(0.1, box.max.x - box.min.x);
  const spanY = Math.max(0.05, box.max.y - box.min.y);
  const spanZ = Math.max(0.1, box.max.z - box.min.z);
  const stations = [-0.72, -0.36, 0, 0.36, 0.72];
  const bins = 36;
  const sheetW = 900;
  const rowH = 148;
  const sheetH = 120 + stations.length * rowH;

  const ribPaths: string[] = [];

  stations.forEach((normZ, idx) => {
    const zTarget = (box.min.z + box.max.z) * 0.5 + normZ * (spanZ * 0.48);
    const band = Math.max(0.08, spanZ * 0.085);
    const yMin = new Float32Array(bins).fill(Infinity);
    const yMax = new Float32Array(bins).fill(-Infinity);

    for (let i = 0; i < pos.count; i += 1) {
      if (Math.abs(pos.getZ(i) - zTarget) > band) continue;
      const b = Math.min(bins - 1, Math.max(0, Math.floor(((pos.getX(i) - box.min.x) / spanX) * bins)));
      const y = pos.getY(i);
      if (y < yMin[b]) yMin[b] = y;
      if (y > yMax[b]) yMax[b] = y;
    }

    const baseY = 132 + idx * rowH;
    const drawW = 700;
    const drawX0 = 118;
    const scaleY = Math.min(260, 74 / spanY);

    const upperPts: string[] = [];
    const lowerPts: string[] = [];
    let midSparX = drawX0 + drawW * 0.32;
    let midSparY = baseY;

    for (let b = 0; b < bins; b += 1) {
      if (!Number.isFinite(yMin[b]) || !Number.isFinite(yMax[b])) continue;
      const px = drawX0 + (b / (bins - 1)) * drawW;
      const pyTop = baseY - (yMax[b] - (box.min.y + box.max.y) * 0.5) * scaleY;
      const pyBot = baseY - (yMin[b] - (box.min.y + box.max.y) * 0.5) * scaleY;
      upperPts.push(`${px.toFixed(1)},${pyTop.toFixed(1)}`);
      lowerPts.unshift(`${px.toFixed(1)},${pyBot.toFixed(1)}`);
      if (b === Math.floor(bins * 0.32)) {
        midSparX = px;
        midSparY = (pyTop + pyBot) * 0.5;
      }
    }

    if (upperPts.length > 3) {
      const d = `M ${upperPts.join(" L ")} L ${lowerPts.join(" L ")} Z`;
      const mmOffset = Math.round((normZ * realWidthMm) / 2);
      ribPaths.push(`
        <g>
          <text x="36" y="${baseY - 4}" fill="#94a3b8" font-family="monospace" font-size="13">RIB 0${idx + 1}</text>
          <text x="36" y="${baseY + 14}" fill="#e59a3c" font-family="monospace" font-size="11">${mmOffset >= 0 ? `+${mmOffset}` : mmOffset} mm</text>
          <path d="${d}" fill="rgba(229,154,60,0.06)" stroke="#f8fafc" stroke-width="1.6"/>
          <circle cx="${midSparX.toFixed(1)}" cy="${midSparY.toFixed(1)}" r="8" fill="none" stroke="#e59a3c" stroke-width="1.4" stroke-dasharray="3 2"/>
          <line x1="${drawX0}" y1="${baseY}" x2="${drawX0 + drawW}" y2="${baseY}" stroke="rgba(255,255,255,0.12)" stroke-dasharray="4 4"/>
        </g>`);
    }
  });

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}" viewBox="0 0 ${sheetW} ${sheetH}">
  <rect width="100%" height="100%" fill="#06080c"/>
  <rect x="18" y="18" width="${sheetW - 36}" height="${sheetH - 36}" rx="18" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
  <text x="36" y="54" fill="#f8fafc" font-family="sans-serif" font-weight="700" font-size="20">HOLOFORGE — LASER-CUT RIB SHEET</text>
  <text x="36" y="76" fill="#e59a3c" font-family="monospace" font-size="12">${specimenName.toUpperCase()}  ·  SPAN ${Math.round(realWidthMm)} MM  ·  5 STATIONS + SPAR DATUM</text>
  ${ribPaths.join("\n")}
  <text x="${sheetW - 36}" y="${sheetH - 32}" fill="#e5c898" font-family="Georgia, serif" font-style="italic" font-size="18" text-anchor="end">by-Arnavvv</text>
</svg>`;

  const filename = `HoloForge_${sanitiseFilename(specimenName)}_ribs.svg`;
  triggerDownload(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename);
  return filename;
}
