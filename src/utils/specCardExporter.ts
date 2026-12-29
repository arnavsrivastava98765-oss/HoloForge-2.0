import type {
  AeroMetricsSnapshot,
  PolarSample,
} from "../types";
import { formatCompact, formatDuration } from "./math";

export interface SpecCardInput {
  webglSnapshotDataUrl: string;
  specimenName: string;
  finishLabel: string;
  moodLabel: string;
  aoaDeg: number;
  windSpeedKmh: number;
  windEnabled: boolean;
  metrics: AeroMetricsSnapshot;
  polarPoints?: readonly PolarSample[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load live viewport capture."));
    img.src = src;
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Generates and downloads a 1600x1000 dark obsidian gallery spec-sheet poster PNG
 * combining the live sculpted 3D wing render with calibrated aero & print metrics.
 */
export async function exportSpecSheetCardPng(
  input: SpecCardInput,
): Promise<void> {
  const W = 1600;
  const H = 1000;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize spec-card canvas.");
  }

  // Background void gradient
  const bg = ctx.createRadialGradient(W * 0.44, H * 0.46, 120, W * 0.5, H * 0.5, W * 0.72);
  bg.addColorStop(0, "#10141d");
  bg.addColorStop(0.55, "#06080c");
  bg.addColorStop(1, "#020305");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Live 3D viewport cover-cropped on left-center canvas
  try {
    const img = await loadImage(input.webglSnapshotDataUrl);
    const scale = Math.max((W * 0.72) / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = W * 0.36 - dw * 0.5;
    const dy = (H - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  } catch {
    // Gracefully continue with obsidian backdrop if snapshot load fails
  }

  // Editorial fade scrim merging 3D viewport smoothly into right spec column
  const scrim = ctx.createLinearGradient(W * 0.48, 0, W * 0.78, 0);
  scrim.addColorStop(0, "rgba(4,6,10,0)");
  scrim.addColorStop(0.7, "rgba(4,6,10,0.88)");
  scrim.addColorStop(1, "rgba(4,6,10,0.96)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, W, H);

  // Top-bottom vignette
  const vScrim = ctx.createLinearGradient(0, 0, 0, H);
  vScrim.addColorStop(0, "rgba(2,3,5,0.68)");
  vScrim.addColorStop(0.18, "rgba(2,3,5,0)");
  vScrim.addColorStop(0.82, "rgba(2,3,5,0)");
  vScrim.addColorStop(1, "rgba(2,3,5,0.82)");
  ctx.fillStyle = vScrim;
  ctx.fillRect(0, 0, W, H);

  // Outer hairline frame
  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.lineWidth = 1.5;
  roundedRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.stroke();

  // Top-left hallmark
  ctx.fillStyle = "#e59a3c";
  ctx.beginPath();
  ctx.arc(68, 72, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("HOLOFORGE", 88, 78);
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillStyle = "rgba(220,230,242,0.58)";
  ctx.fillText("SPEC SHEET  ·  AERODYNAMIC BAY", 222, 77);

  // Bottom-left specimen headline
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = "#e59a3c";
  ctx.fillText(
    `${input.finishLabel.toUpperCase()}  ·  ${input.moodLabel.toUpperCase()}`,
    64,
    H - 134,
  );
  ctx.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(input.specimenName, 64, H - 78);

  // Right spec column
  const rx = 1096;
  const rw = 440;

  ctx.strokeStyle = "rgba(255,255,255,0.09)";
  ctx.beginPath();
  ctx.moveTo(rx - 32, 68);
  ctx.lineTo(rx - 32, H - 68);
  ctx.stroke();

  // Hero L/D metric
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillStyle = "rgba(220,230,242,0.56)";
  ctx.fillText("GLIDE EFFICIENCY", rx, 108);
  ctx.font = '600 92px "JetBrains Mono", monospace';
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(input.metrics.liftToDragRatio.toFixed(2), rx, 198);
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = "#e59a3c";
  ctx.fillText("L/D", rx + 266, 194);

  // Key aero KPIs grid
  const kpis: Array<[string, string]> = [
    ["DRAG COEFF", `${input.metrics.dragCoefficient.toFixed(3)} Cd`],
    ["LIFT COEFF", `${(input.metrics.liftCoefficient ?? 0).toFixed(3)} Cl`],
    ["ANGLE OF ATTACK", `${input.aoaDeg >= 0 ? "+" : ""}${input.aoaDeg}°`],
    ["WIND STATE", input.windEnabled ? `${input.windSpeedKmh} km/h` : "Calm (OFF)"],
    ["STABILITY", `${Math.round(input.metrics.stabilityScore)}/100 · ${input.metrics.stabilityGrade}`],
    ["TURBULENCE", `${Math.round(input.metrics.turbulenceIndex)}% · ${input.metrics.flowRegime}`],
  ];
  let ky = 256;
  for (let i = 0; i < kpis.length; i += 1) {
    const [label, value] = kpis[i];
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(rx, ky - 22);
    ctx.lineTo(rx + rw, ky - 22);
    ctx.stroke();

    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(220,230,242,0.52)";
    ctx.fillText(label, rx, ky + 4);
    ctx.font = '600 17px "JetBrains Mono", monospace';
    ctx.fillStyle = "#f6f8fc";
    ctx.textAlign = "right";
    ctx.fillText(value, rx + rw, ky + 4);
    ctx.textAlign = "left";
    ky += 48;
  }

  // Mini AoA Polar Curve box (uses real sweep if available)
  const py = 562;
  const ph = 158;
  roundedRect(ctx, rx, py, rw, ph, 18);
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.stroke();

  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillStyle = "#e59a3c";
  ctx.fillText("AOA POLAR RESPONSE  ·  -5° TO +15°", rx + 20, py + 28);

  const pts = input.polarPoints && input.polarPoints.length >= 2 ? input.polarPoints : null;
  const gx0 = rx + 24;
  const gx1 = rx + rw - 24;
  const gy0 = py + ph - 26;
  const gy1 = py + 50;

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx0, gy0);
  ctx.lineTo(gx1, gy0);
  ctx.stroke();

  if (pts) {
    const maxLd = Math.max(1, ...pts.map((p) => p.ld));
    ctx.strokeStyle = "#e59a3c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    pts.forEach((pt, idx) => {
      const x = gx0 + (idx / (pts.length - 1)) * (gx1 - gx0);
      const y = gy0 - Math.max(0, pt.ld / maxLd) * (gy0 - gy1);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  } else {
    ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = "rgba(220,230,242,0.45)";
    ctx.fillText("Run Polar Sweep in Aero Lab to imprint full curve", gx0, py + 98);
  }

  // Print specs footer block
  const fy = 758;
  const specs: Array<[string, string]> = [
    ["VOLUME", `${input.metrics.volumeCm3.toFixed(1)} cm³`],
    ["MASS (PLA)", `${input.metrics.massGrams.toFixed(1)} g`],
    ["PRINT TIME", formatDuration(input.metrics.printTimeMinutes)],
    ["TRIANGLES", formatCompact(input.metrics.triangleCount)],
    [
      "BOUNDS",
      `${Math.round(input.metrics.boundsMm.width)}×${Math.round(input.metrics.boundsMm.height)}×${Math.round(input.metrics.boundsMm.depth)} mm`,
    ],
  ];
  let sy = fy;
  for (const [k, v] of specs) {
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(220,230,242,0.48)";
    ctx.fillText(k, rx, sy);
    ctx.font = '500 14px "JetBrains Mono", monospace';
    ctx.fillStyle = "rgba(246,248,252,0.9)";
    ctx.textAlign = "right";
    ctx.fillText(v, rx + rw, sy);
    ctx.textAlign = "left";
    sy += 28;
  }

  // Bottom-right signature
  ctx.font = 'italic 28px "Instrument Serif", Georgia, serif';
  ctx.fillStyle = "rgba(242,222,188,0.88)";
  ctx.textAlign = "right";
  ctx.fillText("by-Arnavvv", rx + rw, H - 54);
  ctx.textAlign = "left";

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png"),
  );
  if (!blob) {
    throw new Error("Could not encode spec-sheet PNG.");
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `holoforge-spec-${input.specimenName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
