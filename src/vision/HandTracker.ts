import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from "@mediapipe/tasks-vision";
import {
  LandmarkOneEuroFilter,
  type LandmarkLike,
} from "./OneEuroFilter";

const LOCAL_WASM_URL = "/mediapipe/wasm";
const CDN_WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export type Handedness = "Left" | "Right";

export type HandTrackerStatus =
  | "idle"
  | "requesting-permission"
  | "loading-model"
  | "running"
  | "denied"
  | "unavailable"
  | "error"
  | "stopped";

export interface TrackedHand {
  handedness: Handedness;
  score: number;
  landmarks: LandmarkLike[];
  rawLandmarks: LandmarkLike[];
  pinchDistance: number;
  palmScale: number;
}

export interface HandTrackingFrame {
  timestampMs: number;
  videoTimeSeconds: number;
  hands: TrackedHand[];
  inferenceMs: number;
}

export interface HandTrackerCallbacks {
  onFrame?: (frame: HandTrackingFrame) => void;
  onStatus?: (status: HandTrackerStatus, message: string) => void;
  onError?: (error: Error) => void;
}

function distance25d(a: LandmarkLike, b: LandmarkLike): number {
  const dz = (a.z - b.z) * 0.35;
  return Math.hypot(a.x - b.x, a.y - b.y, dz);
}

function copyLandmarks(
  landmarks: ReadonlyArray<LandmarkLike>,
): LandmarkLike[] {
  return landmarks.map((landmark) => ({
    x: landmark.x,
    y: landmark.y,
    z: landmark.z,
    visibility: landmark.visibility,
  }));
}

function waitForVideoMetadata(
  video: HTMLVideoElement,
  generationIsCurrent: () => boolean,
): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      video.removeEventListener("loadedmetadata", handleReady);
      video.removeEventListener("error", handleError);
    };

    const handleReady = (): void => {
      cleanup();

      if (!generationIsCurrent()) {
        reject(new Error("Camera startup was cancelled."));
        return;
      }

      resolve();
    };

    const handleError = (): void => {
      cleanup();
      reject(new Error("The webcam video stream could not be opened."));
    };

    video.addEventListener("loadedmetadata", handleReady, {
      once: true,
    });
    video.addEventListener("error", handleError, {
      once: true,
    });
  });
}

async function openCameraStream(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 360 },
        frameRate: { ideal: 30 },
      },
    });
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (
      name === "NotAllowedError" ||
      name === "PermissionDeniedError" ||
      name === "SecurityError"
    ) {
      throw err;
    }
    // Retry with minimal constraints for webcams that reject facingMode/resolution/fps
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: true,
    });
  }
}

/**
 * StrictMode-safe MediaPipe controller. It owns the webcam stream,
 * HandLandmarker, requestAnimationFrame loop and landmark filters.
 */
export class HandTracker {
  private readonly video: HTMLVideoElement;
  private readonly callbacks: Required<HandTrackerCallbacks>;

  private handLandmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private animationFrame = 0;

  private status: HandTrackerStatus = "idle";
  private running = false;
  private disposed = false;
  private generation = 0;

  private lastVideoTime = -1;
  private lastTimestampMs = -1;

  private readonly filters = new Map<
    Handedness,
    LandmarkOneEuroFilter
  >();
  private readonly lastSeenMs = new Map<Handedness, number>();

  public constructor(
    video: HTMLVideoElement,
    callbacks: HandTrackerCallbacks = {},
  ) {
    this.video = video;
    this.callbacks = {
      onFrame: callbacks.onFrame ?? (() => undefined),
      onStatus: callbacks.onStatus ?? (() => undefined),
      onError: callbacks.onError ?? (() => undefined),
    };

    this.video.muted = true;
    this.video.autoplay = true;
    this.video.playsInline = true;
  }

  public static isSupported(): boolean {
    return Boolean(
      navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === "function",
    );
  }

  public get currentStatus(): HandTrackerStatus {
    return this.status;
  }

  public get isRunning(): boolean {
    return this.running;
  }

  private setStatus(
    status: HandTrackerStatus,
    message: string,
  ): void {
    this.status = status;
    this.callbacks.onStatus(status, message);
  }

  public async start(): Promise<boolean> {
    if (this.disposed) {
      throw new Error("This HandTracker instance has been disposed.");
    }

    if (this.running) {
      return true;
    }

    if (!HandTracker.isSupported()) {
      this.setStatus(
        "unavailable",
        "Webcam access requires HTTPS or a supported browser.",
      );
      return false;
    }

    const generation = ++this.generation;

    try {
      this.setStatus(
        "requesting-permission",
        "Requesting camera permission",
      );

      const stream = await openCameraStream();

      if (generation !== this.generation || this.disposed) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return false;
      }

      this.stream = stream;
      this.video.srcObject = stream;

      await waitForVideoMetadata(
        this.video,
        () =>
          generation === this.generation && !this.disposed,
      );

      await this.video.play();

      this.setStatus(
        "loading-model",
        "Loading biometric hand model",
      );

      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(LOCAL_WASM_URL);
      } catch {
        vision = await FilesetResolver.forVisionTasks(CDN_WASM_URL);
      }

      if (generation !== this.generation || this.disposed) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return false;
      }

      try {
        this.handLandmarker =
          await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.45,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
      } catch {
        this.handLandmarker =
          await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.45,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
      }

      if (generation !== this.generation || this.disposed) {
        this.handLandmarker.close();
        this.handLandmarker = null;
        if (generation === this.generation) {
          this.stopStream();
        } else {
          for (const track of stream.getTracks()) {
            track.stop();
          }
        }
        return false;
      }

      this.lastVideoTime = -1;
      this.lastTimestampMs = -1;
      this.running = true;

      this.setStatus("running", "Biometric tracking online");
      this.animationFrame = requestAnimationFrame(this.detectFrame);

      return true;
    } catch (unknownError) {
      if (generation !== this.generation) {
        return false;
      }
      this.running = false;
      this.stopStream();

      const error =
        unknownError instanceof Error
          ? unknownError
          : new Error("Hand tracking failed to start.");

      const permissionDenied =
        error.name === "NotAllowedError" ||
        error.name === "PermissionDeniedError" ||
        error.name === "SecurityError";

      if (permissionDenied) {
        this.setStatus(
          "denied",
          "Camera permission blocked — allow camera access or open preview in a new tab.",
        );
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        this.setStatus(
          "unavailable",
          "No webcam detected on this device.",
        );
      } else if (error.name === "NotReadableError" || error.name === "TrackStartError") {
        this.setStatus(
          "error",
          "Camera is busy in another app or tab.",
        );
      } else {
        this.setStatus(
          "error",
          "Hand tracking could not initialize. Mouse Studio remains available.",
        );
      }

      this.callbacks.onError(error);
      return false;
    }
  }

  private detectFrame = (): void => {
    if (
      !this.running ||
      this.disposed ||
      !this.handLandmarker
    ) {
      return;
    }

    if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      if (this.video.currentTime < this.lastVideoTime) {
        // Stream looped or restarted; reset monotonic gate so tracking resumes cleanly.
        this.lastVideoTime = -1;
      }
      if (this.video.currentTime > this.lastVideoTime) {
      const videoTime = this.video.currentTime;
      const timestampMs = Math.max(
        performance.now(),
        this.lastTimestampMs + 0.001,
      );

      this.lastVideoTime = videoTime;
      this.lastTimestampMs = timestampMs;

      const started = performance.now();

      try {
        const result = this.handLandmarker.detectForVideo(
          this.video,
          timestampMs,
        );

        const frame = this.buildFrame(
          result,
          timestampMs,
          videoTime,
          performance.now() - started,
        );

        this.callbacks.onFrame(frame);
      } catch (unknownError) {
        const error =
          unknownError instanceof Error
            ? unknownError
            : new Error("MediaPipe frame inference failed.");

        this.callbacks.onError(error);
      }
      }
    }

    this.animationFrame = requestAnimationFrame(this.detectFrame);
  };

  private buildFrame(
    result: HandLandmarkerResult,
    timestampMs: number,
    videoTimeSeconds: number,
    inferenceMs: number,
  ): HandTrackingFrame {
    const bySide = new Map<Handedness, TrackedHand>();

    for (let i = 0; i < result.landmarks.length; i += 1) {
      const source = result.landmarks[i];
      const category = result.handedness[i]?.[0];

      if (!source || source.length < 21) {
        continue;
      }

      const categoryName =
        category?.categoryName ?? category?.displayName ?? "Right";

      /*
       * MediaPipe receives the un-mirrored webcam frame while our UI and NDC
       * coordinates are mirrored like a selfie mirror, so physical Left/Right
       * invert relative to MediaPipe's mirrored assumption.
       */
      const handedness: Handedness =
        categoryName.toLowerCase() === "left"
          ? "Right"
          : "Left";

      const score = category?.score ?? 0;
      const existing = bySide.get(handedness);
      if (existing && existing.score >= score) {
        continue;
      }

      let filter = this.filters.get(handedness);

      if (!filter) {
        filter = new LandmarkOneEuroFilter(21, {
          minCutoff: 1.05,
          beta: 0.038,
          derivativeCutoff: 1,
          initialFrequency: 60,
        });

        this.filters.set(handedness, filter);
      }

      const previousSeen = this.lastSeenMs.get(handedness) ?? 0;
      if (timestampMs - previousSeen > 350) {
        filter.reset();
      }
      this.lastSeenMs.set(handedness, timestampMs);

      const rawLandmarks = copyLandmarks(source);
      const landmarks = filter.filter(
        rawLandmarks,
        timestampMs,
      );

      const palmScale = Math.max(
        1e-5,
        Math.hypot(
          landmarks[0].x - landmarks[9].x,
          landmarks[0].y - landmarks[9].y,
        ),
      );

      const pinchDistance =
        distance25d(landmarks[4], landmarks[8]) / palmScale;

      bySide.set(handedness, {
        handedness,
        score,
        landmarks,
        rawLandmarks,
        pinchDistance,
        palmScale,
      });
    }

    return {
      timestampMs,
      videoTimeSeconds,
      hands: Array.from(bySide.values()),
      inferenceMs,
    };
  }

  public stop(): void {
    if (this.disposed) {
      return;
    }

    this.generation += 1;
    this.running = false;
    cancelAnimationFrame(this.animationFrame);

    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }

    this.stopStream();

    for (const filter of this.filters.values()) {
      filter.reset();
    }

    this.filters.clear();
    this.lastSeenMs.clear();
    this.lastVideoTime = -1;
    this.lastTimestampMs = -1;

    this.setStatus("stopped", "Hand tracking stopped");
  }

  private stopStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    this.video.pause();
    this.video.srcObject = null;
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.stop();
    this.disposed = true;
  }

  /**
   * Draws the mirrored 21-point metallic rose-bronze & eucalyptus-sage skeleton
   * used by the Biometric Vision PiP. The canvas sits above the mirrored webcam.
   */
  public static drawOverlay(
    canvas: HTMLCanvasElement,
    frame: HandTrackingFrame | null,
    gestureLabels: Partial<Record<Handedness, string>> = {},
  ): void {
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const width = canvas.width;
    const height = canvas.height;

    context.clearRect(0, 0, width, height);

    if (!frame) {
      return;
    }

    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";

    for (const hand of frame.hands) {
      const color =
        hand.handedness === "Right"
          ? "#e59a3c"
          : "#3ec98a";

      context.strokeStyle = color;
      context.fillStyle = color;
      context.shadowColor = color;
      context.shadowBlur = 9;
      context.lineWidth = Math.max(1.5, width / 250);

      for (const [from, to] of HAND_CONNECTIONS) {
        const a = hand.landmarks[from];
        const b = hand.landmarks[to];

        if (!a || !b) {
          continue;
        }

        context.beginPath();
        context.moveTo((1 - a.x) * width, a.y * height);
        context.lineTo((1 - b.x) * width, b.y * height);
        context.stroke();
      }

      for (let i = 0; i < hand.landmarks.length; i += 1) {
        const landmark = hand.landmarks[i];
        const radius =
          i === 4 || i === 8
            ? Math.max(3.2, width / 72)
            : Math.max(1.8, width / 115);

        context.beginPath();
        context.arc(
          (1 - landmark.x) * width,
          landmark.y * height,
          radius,
          0,
          Math.PI * 2,
        );
        context.fill();
      }

      const thumb = hand.landmarks[4];
      const index = hand.landmarks[8];

      context.strokeStyle =
        hand.pinchDistance < 0.42 ? "#f1f5f9" : color;
      context.lineWidth = Math.max(2, width / 105);
      context.beginPath();
      context.moveTo((1 - thumb.x) * width, thumb.y * height);
      context.lineTo((1 - index.x) * width, index.y * height);
      context.stroke();

      const wrist = hand.landmarks[0];
      const label =
        gestureLabels[hand.handedness] ??
        `${hand.handedness.toUpperCase()} TRACKING`;

      const labelX = Math.min(
        width - 132,
        Math.max(6, (1 - wrist.x) * width - 58),
      );
      const labelY = Math.min(
        height - 23,
        Math.max(6, wrist.y * height + 12),
      );

      context.shadowBlur = 0;
      context.fillStyle = "rgba(0, 0, 0, 0.85)";
      context.fillRect(labelX, labelY, 126, 19);

      context.strokeStyle = color;
      context.lineWidth = 1;
      context.strokeRect(labelX, labelY, 126, 19);

      context.fillStyle = color;
      context.font = "600 9px 'JetBrains Mono', monospace";
      context.textBaseline = "middle";
      context.fillText(
        label.slice(0, 20),
        labelX + 6,
        labelY + 10,
      );

      context.shadowColor = color;
      context.shadowBlur = 9;
    }

    context.restore();
  }
}
