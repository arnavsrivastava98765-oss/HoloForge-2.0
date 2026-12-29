import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from "motion/react";

export const STUDIO_EASE = [0.23, 1, 0.32, 1] as const;

export const STUDIO_SPRING = {
  type: "spring",
  duration: 0.28,
  bounce: 0,
} as const;

export const DRAWER_SPRING = {
  type: "spring",
  duration: 0.36,
  bounce: 0,
} as const;

export const ZEN_SPRING = {
  type: "spring",
  duration: 0.32,
  bounce: 0,
} as const;

/**
 * Shared Tooltip Group: first tooltip delays (450ms), subsequent tooltips inside the group are instant.
 */
interface TooltipContextValue {
  skipDelay: boolean;
  notifyOpen: () => void;
  notifyClose: () => void;
}

const TooltipGroupContext = createContext<TooltipContextValue>({
  skipDelay: false,
  notifyOpen: () => undefined,
  notifyClose: () => undefined,
});

export function TooltipGroup({ children }: { children: ReactNode }) {
  const [skipDelay, setSkipDelay] = useState(false);
  const resetTimer = useRef<number | null>(null);

  const notifyOpen = (): void => {
    if (resetTimer.current !== null) {
      window.clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }
    setSkipDelay(true);
  };

  const notifyClose = (): void => {
    if (resetTimer.current !== null) {
      window.clearTimeout(resetTimer.current);
    }
    resetTimer.current = window.setTimeout(() => {
      setSkipDelay(false);
      resetTimer.current = null;
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) {
        window.clearTimeout(resetTimer.current);
      }
    };
  }, []);

  return (
    <TooltipGroupContext.Provider value={{ skipDelay, notifyOpen, notifyClose }}>
      {children}
    </TooltipGroupContext.Provider>
  );
}

export function Tooltip({
  label,
  side = "bottom",
  children,
}: {
  label: string;
  side?: "top" | "bottom";
  children: ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  const { skipDelay, notifyOpen, notifyClose } = useContext(TooltipGroupContext);
  const [open, setOpen] = useState(false);
  const posClass =
    side === "top"
      ? "bottom-full left-1/2 -translate-x-1/2 mb-2"
      : "top-full left-1/2 -translate-x-1/2 mt-2";

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => {
        setOpen(true);
        notifyOpen();
      }}
      onMouseLeave={() => {
        setOpen(false);
        notifyClose();
      }}
      onFocus={() => {
        setOpen(true);
        notifyOpen();
      }}
      onBlur={() => {
        setOpen(false);
        notifyClose();
      }}
    >
      {children}
      <AnimatePresence>
        {open && (
          <motion.span
            role="tooltip"
            initial={
              prefersReduced || skipDelay
                ? { opacity: 1 }
                : { opacity: 0, y: side === "top" ? 4 : -4, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: side === "top" ? 2 : -2 }}
            transition={
              prefersReduced || skipDelay
                ? { duration: 0, delay: 0 }
                : { duration: 0.16, delay: 0.45, ease: STUDIO_EASE }
            }
            className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2 py-1 font-sans text-[11px] font-medium text-[var(--ink-primary)] atelier-dock ${posClass}`}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}

/**
 * Calm layered-shadow surface panel (zero animated borders or neon glow).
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
  beam: _beam,
  beamColorFrom: _beamFrom,
  beamColorTo: _beamTo,
  ...rest
}: SpotlightPanelProps) {
  return (
    <motion.div className={`atelier-surface ${className}`} {...rest}>
      {children}
    </motion.div>
  );
}

/**
 * Smooth text reveal without jittery character scrambles.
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
    <motion.span
      key={text}
      initial={prefersReduced ? false : { opacity: 0, y: 4, filter: "blur(3px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.22, ease: STUDIO_EASE }}
      className={`inline-block ${className}`}
    >
      {text}
    </motion.span>
  );
}

/**
 * Tabular-nums rolling readout for live aerodynamic metrics.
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
    if (!Number.isFinite(value)) return;
    if (prefersReduced || Math.abs(value - currentRef.current) < 1e-5) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }

    const startVal = currentRef.current;
    const delta = value - startVal;
    const duration = 220;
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
 * Precision hairline scrubber slider supporting both dark and daylight themes.
 */
interface StudioSliderProps {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  accentColor?: string;
  /** Optional raw-value positions where calibrated hairline detent ticks render. */
  ticks?: readonly number[];
  /** Optional tactile audio tick callback fired on value change. */
  onDetent?: (norm01: number) => void;
}

export function StudioSlider({
  min,
  max,
  step,
  value,
  onChange,
  ariaLabel,
  accentColor,
  ticks,
  onDetent,
}: StudioSliderProps) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const clampedPct = Math.min(100, Math.max(0, pct));
  const style: CSSProperties = {
    ["--slider-pct" as string]: `${clampedPct}%`,
    ...(accentColor
      ? {
          background: `linear-gradient(90deg, ${accentColor} 0%, ${accentColor} ${clampedPct}%, var(--slider-track) ${clampedPct}%, var(--slider-track) 100%)`,
        }
      : {}),
  };

  return (
    <div className="relative flex h-5 items-center">
      {ticks && ticks.length > 0 && (
        <div className="pointer-events-none absolute inset-x-1.5 top-1/2 -translate-y-1/2 flex" aria-hidden="true">
          {ticks.map((tick) => {
            const tp = max > min ? ((tick - min) / (max - min)) * 100 : 0;
            if (tp < 0 || tp > 100) return null;
            return (
              <span
                key={tick}
                className="absolute h-2 w-px -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/30"
                style={{ left: `${tp}%` }}
              />
            );
          })}
        </div>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const next = Number(e.target.value);
          onChange(next);
          if (onDetent && max > min) {
            onDetent((next - min) / (max - min));
          }
        }}
        style={style}
        className="w-full stark-slider relative z-10"
        aria-label={ariaLabel}
      />
    </div>
  );
}
