import { useEffect, useRef } from "react";

interface CursorSwarmCanvasProps {
  reducedMotion: boolean;
}

interface SwarmParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  role: 0 | 1 | 2; // 0 = HOLOFORGE, 1 = by-Arnavvv, 2 = scattered monochrome HUD (post-18.3s)
  birthSec: number;
  lockSec: number;
  scale: number;
  spriteIdx: number;
  angle: number;
  orbitPhase: number;
  orbitSpeed: number;
  rectIdx: number;
  perimeterT: number;
}

interface Shockwave {
  x: number;
  y: number;
  startSec: number;
  durationSec: number;
  maxRadius: number;
  opacity: number;
}

export interface ScatteredRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TOTAL_CURSORS = 3600;
const TITLE_COUNT = 2350;
const HALLMARK_COUNT = 300;
const RIBBON_TRAIL_COUNT = 480;
const TRAIL_POINTS = 16;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCursorSprites(dpr: number): HTMLCanvasElement[] {
  const strokes = ["#ffffff", "#f4f4f5", "#d4d4d8", "#a1a1aa"];
  const logicalW = 13;
  const logicalH = 16;

  return strokes.map((stroke) => {
    const off = document.createElement("canvas");
    off.width = Math.round(logicalW * dpr);
    off.height = Math.round(logicalH * dpr);
    const c = off.getContext("2d");
    if (!c) return off;

    c.scale(dpr, dpr);
    c.beginPath();
    c.moveTo(1.6, 1.2);
    c.lineTo(10.8, 7.0);
    c.lineTo(6.5, 8.2);
    c.lineTo(4.4, 13.0);
    c.closePath();

    c.fillStyle = "#000000";
    c.fill();
    c.lineWidth = 1.15;
    c.lineJoin = "round";
    c.strokeStyle = stroke;
    c.stroke();
    return off;
  });
}

function sampleFontPoints(
  vw: number,
  vh: number,
  text: string,
  fontCss: string,
  centerX: number,
  centerY: number,
  targetCount: number,
  rand: () => number,
  superSample = 1,
): Array<{ x: number; y: number; xNorm: number }> {
  const w = Math.max(320, Math.round(vw * superSample));
  const h = Math.max(240, Math.round(vh * superSample));
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const cx = centerX * superSample;
  const cy = centerY * superSample;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = fontCss;
  ctx.fillText(text, cx, cy);

  const metrics = ctx.measureText(text);
  const textWidth = Math.max(80 * superSample, metrics.width);
  const minX = Math.max(0, Math.floor(cx - textWidth * 0.58));
  const maxX = Math.min(w - 1, Math.ceil(cx + textWidth * 0.58));
  const minY = Math.max(0, Math.floor(cy - 110 * superSample));
  const maxY = Math.min(h - 1, Math.ceil(cy + 110 * superSample));

  const img = ctx.getImageData(0, 0, w, h).data;
  const edgePts: Array<{ x: number; y: number; xNorm: number }> = [];
  const innerPts: Array<{ x: number; y: number; xNorm: number }> = [];

  const step = 2;
  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const idx = (y * w + x) * 4 + 3;
      if (img[idx] > 96) {
        const leftA = x > 1 ? img[(y * w + (x - step)) * 4 + 3] : 0;
        const rightA = x + step < w ? img[(y * w + (x + step)) * 4 + 3] : 0;
        const upA = y > 1 ? img[((y - step) * w + x) * 4 + 3] : 0;
        const downA = y + step < h ? img[((y + step) * w + x) * 4 + 3] : 0;
        const isEdge = leftA < 85 || rightA < 85 || upA < 85 || downA < 85;
        const xNorm = Math.min(
          1,
          Math.max(0, (x - (cx - textWidth * 0.5)) / textWidth),
        );

        const pt = { x: x / superSample, y: y / superSample, xNorm };
        if (isEdge) {
          edgePts.push(pt);
        } else {
          innerPts.push(pt);
        }
      }
    }
  }

  const shuffle = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  };

  shuffle(edgePts);
  shuffle(innerPts);

  const combined = [
    ...edgePts.slice(0, Math.floor(targetCount * 0.85)),
    ...innerPts,
  ];
  if (combined.length === 0) {
    return Array.from({ length: targetCount }, (_, i) => ({
      x: centerX + (i / targetCount - 0.5) * 160,
      y: centerY,
      xNorm: i / targetCount,
    }));
  }

  const out: Array<{ x: number; y: number; xNorm: number }> = [];
  for (let i = 0; i < targetCount; i += 1) {
    const src = combined[i % combined.length];
    out.push({
      x: src.x + (rand() - 0.5) * 0.7,
      y: src.y + (rand() - 0.5) * 0.7,
      xNorm: src.xNorm,
    });
  }
  return out;
}

/**
 * Staggered asymmetric layout slots around outer margins.
 */
export function getScatteredSurroundingRects(
  vw: number,
  vh: number,
): ScatteredRect[] {
  const wide = vw >= 1280;
  return [
    {
      x: Math.round(wide ? vw * 0.04 : 16),
      y: Math.round(vh * 0.062),
      w: wide ? 252 : 210,
      h: wide ? 140 : 120,
    },
    {
      x: Math.round(vw - (wide ? 216 : 190) - (wide ? vw * 0.19 : 24)),
      y: Math.round(vh * 0.048),
      w: wide ? 216 : 190,
      h: 64,
    },
    {
      x: Math.round(wide ? vw * 0.025 : 14),
      y: Math.round(vh * 0.365),
      w: wide ? 154 : 128,
      h: 90,
    },
    {
      x: Math.round(vw - (wide ? 168 : 134) - (wide ? vw * 0.025 : 14)),
      y: Math.round(vh * 0.305),
      w: wide ? 168 : 134,
      h: wide ? 202 : 176,
    },
    {
      x: Math.round(wide ? vw * 0.065 : 18),
      y: Math.round(vh - 126 - (wide ? vh * 0.125 : vh * 0.105)),
      w: wide ? 250 : 210,
      h: 126,
    },
    {
      x: Math.round(wide ? vw * 0.28 : vw * 0.275),
      y: Math.round(vh - 42 - vh * 0.044),
      w: wide ? 228 : 196,
      h: 42,
    },
    {
      x: Math.round(vw - (wide ? 254 : 208) - (wide ? vw * 0.052 : 18)),
      y: Math.round(vh - 134 - vh * 0.084),
      w: wide ? 254 : 208,
      h: 134,
    },
  ];
}

function pointOnRectPerimeter(
  rect: ScatteredRect,
  t: number,
): { x: number; y: number } {
  const norm = ((t % 1) + 1) % 1;
  const p = 2 * (rect.w + rect.h);
  let d = norm * p;
  if (d <= rect.w) return { x: rect.x + d, y: rect.y };
  d -= rect.w;
  if (d <= rect.h) return { x: rect.x + rect.w, y: rect.y + d };
  d -= rect.h;
  if (d <= rect.w) return { x: rect.x + rect.w - d, y: rect.y + rect.h };
  d -= rect.w;
  return { x: rect.x, y: rect.y + rect.h - d };
}

function samplePioneerCurve(
  u: number,
  vw: number,
  vh: number,
): { x: number; y: number } {
  const cx = vw * 0.5;
  const cy = vh * 0.45;
  const p0x = vw * 0.89;
  const p0y = vh * 0.85;
  const p1x = vw * 0.14;
  const p1y = vh * 0.22;
  const p2x = vw * 0.82;
  const p2y = vh * 0.69;

  const inv = 1 - u;
  const inv2 = inv * inv;
  const u2 = u * u;
  return {
    x:
      inv2 * inv * p0x +
      3 * inv2 * u * p1x +
      3 * inv * u2 * p2x +
      u2 * u * cx,
    y:
      inv2 * inv * p0y +
      3 * inv2 * u * p1y +
      3 * inv * u2 * p2y +
      u2 * u * cy,
  };
}

/**
 * Sequential 30s monochrome cursor-swarm engine (0.6x proportional pacing):
 * 0-9s: Black void -> 1 pioneer cursor -> 3,600 white pointers multiply
 * 8.7-18.3s: Letters ONLY ("HOLOFORGE" + small "by-Arnavvv" right underneath) in dark solitude
 * 18.3-26.7s: Routing wires radiate outward & 950 pointers go create scattered wireframe surroundings
 * 26.7-30.0s: Unified illumination fill -> radial dispersion into 3D viewport
 */
export function CursorSwarmCanvas({ reducedMotion }: CursorSwarmCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) {
      return;
    }

    let cancelled = false;
    let rafId = 0;

    const initAndRun = async (): Promise<void> => {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((r) => window.setTimeout(r, 600)),
        ]);
      } catch {
        // Fallback smoothly if fonts timeout
      }
      if (cancelled) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);

      const sprites = buildCursorSprites(dpr);
      const rand = mulberry32(0x50000002);

      const titleSize = Math.round(Math.min(vw * 0.084, 92));
      const titleCenterY = vh * 0.43;

      const hallmarkSize = Math.round(Math.min(Math.max(18, vw * 0.019), 26));
      const hallmarkCenterY = titleCenterY + Math.round(titleSize * 0.62) + 12;

      const titlePoints = sampleFontPoints(
        vw,
        vh,
        "HOLOFORGE",
        `800 ${titleSize}px "Syne", "Space Grotesk", sans-serif`,
        vw * 0.5,
        titleCenterY,
        TITLE_COUNT,
        rand,
        1,
      );

      // Supersampled 2x rasterization so thin compact "by-Arnavvv" strokes stay sharp!
      const hallmarkPoints = sampleFontPoints(
        vw,
        vh,
        "by-Arnavvv",
        `italic 400 ${hallmarkSize * 2}px "Instrument Serif", Georgia, serif`,
        vw * 0.5,
        hallmarkCenterY,
        HALLMARK_COUNT,
        rand,
        2,
      );

      const scatteredRects = getScatteredSurroundingRects(vw, vh);
      const cx = vw * 0.5;
      const cy = vh * 0.45;

      const particles: SwarmParticle[] = [];
      const outerCount = TOTAL_CURSORS - TITLE_COUNT - HALLMARK_COUNT;

      // Cascade waves unfold 1.08s -> 8.94s
      const makeWaveBirth = (idx: number, total: number): number => {
        if (idx === 0) return 1.08;
        if (idx <= 3) return 4.56 + rand() * 0.3;
        if (idx <= 16) return 5.16 + rand() * 0.42;
        if (idx <= 64) return 5.88 + rand() * 0.54;
        if (idx <= 256) return 6.66 + rand() * 0.66;
        if (idx <= 1024) return 7.44 + rand() * 0.72;
        return 8.16 + (idx / total) * 0.78;
      };

      for (let i = 0; i < TOTAL_CURSORS; i += 1) {
        const isTitle = i < TITLE_COUNT;
        const isHallmark = !isTitle && i < TITLE_COUNT + HALLMARK_COUNT;
        const role: 0 | 1 | 2 = isTitle ? 0 : isHallmark ? 1 : 2;

        let tx = cx;
        let ty = cy;
        let lockSec = 10.8;
        let rectIdx = 0;
        let pT = 0;

        if (role === 0) {
          const pt = titlePoints[i % titlePoints.length];
          tx = pt.x;
          ty = pt.y;
          // Phase 3A: Forge HOLOFORGE left-to-right across 8.7s -> 14.64s
          lockSec = 8.7 + pt.xNorm * 5.28 + rand() * 0.66;
        } else if (role === 1) {
          const si = (i - TITLE_COUNT) % hallmarkPoints.length;
          const pt = hallmarkPoints[si];
          tx = pt.x;
          ty = pt.y;
          // Phase 3B: Small "by-Arnavvv" below finishes across 13.68s -> 17.22s
          lockSec = 13.68 + pt.xNorm * 3.12 + rand() * 0.42;
        } else {
          const ci = i - TITLE_COUNT - HALLMARK_COUNT;
          rectIdx = ci % scatteredRects.length;
          pT = ci / outerCount + rand() * 0.14;
          const onRect = pointOnRectPerimeter(scatteredRects[rectIdx], pT);
          tx = onRect.x;
          ty = onRect.y;
          // Phase 4: Outer cursors ONLY depart toward surroundings AFTER alphabets finish (`t >= 18.36s`)!
          lockSec = 18.36 + rectIdx * 0.48 + rand() * 1.32;
        }

        const birthSec = makeWaveBirth(i, TOTAL_CURSORS);
        const startTheta = rand() * Math.PI * 2;
        const startDist = birthSec < 5.1 ? 5 : 20 + rand() * 120;

        const microScale =
          i === 0
            ? 0.85
            : role === 1
              ? 0.14 + rand() * 0.06
              : role === 2
                ? 0.24 + rand() * 0.1
                : 0.17 + rand() * 0.1;

        particles.push({
          x: i === 0 ? vw * 0.89 : cx + Math.cos(startTheta) * startDist,
          y: i === 0 ? vh * 0.85 : cy + Math.sin(startTheta) * startDist,
          vx: Math.cos(startTheta) * (60 + rand() * 140),
          vy: Math.sin(startTheta) * (60 + rand() * 140),
          tx,
          ty,
          role,
          birthSec,
          lockSec,
          scale: microScale,
          spriteIdx: i === 0 ? 0 : Math.floor(rand() * sprites.length),
          angle: 0,
          orbitPhase: rand() * Math.PI * 2,
          orbitSpeed: (rand() > 0.5 ? 1 : -1) * (0.26 + rand() * 0.34),
          rectIdx,
          perimeterT: pT,
        });
      }

      const ribbonHistory = new Float32Array(
        RIBBON_TRAIL_COUNT * TRAIL_POINTS * 2,
      );
      const ribbonFilled = new Uint8Array(RIBBON_TRAIL_COUNT);
      const pioneerBreadcrumb: Array<{ x: number; y: number }> = [];

      const waves: Shockwave[] = [
        {
          x: cx,
          y: cy,
          startSec: 4.32,
          durationSec: 2.28,
          maxRadius: Math.min(vw, vh) * 0.45,
          opacity: 0.62,
        },
        {
          x: cx,
          y: cy,
          startSec: 5.4,
          durationSec: 2.52,
          maxRadius: Math.min(vw, vh) * 0.64,
          opacity: 0.38,
        },
        {
          x: cx,
          y: cy,
          startSec: 18.24,
          durationSec: 2.04,
          maxRadius: Math.min(vw, vh) * 0.86,
          opacity: 0.44,
        },
        {
          x: cx,
          y: cy,
          startSec: 26.64,
          durationSec: 1.92,
          maxRadius: Math.min(vw, vh) * 0.96,
          opacity: 0.36,
        },
      ];

      let lastTs = performance.now();
      const startTs = lastTs;
      let trailTick = 0;

      const frame = (now: number): void => {
        if (cancelled) return;
        const dt = Math.min(0.04, Math.max(0.004, (now - lastTs) / 1000));
        lastTs = now;
        const tSec = (now - startTs) / 1000;
        trailTick += 1;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, vw, vh);

        // 1. Pioneer S-curve path line (`1.08s -> 13.2s`)
        if (tSec >= 1.08 && tSec < 13.2 && pioneerBreadcrumb.length > 1) {
          const pathAlpha =
            tSec < 9.0 ? 0.36 : Math.max(0, 0.36 * (1 - (tSec - 9.0) / 4.2));
          if (pathAlpha > 0.01) {
            ctx.beginPath();
            ctx.moveTo(pioneerBreadcrumb[0].x, pioneerBreadcrumb[0].y);
            for (let k = 1; k < pioneerBreadcrumb.length; k += 1) {
              ctx.lineTo(pioneerBreadcrumb[k].x, pioneerBreadcrumb[k].y);
            }
            ctx.strokeStyle = `rgba(255, 255, 255, ${pathAlpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        // 2. Phase 4 (`t >= 18.18s`): Dashed trace wires shoot outward ONLY AFTER alphabets finish!
        if (vw >= 768 && tSec >= 18.18) {
          const webIn = Math.min(1, (tSec - 18.18) / 1.68);
          const webOut = tSec > 28.8 ? Math.max(0, 1 - (tSec - 28.8) / 1.08) : 1;
          const webAlpha = webIn * webOut;
          if (webAlpha > 0.01) {
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${(webAlpha * 0.16).toFixed(3)})`;
            ctx.lineWidth = 0.75;
            ctx.setLineDash([3, 7]);
            ctx.lineDashOffset = -tSec * 16;

            for (let rIdx = 0; rIdx < scatteredRects.length; rIdx += 1) {
              const r = scatteredRects[rIdx];
              const rx = r.x + r.w * 0.5;
              const ry = r.y + r.h * 0.5;
              const midX = (cx + rx) * 0.5 + (rIdx % 2 === 0 ? -54 : 54);
              const midY = (cy + ry) * 0.5 + (rIdx % 2 === 0 ? 34 : -34);
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.quadraticCurveTo(midX, midY, rx, ry);
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // 3. Monochrome optical shockwaves (center bursts + 18.24s outward dispatch + 26.64s fill burst)
        for (let w = 0; w < waves.length; w += 1) {
          const wave = waves[w];
          if (tSec < wave.startSec || tSec > wave.startSec + wave.durationSec)
            continue;
          const p = (tSec - wave.startSec) / wave.durationSec;
          const eased = 1 - Math.pow(1 - p, 2.2);
          const radius = Math.max(2, eased * wave.maxRadius);
          ctx.beginPath();
          ctx.arc(wave.x, wave.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
          ctx.lineWidth = Math.max(0.45, (1 - p) * 1.4);
          ctx.globalAlpha = (1 - p) * wave.opacity;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        const isReleasing = tSec > 29.01;

        // 4. Monochrome triangulation constellation threads during cascade (`4.8s -> 13.2s`)
        if (tSec >= 4.8 && tSec <= 13.2) {
          const linkAlpha =
            tSec < 6.9
              ? (tSec - 4.8) / 2.1
              : Math.max(0, 1 - (tSec - 10.5) / 2.7);
          if (linkAlpha > 0.01) {
            ctx.strokeStyle = `rgba(255, 255, 255, ${(linkAlpha * 0.1).toFixed(3)})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            for (let a = 0; a < 48; a += 1) {
              const pA = particles[a];
              const pB = particles[(a + 9) % 48];
              if (tSec < pA.birthSec || tSec < pB.birthSec) continue;
              ctx.moveTo(pA.x, pA.y);
              ctx.lineTo(pB.x, pB.y);
            }
            ctx.stroke();
          }
        }

        // 5. Update Physics + Motion Lines + Draw 3,600 White Micro-Cursors
        for (let i = 0; i < TOTAL_CURSORS; i += 1) {
          const p = particles[i];
          if (tSec < p.birthSec) continue;

          const prevX = p.x;
          const prevY = p.y;

          if (i === 0 && tSec < 4.32) {
            const u = Math.min(1, Math.max(0, (tSec - 1.08) / 3.12));
            const ease =
              u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
            const pos = samplePioneerCurve(ease, vw, vh);
            p.x = pos.x;
            p.y = pos.y;
            p.angle = Math.atan2(p.y - prevY, p.x - prevX) + 0.45;
            if (trailTick % 2 === 0 && pioneerBreadcrumb.length < 320) {
              pioneerBreadcrumb.push({ x: p.x, y: p.y });
            }
          } else if (isReleasing) {
            const dx = p.x - cx;
            const dy = p.y - cy;
            const dist = Math.max(10, Math.hypot(dx, dy));
            p.vx += (dx / dist) * 900 * dt;
            p.vy += (dy / dist) * 900 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
          } else if (tSec < p.lockSec) {
            // Keep waiting outer pointers orbiting quietly near center halo until `t = 18.36s`
            const orbitTheta = p.orbitPhase + tSec * p.orbitSpeed * 1.4;
            const swirlRadius =
              p.role === 2
                ? Math.min(vw, vh) * (0.28 + (i % 15) * 0.012)
                : Math.min(vw, vh) * (0.14 + (i % 25) * 0.011);
            const goalX = cx + Math.cos(orbitTheta) * swirlRadius;
            const goalY = cy + Math.sin(orbitTheta) * swirlRadius * 0.54;
            p.vx += (goalX - p.x) * 2.4 * dt;
            p.vy += (goalY - p.y) * 2.4 * dt;
            p.vx *= 0.93;
            p.vy *= 0.93;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle = Math.atan2(p.vy, p.vx) * 0.2;
          } else if (p.role === 2 && vw >= 768) {
            // Post-18.36s: Fly out & circle smoothly around the scattered surrounding frames
            p.perimeterT += dt * 0.065;
            const targetPt = pointOnRectPerimeter(
              scatteredRects[p.rectIdx],
              p.perimeterT,
            );
            p.vx += (targetPt.x - p.x) * 9.8 * dt;
            p.vy += (targetPt.y - p.y) * 9.8 * dt;
            p.vx *= 0.8;
            p.vy *= 0.8;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle *= 0.85;
          } else {
            // Lock tightly onto HOLOFORGE and compact by-Arnavvv
            const lockElapsed = tSec - p.lockSec;
            const springStiff = Math.min(24, 5.2 + lockElapsed * 7.5);
            const microDriftX = Math.sin(tSec * 1.4 + i * 0.7) * 0.45;
            const microDriftY = Math.cos(tSec * 1.3 + i * 0.9) * 0.45;
            p.vx += (p.tx + microDriftX - p.x) * springStiff * dt;
            p.vy += (p.ty + microDriftY - p.y) * springStiff * dt;
            p.vx *= 0.77;
            p.vy *= 0.77;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle *= 0.84;
          }

          if (p.role === 2 && vw < 768) continue;

          if (i < RIBBON_TRAIL_COUNT && trailTick % 2 === 0) {
            const base = i * TRAIL_POINTS * 2;
            const filled = ribbonFilled[i];
            if (filled < TRAIL_POINTS) {
              ribbonHistory[base + filled * 2] = p.x;
              ribbonHistory[base + filled * 2 + 1] = p.y;
              ribbonFilled[i] = filled + 1;
            } else {
              ribbonHistory.copyWithin(base, base + 2, base + TRAIL_POINTS * 2);
              ribbonHistory[base + (TRAIL_POINTS - 1) * 2] = p.x;
              ribbonHistory[base + (TRAIL_POINTS - 1) * 2 + 1] = p.y;
            }
          }

          const alphaFadeIn = Math.min(1, (tSec - p.birthSec) / 0.33);
          const alphaRelease = isReleasing
            ? Math.max(0, 1 - (tSec - 29.01) / 0.87)
            : 1;
          const alpha = alphaFadeIn * alphaRelease;
          if (alpha <= 0.02) continue;

          if (i < RIBBON_TRAIL_COUNT && ribbonFilled[i] > 2) {
            const base = i * TRAIL_POINTS * 2;
            const len = ribbonFilled[i];
            const firstX = ribbonHistory[base];
            const firstY = ribbonHistory[base + 1];
            const spanDist = Math.hypot(p.x - firstX, p.y - firstY);

            if (spanDist > 5) {
              ctx.beginPath();
              ctx.moveTo(firstX, firstY);
              for (let k = 1; k < len; k += 1) {
                ctx.lineTo(
                  ribbonHistory[base + k * 2],
                  ribbonHistory[base + k * 2 + 1],
                );
              }
              ctx.strokeStyle = `rgba(255, 255, 255, ${(0.18 * alpha).toFixed(3)})`;
              ctx.lineWidth = Math.max(0.4, p.scale * 1.4);
              ctx.stroke();
            }
          } else {
            const speed = Math.hypot(p.vx, p.vy);
            if (speed > 35) {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - p.vx * 0.065, p.y - p.vy * 0.065);
              ctx.strokeStyle = `rgba(255, 255, 255, ${(
                Math.min(0.24, speed / 780) * alpha
              ).toFixed(3)})`;
              ctx.lineWidth = 0.5;
              ctx.stroke();
            }
          }

          const activeScale =
            i === 0 && tSec > 4.68
              ? Math.max(0.26, 0.85 - (tSec - 4.68) * 0.42)
              : p.scale;

          const sprite = sprites[p.spriteIdx];
          const w = 13 * activeScale;
          const h = 16 * activeScale;

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          if (Math.abs(p.angle) > 0.01) {
            ctx.rotate(p.angle);
          }
          ctx.drawImage(sprite, -1.6 * activeScale, -1.2 * activeScale, w, h);
          ctx.restore();
        }

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);
    };

    void initAndRun();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      data-swarm-count={TOTAL_CURSORS}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full"
    />
  );
}
