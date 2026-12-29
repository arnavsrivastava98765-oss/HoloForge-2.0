import type { BufferGeometry } from "three";

const EX = new Int8Array([0, 1, 0, -1, 0, 1, -1, -1, 1]);
const EY = new Int8Array([0, 0, 1, 0, -1, 1, 1, -1, -1]);
const W = new Float32Array([
  4 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 9,
  1 / 36,
  1 / 36,
  1 / 36,
  1 / 36,
]);
const OPP = new Uint8Array([0, 3, 4, 1, 2, 7, 8, 5, 6]);

export interface ChordPressureSample {
  xc: number;
  cpUpper: number;
  cpLower: number;
}

export interface WakeSpectrum {
  peakHz: number;
  strouhal: number;
  rmsAmplitude: number;
  bins: Float32Array;
}

/**
 * Real-time 2D D2Q9 Lattice Boltzmann Method (LBM) CFD solver running on a
 * pre-allocated zero-GC typed array grid (default 96x40).
 * Projects a live 2D airfoil silhouette directly from any sculpted 3D wing mesh.
 */
export class LbmSolver {
  public readonly nx: number;
  public readonly ny: number;
  public readonly mask: Uint8Array;
  public readonly ux: Float32Array;
  public readonly uy: Float32Array;
  public readonly rho: Float32Array;
  public readonly curl: Float32Array;

  private readonly f: Float32Array;
  private readonly fNext: Float32Array;
  private readonly probeHistory: Float32Array;
  private probeCursor = 0;
  private probeX: number;
  private probeY: number;

  public uInlet = 0.085;
  public omega = 1.72;
  public totalSteps = 0;
  private obstacleCharHeight = 8;

  public constructor(nx = 96, ny = 40) {
    this.nx = nx;
    this.ny = ny;
    const n = nx * ny;
    this.mask = new Uint8Array(n);
    this.ux = new Float32Array(n);
    this.uy = new Float32Array(n);
    this.rho = new Float32Array(n);
    this.curl = new Float32Array(n);
    this.f = new Float32Array(n * 9);
    this.fNext = new Float32Array(n * 9);
    this.probeHistory = new Float32Array(64);
    this.probeX = Math.floor(nx * 0.68);
    this.probeY = Math.floor(ny * 0.5);

    this.setDefaultAirfoilMask(4);
    this.resetFlow();
  }

  public setProbe(normX: number, normY: number): void {
    this.probeX = Math.max(2, Math.min(this.nx - 3, Math.round(normX * (this.nx - 1))));
    this.probeY = Math.max(2, Math.min(this.ny - 3, Math.round(normY * (this.ny - 1))));
    this.probeHistory.fill(0);
    this.probeCursor = 0;
  }

  public getProbeNormalized(): { x: number; y: number } {
    return { x: this.probeX / (this.nx - 1), y: this.probeY / (this.ny - 1) };
  }

  public setFlowParams(speedKmh: number, drsOpen = false): void {
    const norm = Math.max(0, Math.min(1, (speedKmh - 20) / 280));
    this.uInlet = 0.055 + norm * 0.068 + (drsOpen ? 0.008 : 0);
    // Keep BGK omega strictly inside stable numerical regime [1.15 .. 1.84]
    this.omega = Math.min(1.84, Math.max(1.15, 1.56 + norm * 0.25));
  }

  public setDefaultAirfoilMask(aoaDeg: number): void {
    this.mask.fill(0);
    const cx = this.nx * 0.3;
    const cy = this.ny * 0.5;
    const chord = this.nx * 0.28;
    const aoaRad = (aoaDeg * Math.PI) / 180;
    const ca = Math.cos(aoaRad);
    const sa = Math.sin(aoaRad);
    let minY = this.ny;
    let maxY = 0;

    for (let y = 1; y < this.ny - 1; y += 1) {
      for (let x = 1; x < this.nx - 1; x += 1) {
        const dx = x - cx;
        const dy = y - cy;
        const lx = dx * ca + dy * sa + chord * 0.35;
        const ly = -dx * sa + dy * ca;
        const xc = lx / chord;
        if (xc >= 0 && xc <= 1) {
          const yt =
            0.14 *
            chord *
            (0.2969 * Math.sqrt(xc) -
              0.126 * xc -
              0.3516 * xc * xc +
              0.2843 * xc * xc * xc -
              0.1015 * xc * xc * xc * xc);
          const yc = 0.04 * chord * Math.sin(Math.PI * xc);
          if (Math.abs(ly - yc) <= yt) {
            this.mask[y * this.nx + x] = 1;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
    this.obstacleCharHeight = Math.max(3, maxY - minY + 1);
  }

  /** Projects live centerline cross-section vertices of a 3D sculpted mesh into the LBM grid. */
  public updateMaskFromGeometry(geometry: BufferGeometry, aoaDeg: number): void {
    const pos = geometry.getAttribute("position");
    if (!pos || pos.count === 0) {
      this.setDefaultAirfoilMask(aoaDeg);
      return;
    }

    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) {
      this.setDefaultAirfoilMask(aoaDeg);
      return;
    }

    const spanX = Math.max(0.2, box.max.x - box.min.x);
    const spanY = Math.max(0.1, box.max.y - box.min.y);
    const spanZ = Math.max(0.1, box.max.z - box.min.z);
    const midX = (box.min.x + box.max.x) * 0.5;
    const midY = (box.min.y + box.max.y) * 0.5;
    const midZ = (box.min.z + box.max.z) * 0.5;
    const sliceBand = Math.max(0.08, spanZ * 0.14);

    // Collect centerline upper/lower envelope per X bin
    const bins = 40;
    const yMinBin = new Float32Array(bins).fill(Infinity);
    const yMaxBin = new Float32Array(bins).fill(-Infinity);
    let hits = 0;

    for (let i = 0; i < pos.count; i += 1) {
      const z = pos.getZ(i);
      if (Math.abs(z - midZ) > sliceBand) continue;
      const x = pos.getX(i);
      const y = pos.getY(i);
      const normX = (x - box.min.x) / spanX;
      const b = Math.max(0, Math.min(bins - 1, Math.floor(normX * bins)));
      if (y < yMinBin[b]) yMinBin[b] = y;
      if (y > yMaxBin[b]) yMaxBin[b] = y;
      hits += 1;
    }

    if (hits < 12) {
      this.setDefaultAirfoilMask(aoaDeg);
      return;
    }

    this.mask.fill(0);
    const cx = this.nx * 0.3;
    const cy = this.ny * 0.5;
    const drawScale = (this.nx * 0.3) / spanX;
    const vertScale = Math.min(drawScale, (this.ny * 0.42) / spanY);
    const aoaRad = (aoaDeg * Math.PI) / 180;
    const ca = Math.cos(-aoaRad);
    const sa = Math.sin(-aoaRad);

    let minCellY = this.ny;
    let maxCellY = 0;

    for (let b = 0; b < bins; b += 1) {
      if (!Number.isFinite(yMinBin[b]) || !Number.isFinite(yMaxBin[b])) continue;
      const xLocal = (box.min.x + ((b + 0.5) / bins) * spanX) - midX;
      const steps = 10;
      for (let s = 0; s <= steps; s += 1) {
        const yLocal = yMinBin[b] + ((yMaxBin[b] - yMinBin[b]) * s) / steps - midY;
        const gx = Math.round(cx + (xLocal * ca - yLocal * sa) * drawScale);
        const gy = Math.round(cy + (xLocal * sa + yLocal * ca) * vertScale);
        if (gx >= 2 && gx < this.nx - 2 && gy >= 2 && gy < this.ny - 2) {
          this.mask[gy * this.nx + gx] = 1;
          // Ensure solid 2-cell barrier so bounce-back stays watertight
          if (gx + 1 < this.nx - 2) this.mask[gy * this.nx + gx + 1] = 1;
          if (gy < minCellY) minCellY = gy;
          if (gy > maxCellY) maxCellY = gy;
        }
      }
    }

    this.obstacleCharHeight = Math.max(3, maxCellY - minCellY + 1);
  }

  public resetFlow(): void {
    const n = this.nx * this.ny;
    const u0 = this.uInlet;
    const usq = 1.5 * u0 * u0;
    for (let i = 0; i < n; i += 1) {
      this.rho[i] = 1;
      this.ux[i] = this.mask[i] ? 0 : u0;
      this.uy[i] = 0;
      this.curl[i] = 0;
      const base = i * 9;
      for (let k = 0; k < 9; k += 1) {
        const cu = 3 * EX[k] * u0;
        const feq = W[k] * (1 + cu + 0.5 * cu * cu - usq);
        this.f[base + k] = feq;
        this.fNext[base + k] = feq;
      }
    }
    this.probeHistory.fill(0);
    this.probeCursor = 0;
    this.totalSteps = 0;
  }

  public step(subSteps = 4): void {
    const { nx, ny, f, fNext, mask, ux, uy, rho, curl } = this;
    const omega = this.omega;
    const oneMinusOmega = 1 - omega;
    const u0 = this.uInlet;
    const u0Sq = 1.5 * u0 * u0;

    for (let iter = 0; iter < subSteps; iter += 1) {
      // 1. Macroscopic + BGK Collide + Stream (pull-free push into fNext)
      for (let y = 0; y < ny; y += 1) {
        const row = y * nx;
        for (let x = 0; x < nx; x += 1) {
          const i = row + x;
          const base = i * 9;

          if (mask[i]) {
            ux[i] = 0;
            uy[i] = 0;
            rho[i] = 1;
            for (let k = 0; k < 9; k += 1) {
              const nxPos = x + EX[k];
              const nyPos = y + EY[k];
              if (nxPos >= 0 && nxPos < nx && nyPos >= 0 && nyPos < ny) {
                fNext[(nyPos * nx + nxPos) * 9 + k] = f[base + OPP[k]];
              }
            }
            continue;
          }

          let r = 0;
          let mx = 0;
          let my = 0;
          for (let k = 0; k < 9; k += 1) {
            const fk = f[base + k];
            r += fk;
            mx += fk * EX[k];
            my += fk * EY[k];
          }
          if (r < 0.25 || !Number.isFinite(r)) r = 1;
          let vx = mx / r;
          let vy = my / r;
          // Mild velocity clamp prevents blow-ups at extreme AoA
          const vMag = Math.hypot(vx, vy);
          if (vMag > 0.24) {
            const s = 0.24 / vMag;
            vx *= s;
            vy *= s;
          }
          rho[i] = r;
          ux[i] = vx;
          uy[i] = vy;

          const vSq = 1.5 * (vx * vx + vy * vy);
          for (let k = 0; k < 9; k += 1) {
            const cu = 3 * (EX[k] * vx + EY[k] * vy);
            const feq = r * W[k] * (1 + cu + 0.5 * cu * cu - vSq);
            const post = oneMinusOmega * f[base + k] + omega * feq;
            const nxPos = x + EX[k];
            const nyPos = y + EY[k];
            if (nxPos >= 0 && nxPos < nx && nyPos >= 0 && nyPos < ny) {
              fNext[(nyPos * nx + nxPos) * 9 + k] = post;
            }
          }
        }
      }

      // 2. Left inlet equilibrium + Right zero-gradient outlet + top/bottom slip walls
      for (let y = 0; y < ny; y += 1) {
        const leftIdx = y * nx;
        const leftBase = leftIdx * 9;
        // Subtle sinusoidal perturbation encourages realistic Kármán vortex shedding
        const inletPerturb = 1 + 0.015 * Math.sin((y / ny) * Math.PI * 2 + this.totalSteps * 0.08);
        const ui = u0 * inletPerturb;
        const uisq = 1.5 * ui * ui;
        for (let k = 0; k < 9; k += 1) {
          const cu = 3 * EX[k] * ui;
          fNext[leftBase + k] = W[k] * (1 + cu + 0.5 * cu * cu - uisq);
        }

        const rightIdx = y * nx + (nx - 1);
        const prevIdx = rightIdx - 1;
        const rBase = rightIdx * 9;
        const pBase = prevIdx * 9;
        for (let k = 0; k < 9; k += 1) {
          fNext[rBase + k] = fNext[pBase + k];
        }
      }

      for (let x = 0; x < nx; x += 1) {
        const topBase = x * 9;
        const botBase = ((ny - 1) * nx + x) * 9;
        for (let k = 0; k < 9; k += 1) {
          const cu = 3 * EX[k] * u0;
          const feq = W[k] * (1 + cu + 0.5 * cu * cu - u0Sq);
          fNext[topBase + k] = feq;
          fNext[botBase + k] = feq;
        }
      }

      // Copy back (fast typed-array swap)
      f.set(fNext);
      this.totalSteps += 1;
    }

    // 3. Compute vorticity curl ω = ∂uy/∂x − ∂ux/∂y for crisp CFD visualization
    for (let y = 1; y < ny - 1; y += 1) {
      const row = y * nx;
      for (let x = 1; x < nx - 1; x += 1) {
        const i = row + x;
        curl[i] =
          (uy[i + 1] - uy[i - 1]) * 0.5 - (ux[i + nx] - ux[i - nx]) * 0.5;
      }
    }

    // 4. Sample virtual wake pressure probe for FFT shedding spectrum
    const pi = this.probeY * nx + this.probeX;
    this.probeHistory[this.probeCursor] = rho[pi] - 1;
    this.probeCursor = (this.probeCursor + 1) % this.probeHistory.length;
  }

  public getTotalDensity(): number {
    let sum = 0;
    for (let i = 0; i < this.rho.length; i += 1) {
      if (!this.mask[i]) sum += this.rho[i];
    }
    return sum;
  }

  /** Lightweight 64-sample DFT returning wake acoustic spectrum & Strouhal number. */
  public getWakeSpectrum(): WakeSpectrum {
    const N = this.probeHistory.length;
    const binCount = 24;
    const bins = new Float32Array(binCount);
    let mean = 0;
    for (let i = 0; i < N; i += 1) mean += this.probeHistory[i];
    mean /= N;

    let energy = 0;
    let peakMag = 0;
    let peakBin = 1;

    for (let k = 1; k <= binCount; k += 1) {
      let re = 0;
      let im = 0;
      for (let n = 0; n < N; n += 1) {
        const sample = this.probeHistory[(this.probeCursor + n) % N] - mean;
        if (k === 1) energy += sample * sample;
        const angle = (2 * Math.PI * k * n) / N;
        re += sample * Math.cos(angle);
        im -= sample * Math.sin(angle);
      }
      const mag = Math.hypot(re, im) / N;
      bins[k - 1] = mag;
      if (mag > peakMag) {
        peakMag = mag;
        peakBin = k;
      }
    }

    const rms = Math.sqrt(energy / N);
    const freqLattice = peakBin / N;
    const strouhal = Math.min(0.6, Math.max(0, (freqLattice * this.obstacleCharHeight) / Math.max(0.01, this.uInlet)));
    // Map to intuitive display Hz proportional to 60Hz sampling steps
    const peakHz = Number((freqLattice * 120).toFixed(1));

    return {
      peakHz,
      strouhal: Number(strouhal.toFixed(3)),
      rmsAmplitude: rms,
      bins,
    };
  }
}

/**
 * Computes chordwise surface pressure coefficient Cp(x/c) from the live 3D wing geometry
 * using thin-airfoil + panel slope pressure estimation.
 */
export function computeChordPressureProfile(
  geometry: BufferGeometry,
  aoaDeg: number,
  drsOpen = false,
): ChordPressureSample[] {
  const bins = 24;
  const samples: ChordPressureSample[] = [];
  const aoaRad = (aoaDeg * Math.PI) / 180;
  const pos = geometry.getAttribute("position");
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;

  const upperY = new Float32Array(bins).fill(-Infinity);
  const lowerY = new Float32Array(bins).fill(Infinity);

  if (pos && box) {
    const spanX = Math.max(0.1, box.max.x - box.min.x);
    const midZ = (box.min.z + box.max.z) * 0.5;
    const band = Math.max(0.15, (box.max.z - box.min.z) * 0.25);
    for (let i = 0; i < pos.count; i += 1) {
      if (Math.abs(pos.getZ(i) - midZ) > band) continue;
      const xc = Math.max(0, Math.min(1, (pos.getX(i) - box.min.x) / spanX));
      const b = Math.min(bins - 1, Math.floor(xc * bins));
      const y = pos.getY(i);
      if (y > upperY[b]) upperY[b] = y;
      if (y < lowerY[b]) lowerY[b] = y;
    }
  }

  for (let i = 0; i < bins; i += 1) {
    const xc = i / (bins - 1);
    const slope =
      i > 0 && i < bins - 1 && Number.isFinite(upperY[i + 1]) && Number.isFinite(upperY[i - 1])
        ? (upperY[i + 1] - upperY[i - 1]) * 4.2
        : 0;
    const drsScale = drsOpen ? 0.62 : 1.0;
    const suctionPeak =
      Math.exp(-Math.pow((xc - 0.14) / 0.18, 2)) * (0.85 + Math.max(-0.4, aoaRad * 4.8)) * drsScale;
    const camberLift = Math.sin(Math.PI * Math.pow(xc, 0.72)) * (0.55 + aoaRad * 2.1) * drsScale;

    // Aerodynamic Cp sign convention: negative = suction (upper surface)
    const cpUpper = Number(Math.max(-2.6, Math.min(1.0, -(suctionPeak + camberLift * 0.55) + slope * 0.18 + (xc === 0 ? 0.9 : 0))).toFixed(3));
    const cpLower = Number(Math.max(-0.6, Math.min(1.0, 0.24 + camberLift * 0.42 + aoaRad * 1.15 - xc * 0.28)).toFixed(3));
    samples.push({ xc: Number(xc.toFixed(2)), cpUpper, cpLower });
  }

  return samples;
}
