import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";

export const STUDIO_EASE = [0.16, 1, 0.3, 1] as const;

export const STUDIO_SPRING = {
  type: "spring",
  stiffness: 430,
  damping: 35,
  mass: 0.72,
} as const;

export const ZEN_SPRING = {
  type: "spring",
  stiffness: 340,
  damping: 34,
  mass: 0.82,
} as const;

/**
 * Subtle 1px GPU-composited hairline beam reserved for active hardware links.
 */
export function OrbitalBorderBeam({
  size = 56,
  duration = 5.5,
  colorFrom = "#dce6f2",
  colorTo = "#e59a3c",
  borderWidth = 1,
  radius = 12,
}: {
  size?: number;
  duration?: number;
  colorFrom?: string;
  colorTo?: string;
  borderWidth?: number;
  radius?: number;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) {
    return null;
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 rounded-[inherit]"
      style={{
        padding: `${borderWidth}px`,
        WebkitMask:
          "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
        WebkitMaskComposite: "xor",
        maskComposite: "exclude",
      }}
      aria-hidden="true"
    >
      <motion.div
        className="absolute aspect-square rounded-full"
        style={{
          width: size,
          offsetPath: `rect(0 auto auto 0 round ${radius}px)`,
          background: `linear-gradient(90deg, transparent, ${colorFrom}, ${colorTo})`,
        }}
        initial={{ offsetDistance: "0%" }}
        animate={{ offsetDistance: ["0%", "100%"] }}
        transition={{
          repeat: Infinity,
          ease: "linear",
          duration,
        }}
      />
    </div>
  );
}

/**
 * Pointer-reactive bead-blasted titanium blade with zero-rerender brushed-metal rim sheen.
 */
interface SpotlightPanelProps extends HTMLMotionProps<"div"> {
  children: ReactNode;
  className?: string;
  beam?: boolean;
  beamColorFrom?: string;
  beamColorTo?: string;
}

export function SpotlightPanel({
  children,
  className = "",
  beam = false,
  beamColorFrom = "#dce6f2",
  beamColorTo = "#e59a3c",
  onPointerMove,
  ...rest
}: SpotlightPanelProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const node = ref.current;
    if (node) {
      const rect = node.getBoundingClientRect();
      node.style.setProperty("--mx", `${event.clientX - rect.left}px`);
      node.style.setProperty("--my", `${event.clientY - rect.top}px`);
    }
    onPointerMove?.(event);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={`titanium-blade ${className}`}
      {...rest}
    >
      {beam && (
        <OrbitalBorderBeam
          size={72}
          duration={6}
          colorFrom={beamColorFrom}
          colorTo={beamColorTo}
        />
      )}
      {children}
    </motion.div>
  );
}

/**
 * Clean Swiss vertical mask reveal for specimen codes & titles (replaces chaotic scramble).
 */
export function KineticDecode({
  text,
  className = "",
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <span className="inline-flex overflow-hidden align-bottom">
      <motion.span
        key={text}
        initial={prefersReduced ? false : { y: "72%", opacity: 0 }}
        animate={{ y: "0%", opacity: 1 }}
        transition={{ duration: 0.28, ease: STUDIO_EASE }}
        className={`inline-block ${className}`}
      >
        {text}
      </motion.span>
    </span>
  );
}

/**
 * Smoothly interpolated aerospace instrument readout for live numeric KPIs.
 */
export function RollingMetric({
  value,
  decimals = 3,
  className = "",
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    if (!Number.isFinite(value)) {
      return;
    }
    if (prefersReduced || Math.abs(value - currentRef.current) < 1e-5) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }

    const startVal = currentRef.current;
    const delta = value - startVal;
    const duration = 260;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number): void => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startVal + delta * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        currentRef.current = value;
        setDisplay(value);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, prefersReduced]);

  const formatted = Number.isFinite(display) ? display.toFixed(decimals) : "--";

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
}

/**
 * Precision engraved hardware scrubber slider with subtle ruler tick backdrop.
 */
interface StudioSliderProps {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  accentColor?: string;
}

export function StudioSlider({
  min,
  max,
  step,
  value,
  onChange,
  ariaLabel,
  accentColor,
}: StudioSliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, pct));
  const style: CSSProperties = {
    ["--slider-pct" as string]: `${clampedPct}%`,
    ...(accentColor
      ? {
          background: `linear-gradient(90deg, ${accentColor} 0%, ${accentColor} ${clampedPct}%, rgba(255, 255, 255, 0.1) ${clampedPct}%, rgba(255, 255, 255, 0.1) 100%)`,
        }
      : {}),
  };

  return (
    <div className="relative flex h-5 items-center">
      <div
        className="pointer-events-none absolute inset-x-0.5 bottom-0.5 h-1 opacity-55 scrubber-ticks"
        aria-hidden="true"
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={style}
        className="relative z-10 w-full stark-slider"
        aria-label={ariaLabel}
      />
    </div>
  );
}

/**
 * Synchronized one-shot studio ignition sweep + precision titanium corner registration ticks.
 */
export function CockpitCalibrationLayer({
  zenMode = false,
}: {
  zenMode?: boolean;
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      aria-hidden="true"
    >
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, scale: 1.015 }}
        animate={{
          opacity: zenMode ? 0.28 : 1,
          scale: zenMode ? 1.01 : 1,
        }}
        transition={{ duration: 0.55, ease: STUDIO_EASE }}
        className="absolute inset-0"
      >
        <div
          className={`hidden lg:block absolute top-[74px] h-4 w-4 border-l border-t border-[#DCE6F2]/25 transition-all duration-300 ${
            zenMode ? "left-6" : "left-[276px] 2xl:left-[296px]"
          }`}
        />
        <div
          className={`hidden lg:block absolute top-[74px] h-4 w-4 border-r border-t border-[#DCE6F2]/25 transition-all duration-300 ${
            zenMode ? "right-6" : "right-[276px] 2xl:right-[296px]"
          }`}
        />
        <div
          className={`hidden lg:block absolute bottom-[52px] h-4 w-4 border-l border-b border-[#DCE6F2]/20 transition-all duration-300 ${
            zenMode ? "left-6" : "left-[276px] 2xl:left-[296px]"
          }`}
        />
        <div
          className={`hidden lg:block absolute bottom-[52px] h-4 w-4 border-r border-b border-[#DCE6F2]/20 transition-all duration-300 ${
            zenMode ? "right-6" : "right-[276px] 2xl:right-[296px]"
          }`}
        />
      </motion.div>

      {/* One-shot horizontal titanium-tungsten calibration sweep on studio ignition */}
      {!prefersReduced && (
        <motion.div
          initial={{ y: "-6vh", opacity: 0 }}
          animate={{ y: ["-6vh", "104vh"], opacity: [0, 0.72, 0.55, 0] }}
          transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1], delay: 0.04 }}
          className="absolute inset-x-0 top-0 h-[1.5px]"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(143,167,199,0.22) 20%, rgba(220,230,242,0.88) 46%, rgba(229,154,60,0.8) 54%, rgba(143,167,199,0.22) 80%, transparent 100%)",
            boxShadow: "0 0 22px 1px rgba(220, 230, 242, 0.25)",
          }}
        />
      )}
    </div>
  );
}
