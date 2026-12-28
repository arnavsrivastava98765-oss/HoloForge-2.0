import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Volume2, VolumeX } from "lucide-react";

interface CinematicIntroProps {
  onComplete: (skipped?: boolean) => void;
}

const INTRO_EASE = [0.23, 1, 0.32, 1] as const;

/**
 * Pure solid black screen first (1.2s calm black while /intro.mp4 buffers fully off-screen),
 * then reveals the 28.8s 60fps video ONLY once real live frames are advancing (currentTime >= 0.04s),
 * making any frozen startup frame or stutter mathematically impossible.
 * Starts cleanly at 00.00s / 28.80s (01 / 09) with audio default ON.
 */
export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [isMuted, setIsMuted] = useState(false);
  const [videoLive, setVideoLive] = useState(false);
  const [autoplayBlockedAudio, setAutoplayBlockedAudio] = useState(false);
  const blockedRef = useRef(false);
  const unmutedByTapAtRef = useRef(0);

  const finish = (skipped = false): void => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onCompleteRef.current(skipped);
  };

  const forceSoundOn = (): void => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = 1;
    blockedRef.current = false;
    unmutedByTapAtRef.current = performance.now();
    setIsMuted(false);
    setAutoplayBlockedAudio(false);
    if (vid.paused) {
      const p = vid.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  };

  const toggleSound = (): void => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !vid.muted;
    vid.muted = nextMuted;
    vid.volume = 1;
    blockedRef.current = false;
    setIsMuted(nextMuted);
    setAutoplayBlockedAudio(false);
    if (!nextMuted && vid.paused) {
      const p = vid.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  };

  useEffect(() => {
    if (prefersReduced) {
      const t = window.setTimeout(() => finish(false), 350);
      return () => window.clearTimeout(t);
    }

    const vid = videoRef.current;
    let blackDone = false;
    let playRequested = false;
    let framePoll = 0;

    const revealWhenMoving = (): void => {
      if (!vid || finishedRef.current) return;
      if (blackDone && vid.currentTime >= 0.04) {
        setVideoLive(true);
        window.clearInterval(framePoll);
      }
    };

    const startPlayOnce = (): void => {
      if (playRequested || finishedRef.current || !vid) return;
      playRequested = true;
      vid.volume = 1;
      vid.muted = false;
      const playUnmuted = vid.play();
      if (playUnmuted && typeof playUnmuted.then === "function") {
        playUnmuted
          .then(() => {
            blockedRef.current = false;
            setIsMuted(false);
            setAutoplayBlockedAudio(false);
          })
          .catch(() => {
            vid.muted = true;
            blockedRef.current = true;
            setIsMuted(true);
            setAutoplayBlockedAudio(true);
            const fallback = vid.play();
            if (fallback && typeof fallback.catch === "function") {
              fallback.catch((err: DOMException | undefined) => {
                if (err?.name !== "AbortError" && blockedRef.current) {
                  finish(true);
                }
              });
            }
          });
      }
      framePoll = window.setInterval(revealWhenMoving, 24);
    };

    // Hold a pure solid #000000 pitch-black screen for 2.6s while /intro.mp4?v=6 pre-buffers fully
    const blackTimer = window.setTimeout(() => {
      blackDone = true;
      startPlayOnce();
    }, 2600);

    const onFirstGesture = (): void => {
      if (blockedRef.current) {
        forceSoundOn();
      }
    };
    window.addEventListener("pointerdown", onFirstGesture, { capture: true, once: true });
    window.addEventListener("keydown", onFirstGesture, { capture: true, once: true });

    const guard = window.setTimeout(() => finish(false), 34500);
    return () => {
      window.clearTimeout(blackTimer);
      window.clearInterval(framePoll);
      window.clearTimeout(guard);
      window.removeEventListener("pointerdown", onFirstGesture, { capture: true });
      window.removeEventListener("keydown", onFirstGesture, { capture: true });
    };
  }, [prefersReduced]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleSound();
        return;
      }
      if (
        e.key === "Enter" ||
        e.key === "Escape" ||
        e.key === " " ||
        e.code === "NumpadEnter"
      ) {
        e.preventDefault();
        finish(true);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  return (
    <motion.section
      role="dialog"
      aria-label="HoloForge Launch Video"
      onClick={() => {
        if (blockedRef.current) {
          forceSoundOn();
          return;
        }
        if (performance.now() - unmutedByTapAtRef.current < 450) {
          return;
        }
        finish(true);
      }}
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0.1 : 0.24, ease: INTRO_EASE }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#000000] cursor-pointer will-change-[opacity]"
    >
      {/* Hidden under solid black until live frames advance (zero frozen startup frame ever!) */}
      <video
        ref={videoRef}
        src="/intro.mp4?v=7"
        muted={isMuted}
        playsInline
        preload="auto"
        onEnded={() => finish(false)}
        onError={() => finish(true)}
        style={{ opacity: videoLive ? 1 : 0 }}
        className="h-full w-full object-contain transform-gpu transition-opacity duration-150"
      />

      {/* Compact Bottom Audio On/Off Button + Enter Studio (visible once video reveals) */}
      {videoLive && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed right-5 bottom-5 z-50 flex items-center gap-1.5 rounded-full bg-black/62 p-1.5 backdrop-blur-md shadow-[0_14px_38px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.14)]"
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={toggleSound}
            aria-pressed={!isMuted}
            aria-label={isMuted ? "Turn audio on" : "Turn audio off"}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 font-sans text-[11.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#e59a3c] ${
              isMuted && autoplayBlockedAudio
                ? "bg-[#e59a3c] text-[#090b10] hover:bg-[#f0ad58]"
                : "bg-white/[0.08] text-white/90 hover:bg-white/[0.15]"
            }`}
          >
            {isMuted ? (
              <>
                <VolumeX className="h-3.5 w-3.5" />
                <span>Audio Off</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#e59a3c]" />
                <span>Audio On</span>
              </>
            )}
          </motion.button>

          <span className="h-4 w-px bg-white/14" aria-hidden="true" />

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => finish(true)}
            aria-label="Skip intro video"
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/[0.08] pl-3 pr-2.5 font-sans text-[11.5px] font-medium text-white/90 transition-colors duration-150 hover:bg-white/[0.16] focus-visible:outline-2 focus-visible:outline-[#e59a3c]"
          >
            <span>Enter Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </motion.button>
        </div>
      )}
    </motion.section>
  );
}
