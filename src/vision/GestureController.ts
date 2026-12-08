import type {
  Handedness,
  HandTrackingFrame,
  TrackedHand,
} from "./HandTracker";
import type { LandmarkLike } from "./OneEuroFilter";

const PINCH_START_THRESHOLD = 0.34;
const PINCH_END_THRESHOLD = 0.48;
const PINCH_CONFIRM_FRAMES = 2;
const PALM_DEADZONE = 0.0008;
const DWELL_DURATION_MS = 420;
const DUAL_ZOOM_SETTLE_MS = 220;
const DUAL_ZOOM_SETTLE_FRAMES = 6;
const DUAL_ZOOM_DEADBAND = 0.035;
const PURPLE_ZOOM_SETTLE_MS = 160;
const PURPLE_ZOOM_SETTLE_FRAMES = 4;
const PURPLE_ZOOM_DEADBAND = 0.032;
const LEFT_ORBIT_SENSITIVITY = 1.38;
const RIGHT_ORBIT_SENSITIVITY = 1.15;

interface DeadbandZoomState {
  smoothed: number | null;
  anchor: number | null;
  startedAtMs: number;
  frames: number;
}

function createZoomState(): DeadbandZoomState {
  return {
    smoothed: null,
    anchor: null,
    startedAtMs: 0,
    frames: 0,
  };
}

function resetZoomState(state: DeadbandZoomState): void {
  state.smoothed = null;
  state.anchor = null;
  state.startedAtMs = 0;
  state.frames = 0;
}

/**
 * Hysteretic zoom tracker: settles during initial hand/gesture acquisition
 * and keeps anchor fixed inside the deadband so slow retreats and noise
 * cannot ratchet the camera into accidental full zoom-in.
 */
function stepDeadbandZoom(
  measurement: number,
  timestampMs: number,
  state: DeadbandZoomState,
  options: {
    settleMs: number;
    settleFrames: number;
    smoothing: number;
    deadband: number;
    maxStep: number;
    responsePower: number;
    suppress: boolean;
  },
): number {
  if (!Number.isFinite(measurement) || measurement <= 1e-4) {
    return 1;
  }

  if (state.smoothed === null || state.anchor === null) {
    state.smoothed = measurement;
    state.anchor = measurement;
    state.startedAtMs = timestampMs;
    state.frames = 1;
    return 1;
  }

  state.smoothed =
    state.smoothed * (1 - options.smoothing) + measurement * options.smoothing;
  state.frames += 1;

  if (
    state.frames < options.settleFrames ||
    timestampMs - state.startedAtMs < options.settleMs
  ) {
    state.anchor = state.smoothed;
    return 1;
  }

  if (options.suppress) {
    state.anchor = state.anchor * 0.85 + state.smoothed * 0.15;
    return 1;
  }

  const ratio = state.smoothed / Math.max(1e-5, state.anchor);
  if (ratio < 0.55 || ratio > 1.8) {
    return 1;
  }

  const upper = 1 + options.deadband;
  const lower = 1 / upper;

  if (ratio >= lower && ratio <= upper) {
    return 1;
  }

  if (ratio > upper) {
    const excess = ratio / upper;
    const step = Math.min(1 + options.maxStep, excess);
    state.anchor *= step;
    return Math.pow(step, options.responsePower);
  }

  const excess = ratio / lower;
  const step = Math.max(1 / (1 + options.maxStep), excess);
  state.anchor *= step;
  return Math.pow(step, options.responsePower);
}

export interface GestureReadout {
  left: string;
  right: string;
  leftCharge: number;
  rightCharge: number;
  dualPinch: boolean;
  sculpting: boolean;
}

export interface GestureCallbacks {
  onSculptStart?: () => void;
  onSculpt?: (
    ndcX: number,
    ndcY: number,
    pressure: number,
  ) => void;
  onSculptEnd?: () => void;
  onHover?: (ndcX: number, ndcY: number) => void;
  onHoverEnd?: () => void;
  onOrbit?: (deltaX: number, deltaY: number) => void;
  onZoom?: (factor: number) => void;
  onScale?: (scale: number) => void;
  onToggleSymmetry?: () => void;
  onToggleWind?: () => void;
  onReadout?: (readout: GestureReadout) => void;
}

class DwellTrigger {
  private startedAt = 0;
  private latched = false;

  public update(
    condition: boolean,
    timestampMs: number,
  ): { progress: number; triggered: boolean } {
    if (!condition) {
      this.startedAt = 0;
      this.latched = false;
      return { progress: 0, triggered: false };
    }

    if (this.startedAt === 0) {
      this.startedAt = timestampMs;
    }

    const progress = Math.min(
      1,
      Math.max(
        0,
        (timestampMs - this.startedAt) / DWELL_DURATION_MS,
      ),
    );

    if (progress >= 1 && !this.latched) {
      this.latched = true;
      return { progress: 1, triggered: true };
    }

    return { progress, triggered: false };
  }

  public reset(): void {
    this.startedAt = 0;
    this.latched = false;
  }
}

function distance3(a: LandmarkLike, b: LandmarkLike): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function average(
  a: LandmarkLike,
  b: LandmarkLike,
): LandmarkLike {
  return {
    x: (a.x + b.x) * 0.5,
    y: (a.y + b.y) * 0.5,
    z: (a.z + b.z) * 0.5,
  };
}

function palmCenter(hand: TrackedHand): LandmarkLike {
  const points = [
    hand.landmarks[0],
    hand.landmarks[5],
    hand.landmarks[9],
    hand.landmarks[13],
    hand.landmarks[17],
  ];

  let x = 0;
  let y = 0;
  let z = 0;

  for (const point of points) {
    x += point.x;
    y += point.y;
    z += point.z;
  }

  return {
    x: x / points.length,
    y: y / points.length,
    z: z / points.length,
  };
}

function fingerExtended(
  hand: TrackedHand,
  tip: number,
  pip: number,
  mcp: number,
): boolean {
  const landmarks = hand.landmarks;
  const wrist = landmarks[0];

  const tipDistance = distance3(landmarks[tip], wrist);
  const pipDistance = distance3(landmarks[pip], wrist);
  const mcpDistance = distance3(landmarks[mcp], wrist);

  return (
    tipDistance > pipDistance * 1.01 &&
    tipDistance > mcpDistance * 1.12
  );
}

function fingerCurled(
  hand: TrackedHand,
  tip: number,
  pip: number,
  mcp: number,
): boolean {
  const landmarks = hand.landmarks;
  const wrist = landmarks[0];

  const tipDistance = distance3(landmarks[tip], wrist);
  const pipDistance = distance3(landmarks[pip], wrist);
  const mcpDistance = distance3(landmarks[mcp], wrist);

  return (
    tipDistance < pipDistance * 1.1 ||
    tipDistance < mcpDistance * 1.35
  );
}

function isOpenPalm(hand: TrackedHand): boolean {
  const index = fingerExtended(hand, 8, 6, 5);
  const middle = fingerExtended(hand, 12, 10, 9);
  const ring = fingerExtended(hand, 16, 14, 13);
  const pinky = fingerExtended(hand, 20, 18, 17);

  const extendedCount =
    (index ? 1 : 0) +
    (middle ? 1 : 0) +
    (ring ? 1 : 0) +
    (pinky ? 1 : 0);

  // Require at least 3 fingers including ring/pinky so 1-finger & Peace zoom are excluded.
  return extendedCount >= 3 && (ring || pinky) && hand.pinchDistance > 0.28;
}

function isFist(hand: TrackedHand): boolean {
  return (
    hand.pinchDistance > 0.22 &&
    !fingerExtended(hand, 8, 6, 5) &&
    !fingerExtended(hand, 12, 10, 9) &&
    fingerCurled(hand, 8, 6, 5) &&
    fingerCurled(hand, 12, 10, 9) &&
    fingerCurled(hand, 16, 14, 13) &&
    fingerCurled(hand, 20, 18, 17)
  );
}

function isIndexPoint(hand: TrackedHand): boolean {
  const wrist = hand.landmarks[0];
  const indexLen = distance3(hand.landmarks[8], wrist);
  const middleLen = distance3(hand.landmarks[12], wrist);

  return (
    hand.pinchDistance > 0.28 &&
    fingerExtended(hand, 8, 6, 5) &&
    !fingerExtended(hand, 12, 10, 9) &&
    indexLen > middleLen * 1.12 &&
    fingerCurled(hand, 16, 14, 13) &&
    fingerCurled(hand, 20, 18, 17)
  );
}

function isPeaceSign(hand: TrackedHand): boolean {
  return (
    hand.pinchDistance > 0.26 &&
    fingerExtended(hand, 8, 6, 5) &&
    fingerExtended(hand, 12, 10, 9) &&
    fingerCurled(hand, 16, 14, 13) &&
    fingerCurled(hand, 20, 18, 17)
  );
}

function handBySide(
  frame: HandTrackingFrame,
  handedness: Handedness,
): TrackedHand | null {
  return (
    frame.hands.find(
      (hand) => hand.handedness === handedness,
    ) ?? null
  );
}

/**
 * Debounced gesture state machine:
 * right pinch sculpts, left palm orbits, dual pinch scales,
 * left fist toggles symmetry and right peace toggles airflow.
 */
export class GestureController {
  private readonly callbacks: Required<GestureCallbacks>;

  private readonly symmetryDwell = new DwellTrigger();
  private readonly windDwell = new DwellTrigger();

  private leftPinched = false;
  private rightPinched = false;
  private rightPinchFrames = 0;
  private leftPinchFrames = 0;
  private sculpting = false;
  private dualPinching = false;

  private previousPalm: LandmarkLike | null = null;
  private smoothedOrbitPalm: LandmarkLike | null = null;
  private orbitHandSide: Handedness | null = null;
  private readonly dualZoomState = createZoomState();
  private readonly purpleZoomState = createZoomState();
  private dualStartDistance = 0;
  private dualStartScale = 1;
  private currentScale = 1;

  public constructor(callbacks: GestureCallbacks = {}) {
    this.callbacks = {
      onSculptStart: callbacks.onSculptStart ?? (() => undefined),
      onSculpt: callbacks.onSculpt ?? (() => undefined),
      onSculptEnd: callbacks.onSculptEnd ?? (() => undefined),
      onHover: callbacks.onHover ?? (() => undefined),
      onHoverEnd: callbacks.onHoverEnd ?? (() => undefined),
      onOrbit: callbacks.onOrbit ?? (() => undefined),
      onZoom: callbacks.onZoom ?? (() => undefined),
      onScale: callbacks.onScale ?? (() => undefined),
      onToggleSymmetry:
        callbacks.onToggleSymmetry ?? (() => undefined),
      onToggleWind: callbacks.onToggleWind ?? (() => undefined),
      onReadout: callbacks.onReadout ?? (() => undefined),
    };
  }

  public setCurrentScale(scale: number): void {
    this.currentScale = Math.min(1.8, Math.max(0.55, scale));
  }

  private updatePinch(
    current: boolean,
    frames: number,
    hand: TrackedHand | null,
  ): { active: boolean; frames: number } {
    if (!hand || isOpenPalm(hand)) {
      return { active: false, frames: 0 };
    }

    if (!current && hand.pinchDistance > 0.24 && isFist(hand)) {
      return { active: false, frames: 0 };
    }

    if (current) {
      if (hand.pinchDistance < PINCH_END_THRESHOLD) {
        return { active: true, frames };
      }
      return { active: false, frames: 0 };
    }

    if (hand.pinchDistance < PINCH_START_THRESHOLD) {
      const nextFrames = frames + 1;
      return {
        active: nextFrames >= PINCH_CONFIRM_FRAMES,
        frames: nextFrames,
      };
    }

    return { active: false, frames: 0 };
  }

  public update(frame: HandTrackingFrame): void {
    const left = handBySide(frame, "Left");
    const right = handBySide(frame, "Right");

    const leftRes = this.updatePinch(
      this.leftPinched,
      this.leftPinchFrames,
      left,
    );
    this.leftPinched = leftRes.active;
    this.leftPinchFrames = leftRes.frames;

    const rightRes = this.updatePinch(
      this.rightPinched,
      this.rightPinchFrames,
      right,
    );
    this.rightPinched = rightRes.active;
    this.rightPinchFrames = rightRes.frames;

    const dualPinch = Boolean(
      left &&
        right &&
        this.leftPinched &&
        this.rightPinched,
    );

    let leftLabel = left ? "TRACKING" : "NO HAND";
    let rightLabel = right ? "TRACKING" : "NO HAND";

    if (dualPinch && left && right) {
      this.endSculptIfNeeded();
      this.callbacks.onHoverEnd();
      this.previousPalm = null;
      this.smoothedOrbitPalm = null;
      this.orbitHandSide = null;
      resetZoomState(this.dualZoomState);
      resetZoomState(this.purpleZoomState);

      const leftCenter = average(
        left.landmarks[4],
        left.landmarks[8],
      );
      const rightCenter = average(
        right.landmarks[4],
        right.landmarks[8],
      );

      const separation = distance3(leftCenter, rightCenter);

      if (!this.dualPinching) {
        this.dualPinching = true;
        this.dualStartDistance = Math.max(0.04, separation);
        this.dualStartScale = this.currentScale;
      }

      const rawTarget = Math.min(
        1.8,
        Math.max(
          0.55,
          this.dualStartScale *
            (separation / this.dualStartDistance),
        ),
      );
      const maxStep = 0.12;
      const nextScale =
        this.currentScale +
        Math.min(maxStep, Math.max(-maxStep, rawTarget - this.currentScale));

      this.currentScale = nextScale;
      this.callbacks.onScale(nextScale);

      leftLabel = "SCALE LOCK";
      rightLabel = "SCALE LOCK";
    } else {
      this.dualPinching = false;

      if (right && this.rightPinched) {
        if (!this.sculpting) {
          this.sculpting = true;
          this.callbacks.onSculptStart();
        }

        const pinchCenter = average(
          right.landmarks[4],
          right.landmarks[8],
        );

        /*
         * Video is shown mirrored, so x is inverted before conversion
         * into Three.js normalised device coordinates.
         */
        const ndcX = 1 - pinchCenter.x * 2;
        const ndcY = 1 - pinchCenter.y * 2;

        const pressure = Math.min(
          1.0,
          Math.max(
            0.25,
            1.05 -
              right.pinchDistance /
                PINCH_END_THRESHOLD,
          ),
        );

        this.callbacks.onSculpt(ndcX, ndcY, pressure);
        rightLabel = "PINCH SCULPT";
      } else {
        this.endSculptIfNeeded();
      }

      const leftOpen = Boolean(left && isOpenPalm(left) && !this.leftPinched);
      const rightOpen = Boolean(
        right && isOpenPalm(right) && !this.rightPinched,
      );

      // Dual open palms: spread apart zooms in, bring together zooms out.
      if (leftOpen && rightOpen && left && right) {
        const lCenter = palmCenter(left);
        const rCenter = palmCenter(right);
        const span = Math.hypot(lCenter.x - rCenter.x, lCenter.y - rCenter.y);

        if (span > 0.05) {
          const factor = stepDeadbandZoom(
            span,
            frame.timestampMs,
            this.dualZoomState,
            {
              settleMs: DUAL_ZOOM_SETTLE_MS,
              settleFrames: DUAL_ZOOM_SETTLE_FRAMES,
              smoothing: 0.3,
              deadband: DUAL_ZOOM_DEADBAND,
              maxStep: 0.1,
              responsePower: 0.85,
              suppress: false,
            },
          );
          if (Math.abs(factor - 1) > 1e-4) {
            this.callbacks.onZoom(factor);
          }
        }
        this.previousPalm = null;
        this.smoothedOrbitPalm = null;
        this.orbitHandSide = null;
        resetZoomState(this.purpleZoomState);
        leftLabel = "2-HAND ZOOM";
        rightLabel = "2-HAND ZOOM";
      } else {
        resetZoomState(this.dualZoomState);

        // Single open palm (Left preferred, or Right whenever Left is not open-palm orbiting):
        // move hand smoothly in any direction to turn/orbit the hologram.
        const orbitHand = leftOpen
          ? left
          : rightOpen && !this.rightPinched
            ? right
            : null;

        let orbitMagnitude = 0;

        if (orbitHand) {
          if (this.orbitHandSide !== orbitHand.handedness) {
            this.orbitHandSide = orbitHand.handedness;
            this.previousPalm = null;
            this.smoothedOrbitPalm = null;
          }

          const rawCenter = palmCenter(orbitHand);
          const alpha = 0.55;
          const center = this.smoothedOrbitPalm
            ? {
                x: this.smoothedOrbitPalm.x * (1 - alpha) + rawCenter.x * alpha,
                y: this.smoothedOrbitPalm.y * (1 - alpha) + rawCenter.y * alpha,
                z: this.smoothedOrbitPalm.z * (1 - alpha) + rawCenter.z * alpha,
              }
            : rawCenter;
          this.smoothedOrbitPalm = center;

          if (this.previousPalm) {
            const rawX = (1 - center.x) - (1 - this.previousPalm.x);
            const rawY = center.y - this.previousPalm.y;
            const sensitivity =
              orbitHand.handedness === "Left"
                ? LEFT_ORBIT_SENSITIVITY
                : RIGHT_ORBIT_SENSITIVITY;
            const deltaX =
              Math.abs(rawX) < PALM_DEADZONE
                ? 0
                : (rawX - Math.sign(rawX) * PALM_DEADZONE) * sensitivity;
            const deltaY =
              Math.abs(rawY) < PALM_DEADZONE
                ? 0
                : (rawY - Math.sign(rawY) * PALM_DEADZONE) * sensitivity;

            if (
              (deltaX !== 0 || deltaY !== 0) &&
              Math.abs(deltaX) < 0.45 &&
              Math.abs(deltaY) < 0.45
            ) {
              if (orbitHand.handedness === "Left") {
                orbitMagnitude = Math.hypot(deltaX, deltaY);
              }
              this.callbacks.onOrbit(
                Math.max(-0.16, Math.min(0.16, deltaX)),
                Math.max(-0.16, Math.min(0.16, deltaY)),
              );
            }
          }

          this.previousPalm = center;

          if (orbitHand.handedness === "Left") {
            leftLabel = "PALM TURN/ZOOM";
          } else {
            rightLabel = "PALM TURN";
          }
        } else {
          this.previousPalm = null;
          this.smoothedOrbitPalm = null;
          this.orbitHandSide = null;
        }

        // Purple (Left) depth zoom: move closer to camera to zoom IN, move back to zoom OUT.
        // Blue (Right) hand never auto-zooms so opening/holding Blue stays completely steady.
        if (left && !this.leftPinched && !isFist(left) && left.palmScale > 0.04) {
          const factor = stepDeadbandZoom(
            left.palmScale,
            frame.timestampMs,
            this.purpleZoomState,
            {
              settleMs: PURPLE_ZOOM_SETTLE_MS,
              settleFrames: PURPLE_ZOOM_SETTLE_FRAMES,
              smoothing: 0.34,
              deadband: PURPLE_ZOOM_DEADBAND,
              maxStep: 0.11,
              responsePower: 1.18,
              suppress: orbitMagnitude > 0.038,
            },
          );
          if (Math.abs(factor - 1) > 1e-4) {
            this.callbacks.onZoom(factor);
            leftLabel = factor > 1 ? "ZOOM IN" : "ZOOM OUT";
          } else if (!leftOpen) {
            leftLabel = "DEPTH ZOOM";
          }
        } else {
          resetZoomState(this.purpleZoomState);
          if (left && this.leftPinched) {
            leftLabel = "PINCH READY";
          }
        }
      }

      // Smooth Blue (Right) brush aim preview when hovering (pointing/tracking without open palm).
      if (right && !this.rightPinched && !rightOpen && !isPeaceSign(right)) {
        const tip = right.landmarks[8];
        this.callbacks.onHover(1 - tip.x * 2, 1 - tip.y * 2);
        if (rightLabel === "TRACKING") {
          rightLabel = isIndexPoint(right) ? "AIM PROBE" : "HOVER AIM";
        }
      } else if (!this.rightPinched) {
        this.callbacks.onHoverEnd();
      }
    }

    const fistActive = Boolean(
      left &&
        !this.leftPinched &&
        !dualPinch &&
        isFist(left),
    );

    const peaceActive = Boolean(
      right &&
        !this.rightPinched &&
        !dualPinch &&
        isPeaceSign(right),
    );

    const symmetry = this.symmetryDwell.update(
      fistActive,
      frame.timestampMs,
    );

    const wind = this.windDwell.update(
      peaceActive,
      frame.timestampMs,
    );

    if (fistActive) {
      leftLabel =
        symmetry.progress >= 1
          ? "SYMMETRY LOCKED"
          : `SYMMETRY ${Math.round(
              symmetry.progress * 100,
            )}%`;
    }

    if (peaceActive) {
      rightLabel =
        wind.progress >= 1
          ? "AIRFLOW LOCKED"
          : `AIRFLOW ${Math.round(wind.progress * 100)}%`;
    }

    if (symmetry.triggered) {
      this.callbacks.onToggleSymmetry();
    }

    if (wind.triggered) {
      this.callbacks.onToggleWind();
    }

    this.callbacks.onReadout({
      left: leftLabel,
      right: rightLabel,
      leftCharge: symmetry.progress,
      rightCharge: wind.progress,
      dualPinch,
      sculpting: this.sculpting,
    });
  }

  private endSculptIfNeeded(): void {
    if (!this.sculpting) {
      return;
    }

    this.sculpting = false;
    this.callbacks.onSculptEnd();
  }

  public reset(): void {
    this.endSculptIfNeeded();
    this.callbacks.onHoverEnd();

    this.leftPinched = false;
    this.rightPinched = false;
    this.leftPinchFrames = 0;
    this.rightPinchFrames = 0;
    this.dualPinching = false;
    this.previousPalm = null;
    this.smoothedOrbitPalm = null;
    this.orbitHandSide = null;
    resetZoomState(this.dualZoomState);
    resetZoomState(this.purpleZoomState);
    this.dualStartDistance = 0;

    this.symmetryDwell.reset();
    this.windDwell.reset();

    this.callbacks.onReadout({
      left: "NO HAND",
      right: "NO HAND",
      leftCharge: 0,
      rightCharge: 0,
      dualPinch: false,
      sculpting: false,
    });
  }
}
