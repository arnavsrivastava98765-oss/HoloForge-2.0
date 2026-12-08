import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { motion, useReducedMotion } from "motion/react";
import { CursorSwarmCanvas } from "./CursorSwarmCanvas";
import { PerimeterComputerHud } from "./PerimeterComputerHud";

interface CinematicIntroProps {
  onComplete: (skipped?: boolean) => void;
}

const STUDIO_CALM_EASE = [0.22, 1, 0.36, 1] as const;
const TOTAL_INTRO_MS = 30000;

/**
 * 30-second sequential monochrome atelier showcase (exact 0.6x proportional pacing):
 * Phase 1-3 (0-18.3s): Pure black space -> lone cursor -> 3,600 pointers forge HOLOFORGE + compact "by-Arnavvv"
 * Phase 4 (18.3-26.7s): Outward trace wires & 950 pointers build hollow wireframe computer surroundings
 * Phase 5 (26.7-30.0s): Unified illumination fill -> dispersion -> release into Screen 2 3D viewport
 */
export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [vp, setVp] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1440,
    h: typeof window !== "undefined" ? window.innerHeight : 900,
  }));
  const [progressPct, setProgressPct] = useState(prefersReduced ? 100 : 0);
  const [elapsedSec, setElapsedSec] = useState(prefersReduced ? 30 : 0);
  const [skippedExit, setSkippedExit] = useState(false);

  const triggerFinish = (skipped = false): void => {
    if (completedRef.current) {
      return;
    }
    completedRef.current = true;
    setProgressPct(100);
    setElapsedSec(30);

    if (skipped) {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setSkippedExit(true);
      window.setTimeout(() => {
        onCompleteRef.current(true);
      }, 0);
      return;
    }

    onCompleteRef.current(false);
  };

  useEffect(() => {
    const onResize = (): void => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      if (e.key === "Enter" || e.code === "NumpadEnter" || e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        triggerFinish(true);
      }
    };

    window.addEventListener("keydown", handleKey, { capture: true });
    return () => window.removeEventListener("keydown", handleKey, { capture: true });
  }, []);

  useEffect(() => {
    if (prefersReduced) {
      const t = window.setTimeout(() => triggerFinish(false), 950);
      return () => window.clearTimeout(t);
    }

    const startTime = performance.now();
    const fillSpan = TOTAL_INTRO_MS - 1080;
    let raf = 0;

    const tick = (now: number): void => {
      const elapsed = now - startTime;
      setElapsedSec(elapsed / 1000);
      const ratio = Math.min(1, elapsed / fillSpan);
      setProgressPct(Math.round(ratio * 100));
      if (elapsed < TOTAL_INTRO_MS && !completedRef.current) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);

    const finishTimer = window.setTimeout(() => triggerFinish(false), TOTAL_INTRO_MS);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
    };
  }, [prefersReduced]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const el = stageRef.current;
    if (!el) {
      return;
    }
    el.style.setProperty("--ix", `${e.clientX}px`);
    el.style.setProperty("--iy", `${e.clientY}px`);
  };

  return (
    <motion.section
      ref={stageRef}
      role="dialog"
      aria-label="HoloForge Opening Showcase"
      onClick={() => triggerFinish(true)}
      onPointerMove={handlePointerMove}
      data-cursor="intro"
      initial={{ clipPath: "inset(0% 0% 0% 0%)", opacity: 1 }}
      exit={
        prefersReduced || skippedExit
          ? { opacity: 0 }
          : { clipPath: "inset(50% 0% 50% 0%)", opacity: 0 }
      }
      transition={{
        duration: prefersReduced ? 0.18 : skippedExit ? 0.2 : 1.35,
        ease: [0.76, 0, 0.24, 1],
      }}
      className="fixed inset-0 z-50 overflow-hidden bg-black select-none"
    >
      {/* Pure black void with ultra-subtle neutral spotlight after lone pioneer click */}
      <motion.div
        initial={{ opacity: prefersReduced ? 1 : 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 2.7, delay: prefersReduced ? 0 : 5.1 }}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(560px circle at var(--ix, 50%) var(--iy, 45%), rgba(255, 255, 255, 0.045), rgba(10, 10, 12, 0.45) 52%, #000000 88%)",
        }}
      />
      <motion.div
        initial={{ opacity: prefersReduced ? 0.28 : 0 }}
        animate={{ opacity: 0.24 }}
        transition={{ duration: 2.4, delay: prefersReduced ? 0 : 18.48 }}
        className="pointer-events-none absolute inset-0 studio-dot-matrix"
      />
      <div className="pointer-events-none absolute inset-0 studio-grain" />

      {/* Scattered Monochrome Computer Surrounds (triggered AFTER alphabets finish at 18.3s) */}
      <PerimeterComputerHud
        vw={vp.w}
        vh={vp.h}
        reducedMotion={prefersReduced}
        progressPct={progressPct}
        elapsedSec={elapsedSec}
      />

      {/* High-DPI 3,600 Micro White-Cursor Swarm Engine */}
      <CursorSwarmCanvas reducedMotion={prefersReduced} />

      {/* Monochrome Light Fill Inside Completed Alphabets — waited cleanly until surroundings also finish (t = 26.7s) */}
      <div className="pointer-events-none fixed inset-0 z-30">
        {/* Upper Title: HOLOFORGE synced cleanly with Canvas (top: 43%) */}
        <div
          className="absolute inset-x-0 -translate-y-1/2 text-center"
          style={{ top: "43%" }}
        >
          <motion.h1
            aria-label="HOLOFORGE"
            initial={{
              opacity: prefersReduced ? 1 : 0,
              filter: prefersReduced ? "blur(0px)" : "blur(10px)",
            }}
            animate={{ opacity: 0.96, filter: "blur(0px)" }}
            transition={{
              duration: 1.32,
              delay: prefersReduced ? 0 : 26.7,
              ease: STUDIO_CALM_EASE,
            }}
            className="font-hero whitespace-nowrap font-extrabold leading-none tracking-normal text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-100 to-zinc-400 drop-shadow-[0_0_26px_rgba(255,255,255,0.18)]"
            style={{ fontSize: "clamp(36px, 8.4vw, 92px)" }}
          >
            HOLOFORGE
          </motion.h1>
        </div>

        {/* Compact Small Hallmark "by-Arnavvv" Tucked Directly Below HOLOFORGE */}
        <div
          className="absolute inset-x-0 -translate-y-1/2 flex justify-center text-center"
          style={{ top: "calc(43% + clamp(22px, 5.208vw, 57px) + 12px)" }}
        >
          <motion.div
            initial={{
              clipPath: prefersReduced
                ? "inset(0% 0% 0% 0%)"
                : "inset(0% 100% 0% 0%)",
              opacity: prefersReduced ? 1 : 0,
            }}
            animate={{
              clipPath: "inset(0% 0% 0% 0%)",
              opacity: 1,
            }}
            transition={{
              duration: 1.08,
              delay: prefersReduced ? 0 : 26.85,
              ease: [0.25, 0.08, 0.25, 1],
            }}
            className="relative whitespace-nowrap px-2 font-serif italic leading-none tracking-normal text-zinc-100 drop-shadow-[0_0_16px_rgba(255,255,255,0.22)]"
            style={{ fontSize: "clamp(18px, 1.9vw, 26px)" }}
          >
            by-Arnavvv
          </motion.div>
        </div>
      </div>
    </motion.section>
  );
}
