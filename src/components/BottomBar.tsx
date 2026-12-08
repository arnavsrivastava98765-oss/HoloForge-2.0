import { motion, useReducedMotion } from "motion/react";
import { HOTKEY_HINTS } from "../constants";
import type { InteractionMode } from "../types";
import { STUDIO_EASE, ZEN_SPRING } from "./ui/StudioPrimitives";

interface BottomBarProps {
  interactionMode: InteractionMode;
  pipVisible: boolean;
  zenMode: boolean;
}

export function BottomBar({
  interactionMode,
  pipVisible,
  zenMode,
}: BottomBarProps) {
  const prefersReduced = useReducedMotion();

  return (
    <div className="pointer-events-none fixed bottom-3 inset-x-0 z-20 hidden md:flex justify-center px-4">
      <motion.footer
        initial={prefersReduced ? false : { y: 16, opacity: 0 }}
        animate={
          zenMode
            ? { y: 72, opacity: 0 }
            : { y: 0, opacity: 1 }
        }
        transition={
          zenMode
            ? ZEN_SPRING
            : { duration: 0.5, delay: 0.22, ease: STUDIO_EASE }
        }
        className={`relative flex items-center gap-3 rounded-xl px-3.5 py-1.5 titanium-blade transition-all ${
          pipVisible
            ? "max-w-[calc(100vw-548px)]"
            : "max-w-[calc(100vw-380px)]"
        }`}
        aria-hidden={zenMode}
      >
        <span className="truncate font-sans text-[11px] font-medium text-[#D2DAE6]">
          {interactionMode === "mouse"
            ? "Left-drag Sculpt · Right-drag Orbit · Scroll Zoom"
            : "Hands Closer/Back Zoom · Open Palm Turn · R-Pinch Sculpt · L-Fist Mirror · R-Peace Wind"}
        </span>

        <span className="hidden xl:block h-3.5 w-px bg-white/[0.1] shrink-0" />

        <div className="hidden xl:flex items-center gap-2.5 shrink-0">
          {HOTKEY_HINTS.map((item) => (
            <span
              key={item.key}
              className="flex items-center gap-1 font-sans text-[10px] text-[#8A94A6] whitespace-nowrap"
            >
              <kbd className="rounded-[5px] border border-white/[0.12] bg-[#07090D] px-1.5 py-[1px] font-mono text-[9px] font-semibold text-[#E59A3C] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                {item.key}
              </kbd>
              <span>{item.label}</span>
            </span>
          ))}
        </div>

        <span className="hidden 2xl:block h-3.5 w-px bg-white/[0.1] shrink-0" />
        <span className="hidden 2xl:inline-flex items-baseline shrink-0 font-serif italic text-[14px] leading-none tracking-wide text-[#DCE6F2]/90">
          by-Arnavvv
        </span>
      </motion.footer>
    </div>
  );
}
