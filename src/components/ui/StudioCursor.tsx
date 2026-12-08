import { useEffect, useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import type { InteractionMode, SculptTool } from "../../types";

interface StudioCursorProps {
  activeTool: SculptTool;
  brushRadius: number;
  interactionMode: InteractionMode;
  introActive: boolean;
}

type CursorZone = "default" | "interactive" | "viewport" | "intro";
type PressMode = "none" | "sculpt" | "orbit";

interface Ripple {
  id: number;
  x: number;
  y: number;
  accent: string;
}

const DESKTOP_FINE_QUERY = "(any-hover: hover) and (any-pointer: fine)";
const MAX_RIPPLES = 4;

export function StudioCursor({
  activeTool,
  brushRadius,
  interactionMode,
  introActive,
}: StudioCursorProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [finePointer, setFinePointer] = useState(false);
  const [visible, setVisible] = useState(false);
  const [zone, setZone] = useState<CursorZone>("default");
  const [pressMode, setPressMode] = useState<PressMode>("none");
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const enabled = finePointer && !prefersReduced && interactionMode === "mouse";

  const dotX = useMotionValue(-100);
  const dotY = useMotionValue(-100);

  const ringX = useSpring(dotX, { stiffness: 480, damping: 35, mass: 0.4 });
  const ringY = useSpring(dotY, { stiffness: 480, damping: 35, mass: 0.4 });
  const ringScale = useSpring(1, { stiffness: 480, damping: 32 });
  const ringRotate = useSpring(0, { stiffness: 320, damping: 28 });

  const coordRef = useRef<HTMLSpanElement | null>(null);
  const lastPosRef = useRef({ x: 0, y: 0, t: performance.now() });
  const zoneRef = useRef<CursorZone>("default");
  const pressRef = useRef<PressMode>("none");
  const rippleIdRef = useRef(0);
  const toolRef = useRef(activeTool);
  const radiusRef = useRef(brushRadius);
  const introRef = useRef(introActive);

  toolRef.current = activeTool;
  radiusRef.current = brushRadius;
  introRef.current = introActive;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia(DESKTOP_FINE_QUERY);
    const sync = (): void => setFinePointer(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (enabled) {
      html.setAttribute("data-studio-cursor", "active");
    } else {
      html.removeAttribute("data-studio-cursor");
    }
    return () => {
      html.removeAttribute("data-studio-cursor");
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let rafId = 0;

    const formatTag = (nx: number, ny: number): string => {
      const toolUpper = toolRef.current.toUpperCase();
      if (introRef.current || zoneRef.current === "intro") {
        return `init x=${nx.toFixed(2)} y=${ny.toFixed(2)}`;
      }
      if (pressRef.current === "orbit") {
        return "ORBIT";
      }
      if (pressRef.current === "sculpt") {
        return `${toolUpper} r=${radiusRef.current.toFixed(2)}`;
      }
      if (zoneRef.current === "viewport") {
        return `${toolUpper} r=${radiusRef.current.toFixed(2)}`;
      }
      return `${nx.toFixed(2)}, ${ny.toFixed(2)}`;
    };

    const detectZone = (target: EventTarget | null): CursorZone => {
      if (introRef.current) {
        return "intro";
      }
      if (!(target instanceof Element)) {
        return "default";
      }
      if (
        target.closest(
          'button, a, input, select, textarea, [role="button"], [data-cursor="interactive"]',
        )
      ) {
        return "interactive";
      }
      if (target.closest('[aria-label="HoloForge 3D Viewport"]')) {
        return "viewport";
      }
      return "default";
    };

    const onMove = (e: PointerEvent): void => {
      if (e.pointerType === "touch") {
        return;
      }
      const x = e.clientX;
      const y = e.clientY;
      dotX.set(x);
      dotY.set(y);
      setVisible(true);

      const nextZone = detectZone(e.target);
      if (nextZone !== zoneRef.current) {
        zoneRef.current = nextZone;
        setZone(nextZone);
      }

      if (rafId) {
        return;
      }

      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const now = performance.now();
        const dt = Math.max(8, now - lastPosRef.current.t);
        const dx = x - lastPosRef.current.x;
        const dy = y - lastPosRef.current.y;
        const speed = Math.hypot(dx, dy) / dt;

        lastPosRef.current = { x, y, t: now };

        const targetScale =
          pressRef.current !== "none"
            ? 0.84
            : zoneRef.current === "interactive"
              ? 1.28
              : zoneRef.current === "viewport"
                ? 1.15
                : Math.min(1.18, 1 + speed * 0.07);
        ringScale.set(targetScale);

        if (speed > 0.25) {
          const tilt = Math.max(-18, Math.min(18, dx * 0.55));
          ringRotate.set(tilt);
        } else {
          ringRotate.set(0);
        }

        if (coordRef.current) {
          const nx = (x / Math.max(1, window.innerWidth)) * 2 - 1;
          const ny = -((y / Math.max(1, window.innerHeight)) * 2 - 1);
          coordRef.current.textContent = formatTag(nx, ny);
        }
      });
    };

    const onDown = (e: PointerEvent): void => {
      if (e.pointerType === "touch") {
        return;
      }
      const isOrbit = e.button === 2 || (e.button === 0 && e.altKey);
      const nextPress: PressMode = isOrbit ? "orbit" : "sculpt";
      pressRef.current = nextPress;
      setPressMode(nextPress);
      ringScale.set(0.78);

      const id = ++rippleIdRef.current;
      const accent = introRef.current
        ? "rgba(255, 255, 255, 0.72)"
        : isOrbit
          ? "rgba(143, 167, 199, 0.75)"
          : "rgba(229, 154, 60, 0.85)";
      setRipples((prev) => [
        ...prev.slice(-(MAX_RIPPLES - 1)),
        { id, x: e.clientX, y: e.clientY, accent },
      ]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((item) => item.id !== id));
      }, 480);
    };

    const onUp = (): void => {
      pressRef.current = "none";
      setPressMode("none");
      ringScale.set(zoneRef.current === "interactive" ? 1.28 : 1);
    };

    const onLeave = (): void => setVisible(false);

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    window.addEventListener("pointerup", onUp, { capture: true, passive: true });
    document.addEventListener("pointerleave", onLeave);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [enabled, dotX, dotY, ringScale, ringRotate]);

  if (!enabled) {
    return null;
  }

  const isViewport = zone === "viewport";
  const isInteractive = zone === "interactive";
  const showTag = visible && (isViewport || zone === "intro");

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden"
      aria-hidden="true"
    >
      {/* Click / Sculpt Impulse Ripples */}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="studio-click-ripple absolute h-7 w-7 rounded-full border"
          style={{
            left: r.x,
            top: r.y,
            borderColor: r.accent,
            boxShadow: `0 0 12px ${r.accent}`,
          }}
        />
      ))}

      {/* Swiss Optical Crosshair Reticle Ring */}
      <motion.div
        style={{
          x: ringX,
          y: ringY,
          translateX: "-50%",
          translateY: "-50%",
          scale: ringScale,
          rotate: ringRotate,
          opacity: visible ? 1 : 0,
        }}
        className={`fixed top-0 left-0 flex items-center justify-center rounded-full transition-colors duration-150 ${
          introActive
            ? pressMode !== "none"
              ? "h-7 w-7 border border-white bg-white/10"
              : "h-6 w-6 border border-white/60"
            : pressMode === "orbit"
              ? "h-8 w-8 border border-dashed border-[#8FA7C7] bg-[#8FA7C7]/10"
              : pressMode === "sculpt"
                ? "h-8 w-8 border border-[#E59A3C] bg-[#E59A3C]/12 shadow-[0_0_16px_rgba(229,154,60,0.3)]"
                : isInteractive
                  ? "h-7 w-7 border border-[#DCE6F2]/80 bg-[#DCE6F2]/[0.06]"
                  : isViewport
                    ? "h-7 w-7 border border-[#DCE6F2]/60"
                    : "h-6 w-6 border border-white/30"
        }`}
      >
        {isViewport && (
          <>
            <span className="absolute -top-1 h-1.5 w-[1px] bg-[#E59A3C]" />
            <span className="absolute -bottom-1 h-1.5 w-[1px] bg-[#E59A3C]" />
            <span className="absolute -left-1 h-[1px] w-1.5 bg-[#E59A3C]" />
            <span className="absolute -right-1 h-[1px] w-1.5 bg-[#E59A3C]" />
          </>
        )}
      </motion.div>

      {/* Instant Center Precision Pip + Micro Coordinate Tag */}
      <motion.div
        style={{
          x: dotX,
          y: dotY,
          translateX: "-50%",
          translateY: "-50%",
          opacity: visible ? 1 : 0,
        }}
        className="fixed top-0 left-0"
      >
        <div
          className={`h-1 w-1 rounded-full transition-colors duration-100 ${
            introActive
              ? "bg-white"
              : pressMode === "orbit"
                ? "bg-[#8FA7C7]"
                : "bg-[#E59A3C]"
          }`}
        />

        <div
          className={`absolute left-4 top-3.5 flex items-center gap-1 rounded-md border px-1.5 py-[2px] transition-opacity duration-150 ${
            introActive
              ? "border-white/15 bg-[#050608]/85"
              : "border-white/[0.12] bg-[#0A0C10]/92"
          } ${showTag ? "opacity-100" : "opacity-0"}`}
        >
          <span
            ref={coordRef}
            className={`whitespace-nowrap font-mono text-[9px] tracking-tight tabular-nums ${
              introActive ? "text-zinc-200" : "text-[#DCE6F2]"
            }`}
          >
            READY
          </span>
        </div>
      </motion.div>
    </div>
  );
}
