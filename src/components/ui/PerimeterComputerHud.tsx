import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { getScatteredSurroundingRects } from "./CursorSwarmCanvas";

interface PerimeterComputerHudProps {
  vw: number;
  vh: number;
  reducedMotion: boolean;
  progressPct: number;
  elapsedSec: number;
}

const STUDIO_EASE = [0.22, 1, 0.36, 1] as const;
const UNIFIED_FILL_SEC = 26.7;

const SHADER_CODE_LINES = [
  "float ndotv = dot(normal, view);",
  "float fresnel = pow(1. - ndotv, 2.2);",
  "float iso = fract(pos.y * 12.0);",
  "vec3 tone = mix(vec3(.08), vec3(1.), iso);",
  "gl_FragColor = vec4(tone, alpha);",
] as const;

const KERNEL_TASKS = [
  { label: 'loft("HOLOFORGE")', status: "WIRE", delayMs: 19200 },
  { label: 'hallmark("by-Arnavvv")', status: "WIRE", delayMs: 20640 },
  { label: "routes.dispatch(950)", status: "DONE", delayMs: 22080 },
  { label: "surface.illuminate()", status: "SYNC", delayMs: 23640 },
] as const;

const HEX_FRAMES = [
  ["0x7F3A", "0xA91C", "0xC04E"],
  ["0x81B2", "0xD40F", "0x3E7A"],
  ["0x54E1", "0x0F98", "0xB23D"],
] as const;

const EQUALIZER_WEIGHTS = [
  0.38, 0.72, 0.52, 0.88, 0.64, 0.8, 0.44, 0.85, 0.58, 0.7, 0.92, 0.5,
] as const;

/** Unfilled hollow wireframe panel backdrop that ONLY receives surface fill at `t = 26.7s`. */
function UnifiedPanelSurface({
  delay,
  reduced,
}: {
  delay: number;
  reduced: boolean;
}) {
  return (
    <>
      <motion.div
        data-hud-fill="surface"
        initial={{ opacity: reduced ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: 1.08,
          delay: reduced ? 0 : UNIFIED_FILL_SEC,
          ease: STUDIO_EASE,
        }}
        className="pointer-events-none absolute inset-0 rounded-[8px] bg-[#0a0a0e]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
      />
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <motion.rect
          x="0.5"
          y="0.5"
          width="calc(100% - 1px)"
          height="calc(100% - 1px)"
          rx="8"
          ry="8"
          fill="none"
          stroke="rgba(255, 255, 255, 0.24)"
          strokeWidth="1"
          initial={{ pathLength: reduced ? 1 : 0, opacity: reduced ? 1 : 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            duration: 1.32,
            delay: reduced ? 0 : delay,
            ease: STUDIO_EASE,
          }}
        />
      </svg>
    </>
  );
}

function SequentialTypedCode({
  lines,
  baseDelayMs,
  illuminated,
  reduced,
}: {
  lines: readonly string[];
  baseDelayMs: number;
  illuminated: boolean;
  reduced: boolean;
}) {
  const fullText = lines.join("\n");
  const [charCount, setCharCount] = useState(reduced ? fullText.length : 0);

  useEffect(() => {
    if (reduced) {
      setCharCount(fullText.length);
      return;
    }

    let iv: number | undefined;
    const startTimer = window.setTimeout(() => {
      let c = 0;
      iv = window.setInterval(() => {
        c += 1;
        if (c >= fullText.length) {
          setCharCount(fullText.length);
          if (iv) window.clearInterval(iv);
        } else {
          setCharCount(c);
        }
      }, 24);
    }, baseDelayMs);

    return () => {
      window.clearTimeout(startTimer);
      if (iv) window.clearInterval(iv);
    };
  }, [fullText, baseDelayMs, reduced]);

  const visibleSlice = fullText.slice(0, charCount).split("\n");

  return (
    <div className="relative z-10 space-y-0.5 font-mono text-[9px] xl:text-[9.5px] leading-[14px]">
      {lines.map((_, rowIdx) => {
        const lineText = visibleSlice[rowIdx] ?? "";
        const isActiveRow =
          rowIdx === visibleSlice.length - 1 && charCount < fullText.length;
        const isLastComplete =
          rowIdx === lines.length - 1 && charCount >= fullText.length;

        return (
          <div key={rowIdx} className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-3.5 text-right text-[8px] text-zinc-600 tabular-nums">
              {String(rowIdx + 1).padStart(2, "0")}
            </span>
            <span className="truncate">
              <span
                className={`transition-colors duration-1000 ${
                  illuminated ? "text-white" : "text-zinc-500"
                }`}
              >
                {lineText}
              </span>
              {(isActiveRow || isLastComplete) && (
                <span className="studio-cursor-blink ml-0.5 inline-block text-zinc-300">
                  █
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TaskLine({
  label,
  status,
  delayMs,
  illuminated,
  reduced,
}: {
  label: string;
  status: string;
  delayMs: number;
  illuminated: boolean;
  reduced: boolean;
}) {
  const [count, setCount] = useState(reduced ? label.length : 0);
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      setCount(label.length);
      return;
    }

    let iv: number | undefined;
    const t = window.setTimeout(() => {
      setVisible(true);
      let idx = 0;
      iv = window.setInterval(() => {
        idx += 1;
        if (idx >= label.length) {
          setCount(label.length);
          if (iv) window.clearInterval(iv);
        } else {
          setCount(idx);
        }
      }, 23);
    }, delayMs);

    return () => {
      window.clearTimeout(t);
      if (iv) window.clearInterval(iv);
    };
  }, [label, delayMs, reduced]);

  if (!visible) {
    return <div className="h-[14px]" />;
  }

  const done = count >= label.length;

  return (
    <div className="relative z-10 flex items-center justify-between gap-2 font-mono text-[9px] leading-[14px]">
      <span
        className={`truncate transition-colors duration-1000 ${
          illuminated ? "text-zinc-100" : "text-zinc-500"
        }`}
      >
        <span className="mr-1 text-zinc-600">&gt;</span>
        {label.slice(0, count)}
        {!done && <span className="studio-cursor-blink ml-0.5 text-zinc-300">█</span>}
      </span>
      <span
        className={`shrink-0 text-[8px] tracking-widest transition-all duration-700 ${
          done
            ? illuminated
              ? "text-white opacity-100"
              : "text-zinc-500 opacity-85"
            : "opacity-0"
        }`}
      >
        [{status}]
      </span>
    </div>
  );
}

/**
 * Pure monochrome scattered engineering modules:
 * 18.3s - 26.7s: Traced as hollow unfilled wireframes & skeleton outlines.
 * 26.7s+: Everything (letters + surrounds) fills cleanly with crisp alabaster/graphite light at once.
 */
export function PerimeterComputerHud({
  vw,
  vh,
  reducedMotion,
  progressPct,
  elapsedSec,
}: PerimeterComputerHudProps) {
  const [hexTick, setHexTick] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const iv = window.setInterval(() => {
      setHexTick((v) => (v + 1) % HEX_FRAMES.length);
    }, 260);
    return () => window.clearInterval(iv);
  }, [reducedMotion]);

  if (vw < 768) {
    return null;
  }

  const rects = getScatteredSurroundingRects(vw, vh);
  const clampedSec = Math.min(30, Math.floor(elapsedSec));
  const illuminated = reducedMotion || elapsedSec >= UNIFIED_FILL_SEC;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      {/* Top & Bottom Hairline Perimeter Rails */}
      <motion.div
        initial={{ opacity: reducedMotion ? 1 : 0, scaleX: reducedMotion ? 1 : 0.3 }}
        animate={{ opacity: 0.72, scaleX: 1 }}
        transition={{ duration: 1.2, delay: reducedMotion ? 0 : 18.36, ease: STUDIO_EASE }}
        className={`absolute top-2.5 inset-x-6 flex items-center justify-between border-b border-white/[0.08] pb-1 font-mono text-[8.5px] uppercase tracking-[0.26em] transition-colors duration-700 ${
          illuminated ? "text-zinc-300" : "text-zinc-600"
        }`}
      >
        <span className="flex items-center gap-1.5">
          <span
            className={`h-1 w-1 rounded-full transition-colors duration-700 ${
              illuminated ? "bg-white" : "bg-zinc-500"
            }`}
          />
          ATELIER // 3600 MICRO-CURSORS · MONOCHROME
        </span>
        <span className="hidden lg:inline">BY-ARNAVVV</span>
        <span className="tabular-nums">
          00:{String(clampedSec).padStart(2, "0")} / 00:30 · {progressPct}%
        </span>
      </motion.div>

      <motion.div
        initial={{ opacity: reducedMotion ? 1 : 0, scaleX: reducedMotion ? 1 : 0.3 }}
        animate={{ opacity: 0.68, scaleX: 1 }}
        transition={{ duration: 1.2, delay: reducedMotion ? 0 : 18.54, ease: STUDIO_EASE }}
        className={`absolute bottom-2.5 inset-x-6 flex items-center justify-between border-t border-white/[0.08] pt-1 font-mono text-[8.5px] uppercase tracking-[0.24em] transition-colors duration-700 ${
          illuminated ? "text-zinc-300" : "text-zinc-600"
        }`}
      >
        <span>SYNE + INSTRUMENT SERIF MONOCHROME</span>
        <span>ENTER OR CLICK TO SKIP</span>
      </motion.div>

      {/* Node 0: Staggered Upper-Left Monochrome Shader Code Editor (Wireframe -> Fill at 26.7s) */}
      <motion.div
        data-hud-node="0"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 18.66 }}
        style={{
          left: rects[0].x,
          top: rects[0].y,
          width: rects[0].w,
          height: rects[0].h,
        }}
        className="absolute rounded-[8px] px-3 py-2"
      >
        <UnifiedPanelSurface delay={18.66} reduced={reducedMotion} />
        <div
          className={`relative z-10 mb-1 flex items-center justify-between border-b border-white/[0.08] pb-1 font-mono text-[8px] uppercase tracking-[0.2em] transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          <span>SHADER // SOURCE</span>
          <span>60HZ</span>
        </div>
        <SequentialTypedCode
          lines={SHADER_CODE_LINES}
          baseDelayMs={19080}
          illuminated={illuminated}
          reduced={reducedMotion}
        />
      </motion.div>

      {/* Node 1: Upper-Center-Right Spec Chip */}
      <motion.div
        data-hud-node="1"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 18.96 }}
        style={{
          left: rects[1].x,
          top: rects[1].y,
          width: rects[1].w,
          height: rects[1].h,
        }}
        className="absolute flex flex-col justify-between rounded-[8px] px-3 py-2"
      >
        <UnifiedPanelSurface delay={18.96} reduced={reducedMotion} />
        <div
          className={`relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.2em] transition-colors duration-700 ${
            illuminated ? "text-zinc-100" : "text-zinc-500"
          }`}
        >
          <span>COMPUTE // NODES</span>
          <span>16/16</span>
        </div>
        <div
          className={`relative z-10 flex items-center justify-between font-mono text-[9px] tabular-nums transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          <span>32,256 TRIS</span>
          <span>READY</span>
        </div>
      </motion.div>

      {/* Node 2: Mid-Left Swarm & Aero Readout */}
      <motion.div
        data-hud-node="2"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 19.26 }}
        style={{
          left: rects[2].x,
          top: rects[2].y,
          width: rects[2].w,
          height: rects[2].h,
        }}
        className="absolute flex flex-col justify-between rounded-[8px] px-2.5 py-2"
      >
        <UnifiedPanelSurface delay={19.26} reduced={reducedMotion} />
        <div
          className={`relative z-10 border-b border-white/[0.08] pb-1 font-mono text-[8px] uppercase tracking-[0.18em] transition-colors duration-700 ${
            illuminated ? "text-zinc-200" : "text-zinc-500"
          }`}
        >
          SWARM // TRAILS
        </div>
        <div
          className={`relative z-10 font-mono text-[13px] font-semibold tabular-nums transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          3,600 PTRS
        </div>
        <div
          className={`relative z-10 font-mono text-[8px] tabular-nums transition-colors duration-700 ${
            illuminated ? "text-zinc-300" : "text-zinc-600"
          }`}
        >
          Cd 0.497 · L/D 3.89
        </div>
      </motion.div>

      {/* Node 3: Mid-Right Slender Vertical Spectrum (Hollow wireframe bars -> Filled white bars at 26.7s) */}
      <motion.div
        data-hud-node="3"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 19.56 }}
        style={{
          left: rects[3].x,
          top: rects[3].y,
          width: rects[3].w,
          height: rects[3].h,
        }}
        className="absolute flex flex-col justify-between rounded-[8px] px-3 py-2.5"
      >
        <UnifiedPanelSurface delay={19.56} reduced={reducedMotion} />
        <div
          className={`relative z-10 border-b border-white/[0.08] pb-1 font-mono text-[8px] uppercase tracking-[0.2em] transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          SPECTRUM // HZ
        </div>
        <div className="relative z-10 flex flex-1 items-end justify-between gap-1 py-2">
          {EQUALIZER_WEIGHTS.map((weight, idx) => (
            <div key={idx} className="flex h-full flex-1 flex-col justify-end">
              <motion.div
                initial={{ scaleY: 0.12 }}
                animate={
                  reducedMotion
                    ? { scaleY: weight * 0.6 }
                    : {
                        scaleY: [
                          weight * 0.28,
                          weight,
                          weight * 0.48,
                          weight * 0.88,
                          weight * 0.34,
                        ],
                      }
                }
                transition={{
                  repeat: reducedMotion ? 0 : Infinity,
                  duration: 1.8 + (idx % 4) * 0.25,
                  delay: reducedMotion ? 0 : 19.68 + idx * 0.036,
                  ease: "easeInOut",
                }}
                style={{ transformOrigin: "bottom" }}
                className={`relative h-full w-full rounded-t-[1.5px] border border-white/25 transition-all duration-700 ${
                  illuminated
                    ? "bg-gradient-to-t from-zinc-600/80 via-zinc-200/90 to-white border-white/60"
                    : "bg-transparent"
                }`}
              />
            </div>
          ))}
        </div>
        <div
          className={`relative z-10 flex items-center justify-between border-t border-white/[0.08] pt-1 font-mono text-[8px] tabular-nums transition-colors duration-700 ${
            illuminated ? "text-zinc-200" : "text-zinc-600"
          }`}
        >
          <span>FLOW</span>
          <span>{illuminated ? "ILLUMINATED" : "WIREFRAME"}</span>
        </div>
      </motion.div>

      {/* Node 4: Lower-Left Kernel Pipeline Log */}
      <motion.div
        data-hud-node="4"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 19.2 }}
        style={{
          left: rects[4].x,
          top: rects[4].y,
          width: rects[4].w,
          height: rects[4].h,
        }}
        className="absolute flex flex-col justify-between rounded-[8px] px-3 py-2"
      >
        <UnifiedPanelSurface delay={19.2} reduced={reducedMotion} />
        <div
          className={`relative z-10 border-b border-white/[0.08] pb-1 font-mono text-[8px] uppercase tracking-[0.2em] transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          KERNEL // PIPELINE
        </div>
        <div className="relative z-10 space-y-0.5 py-1">
          {KERNEL_TASKS.map((t) => (
            <TaskLine
              key={t.label}
              label={t.label}
              status={t.status}
              delayMs={t.delayMs}
              illuminated={illuminated}
              reduced={reducedMotion}
            />
          ))}
        </div>
      </motion.div>

      {/* Node 5: Bottom-Left-Center Compact Hex Chip */}
      <motion.div
        data-hud-node="5"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.78, delay: reducedMotion ? 0 : 20.04 }}
        style={{
          left: rects[5].x,
          top: rects[5].y,
          width: rects[5].w,
          height: rects[5].h,
        }}
        className="absolute flex items-center justify-between rounded-[8px] px-3 font-mono text-[8.5px] tracking-widest tabular-nums"
      >
        <UnifiedPanelSurface delay={20.04} reduced={reducedMotion} />
        {HEX_FRAMES[hexTick].map((cell, i) => (
          <span
            key={i}
            className={`relative z-10 transition-colors duration-700 ${
              illuminated
                ? i === 1
                  ? "text-white"
                  : "text-zinc-300"
                : "text-zinc-500"
            }`}
          >
            {cell}
          </span>
        ))}
        <span
          className={`relative z-10 transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-600"
          }`}
        >
          OK
        </span>
      </motion.div>

      {/* Node 6: Lower-Right Azimuth Compass & Airfoil Curve (Unfilled stroke until 26.7s) */}
      <motion.div
        data-hud-node="6"
        initial={{ opacity: reducedMotion ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.84, delay: reducedMotion ? 0 : 19.8 }}
        style={{
          left: rects[6].x,
          top: rects[6].y,
          width: rects[6].w,
          height: rects[6].h,
        }}
        className="absolute flex flex-col justify-between rounded-[8px] px-3 py-2"
      >
        <UnifiedPanelSurface delay={19.8} reduced={reducedMotion} />
        <div
          className={`relative z-10 flex items-center justify-between border-b border-white/[0.08] pb-1 font-mono text-[8px] uppercase tracking-[0.2em] transition-colors duration-700 ${
            illuminated ? "text-white" : "text-zinc-500"
          }`}
        >
          <span>AERO // NACA_2412</span>
          <span className="tabular-nums">+3.0°</span>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 py-1">
          <motion.svg
            viewBox="0 0 64 64"
            className="h-12 w-12 shrink-0"
            animate={reducedMotion ? undefined : { rotate: 360 }}
            transition={{ repeat: Infinity, duration: 24, ease: "linear" }}
          >
            <circle
              cx="32"
              cy="32"
              r="24"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
              strokeDasharray="6 4"
            />
            <circle
              cx="32"
              cy="32"
              r="14"
              fill="none"
              stroke={illuminated ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.25)"}
              strokeWidth="0.9"
            />
            <line
              x1="32"
              y1="4"
              x2="32"
              y2="14"
              stroke={illuminated ? "#ffffff" : "rgba(255,255,255,0.45)"}
              strokeWidth="1.1"
            />
            <line
              x1="32"
              y1="50"
              x2="32"
              y2="60"
              stroke={illuminated ? "#ffffff" : "rgba(255,255,255,0.45)"}
              strokeWidth="1.1"
            />
          </motion.svg>

          <svg viewBox="0 0 160 54" className="h-12 flex-1">
            {/* Airfoil contour remains transparent fill until t = 26.7s */}
            <motion.path
              d="M 10 34 C 34 8, 86 10, 150 32 C 98 42, 42 42, 10 34 Z"
              stroke={illuminated ? "#ffffff" : "rgba(255,255,255,0.42)"}
              strokeWidth="1.2"
              initial={{
                pathLength: reducedMotion ? 1 : 0,
                fill: reducedMotion ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0)",
              }}
              animate={{
                pathLength: 1,
                fill: illuminated ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0)",
              }}
              transition={{
                pathLength: {
                  duration: 3.48,
                  delay: reducedMotion ? 0 : 20.28,
                  ease: STUDIO_EASE,
                },
                fill: { duration: 0.84, ease: STUDIO_EASE },
              }}
            />
            <motion.path
              d="M 4 33 Q 78 24 156 32"
              fill="none"
              stroke={illuminated ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.22)"}
              strokeWidth="0.85"
              strokeDasharray="3 3"
              initial={{ pathLength: reducedMotion ? 1 : 0 }}
              animate={{ pathLength: 1 }}
              transition={{
                duration: 3.0,
                delay: reducedMotion ? 0 : 21.24,
                ease: STUDIO_EASE,
              }}
            />
          </svg>
        </div>

        <div
          className={`relative z-10 flex items-center justify-between border-t border-white/[0.08] pt-1 font-mono text-[8px] tabular-nums transition-colors duration-700 ${
            illuminated ? "text-zinc-200" : "text-zinc-600"
          }`}
        >
          <span>WIND TUNNEL</span>
          <span>{illuminated ? "CALIBRATED" : "PLOTTING"}</span>
        </div>
      </motion.div>
    </div>
  );
}
