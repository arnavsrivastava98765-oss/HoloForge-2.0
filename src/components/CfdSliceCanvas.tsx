import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { LbmSolver, WakeSpectrum } from "../engine/LbmSolver";

interface CfdSliceCanvasProps {
  solver: LbmSolver | null;
  active: boolean;
  speedKmh: number;
  aoaDeg: number;
  drsOpen: boolean;
  reynoldsLabel: string;
  machLabel: string;
}

/**
 * Compact live 2D D2Q9 Lattice Boltzmann vorticity/velocity visualization canvas
 * with clickable virtual wake acoustic probe and FFT shedding spectrum readout.
 */
export function CfdSliceCanvas({
  solver,
  active,
  speedKmh,
  aoaDeg,
  drsOpen,
  reynoldsLabel,
  machLabel,
}: CfdSliceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spectrum, setSpectrum] = useState<WakeSpectrum | null>(null);

  useEffect(() => {
    if (!solver) return;
    solver.setFlowParams(speedKmh, drsOpen);
  }, [solver, speedKmh, drsOpen]);

  useEffect(() => {
    if (!solver || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { nx, ny } = solver;
    const img = ctx.createImageData(nx, ny);
    let raf = 0;
    let frameCount = 0;

    const draw = (): void => {
      if (active) {
        solver.step(3);
      }

      const data = img.data;
      const { ux, uy, curl, mask } = solver;
      for (let i = 0; i < nx * ny; i += 1) {
        const p = i * 4;
        if (mask[i]) {
          // Crisp titanium solid airfoil cross-section
          data[p] = 228;
          data[p + 1] = 236;
          data[p + 2] = 248;
          data[p + 3] = 255;
          continue;
        }
        const speed = Math.min(1, Math.hypot(ux[i], uy[i]) / 0.16);
        const w = Math.max(-1, Math.min(1, curl[i] * 26));
        const pos = Math.max(0, w);
        const neg = Math.max(0, -w);

        // Obsidian bay aesthetic: slate speed field + warm amber / cool steel vortex curl
        data[p] = Math.min(255, Math.round(10 + speed * 42 + pos * 195 + neg * 22));
        data[p + 1] = Math.min(255, Math.round(13 + speed * 54 + pos * 118 + neg * 112));
        data[p + 2] = Math.min(255, Math.round(20 + speed * 78 + pos * 34 + neg * 175));
        data[p + 3] = 255;
      }

      ctx.putImageData(img, 0, 0);

      // Virtual wake probe marker
      const probe = solver.getProbeNormalized();
      ctx.strokeStyle = "#e59a3c";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(probe.x * (nx - 1), probe.y * (ny - 1), 2.1, 0, Math.PI * 2);
      ctx.stroke();

      frameCount += 1;
      if (frameCount % 12 === 0 || !active) {
        setSpectrum(solver.getWakeSpectrum());
      }

      if (active) {
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [solver, active, aoaDeg]);

  const handleClickProbe = (e: MouseEvent<HTMLCanvasElement>): void => {
    if (!solver || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    solver.setProbe(nx, ny);
    setSpectrum(solver.getWakeSpectrum());
  };

  return (
    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#07090D] p-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono">
        <span className="uppercase tracking-[0.1em] text-[#9AA6B8]">
          D2Q9 LBM CFD
        </span>
        <span className="text-[#E59A3C] tabular-nums">
          {reynoldsLabel} · {machLabel}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={solver?.nx ?? 96}
        height={solver?.ny ?? 40}
        onClick={handleClickProbe}
        title="Click anywhere in wake to move virtual acoustic pressure probe"
        className="h-[92px] w-full cursor-crosshair rounded-lg border border-white/[0.08]"
        style={{ imageRendering: "auto" }}
      />

      <div className="flex items-center justify-between gap-2 font-mono text-[9.5px] text-[#8A97AA] tabular-nums">
        <span>
          Probe St{" "}
          <span className="text-[#DCE6F2]">
            {spectrum ? spectrum.strouhal.toFixed(3) : "0.000"}
          </span>
        </span>
        <span>
          Tone{" "}
          <span className="text-[#E59A3C]">
            {spectrum ? `${spectrum.peakHz.toFixed(1)} Hz` : "0.0 Hz"}
          </span>
        </span>
        <div className="flex h-3.5 items-end gap-px" aria-label="Wake FFT spectrum">
          {(spectrum ? Array.from(spectrum.bins.slice(0, 12)) : []).map((v, idx) => (
            <span
              key={idx}
              className="w-1 rounded-t-sm bg-[#E59A3C]/75"
              style={{ height: `${Math.max(12, Math.min(100, Math.round(v * 26000)))}%` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
