export type VoiceCommand =
  | "wind"
  | "heatmap"
  | "symmetry"
  | "optimize"
  | "slice"
  | "export"
  | "undo"
  | "reset";

export type VoiceStatus =
  | "unsupported"
  | "idle"
  | "starting"
  | "listening"
  | "error"
  | "stopped";

export interface VoiceCommanderCallbacks {
  onCommand?: (command: VoiceCommand, transcript: string) => void;
  onStatus?: (status: VoiceStatus, message: string) => void;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
}

interface RecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface RecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  readonly [index: number]: RecognitionAlternativeLike;
}

interface RecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: RecognitionResultLike;
}

interface RecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: RecognitionResultListLike;
}

interface RecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((event: Event) => void) | null;
  onend: ((event: Event) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onresult: ((event: RecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

const COMMAND_PATTERNS: ReadonlyArray<{
  command: VoiceCommand;
  pattern: RegExp;
}> = [
  { command: "wind", pattern: /\b(wind\s*tunnel|airflow|air\s*flow|wind)\b/i },
  { command: "heatmap", pattern: /\b(heatmap|heat\s*map|stress|pressure|thermal)\b/i },
  { command: "symmetry", pattern: /\b(symmetry|mirror)\b/i },
  { command: "optimize", pattern: /\b(optimize|optimise|streamline|auto\s*streamline)\b/i },
  { command: "slice", pattern: /\b(slice|slicer|layers|layer)\b/i },
  { command: "export", pattern: /\b(export|download|stl)\b/i },
  { command: "undo", pattern: /\b(undo|step\s*back)\b/i },
  { command: "reset", pattern: /\b(reset|restore)\b/i },
];

const COMMAND_DEBOUNCE_MS = 1100;
const MAX_RESTART_RETRIES = 4;
const NEGATION_PATTERN = /\b(don'?t|do\s+not|never|avoid|cancel|skip|no)\b/i;

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const speechWindow = window as SpeechWindow;
  return (
    speechWindow.SpeechRecognition ??
    speechWindow.webkitSpeechRecognition ??
    null
  );
}

/**
 * Browser-native SpeechRecognition wrapper with graceful degradation and
 * command debouncing so a single spoken phrase never double-triggers.
 */
export class VoiceCommander {
  private readonly callbacks: Required<VoiceCommanderCallbacks>;

  private recognition: SpeechRecognitionLike | null = null;
  private status: VoiceStatus = "idle";
  private listeningRequested = false;
  private disposed = false;
  private restartTimer: number | null = null;
  private restartAttempts = 0;

  private lastCommand: VoiceCommand | null = null;
  private lastCommandTimestamp = 0;

  public constructor(callbacks: VoiceCommanderCallbacks = {}) {
    this.callbacks = {
      onCommand: callbacks.onCommand ?? (() => undefined),
      onStatus: callbacks.onStatus ?? (() => undefined),
      onTranscript: callbacks.onTranscript ?? (() => undefined),
    };

    if (!VoiceCommander.isSupported()) {
      this.setStatus(
        "unsupported",
        "Voice commands unavailable in this browser.",
      );
    }
  }

  public static isSupported(): boolean {
    return getSpeechConstructor() !== null;
  }

  public get currentStatus(): VoiceStatus {
    return this.status;
  }

  public get isListening(): boolean {
    return this.status === "listening" || this.status === "starting";
  }

  private setStatus(status: VoiceStatus, message: string): void {
    this.status = status;
    this.callbacks.onStatus(status, message);
  }

  public start(): boolean {
    if (this.disposed) {
      return false;
    }

    const Constructor = getSpeechConstructor();
    if (!Constructor) {
      this.setStatus(
        "unsupported",
        "SpeechRecognition is not supported in this browser.",
      );
      return false;
    }

    if (this.listeningRequested && this.recognition) {
      return true;
    }

    this.listeningRequested = true;
    this.clearRestartTimer();

    try {
      const instance = new Constructor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = "en-US";
      instance.maxAlternatives = 1;

      instance.onstart = (): void => {
        if (this.disposed || this.recognition !== instance) {
          return;
        }
        this.restartAttempts = 0;
        this.setStatus("listening", "Voice co-pilot listening");
      };

      instance.onresult = (event: RecognitionEventLike): void => {
        if (this.disposed || this.recognition !== instance) {
          return;
        }

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const primary = result?.[0];
          if (!primary) {
            continue;
          }

          const transcript = primary.transcript.trim();
          if (!transcript) {
            continue;
          }

          this.callbacks.onTranscript(transcript, result.isFinal);
          if (result.isFinal) {
            this.matchAndEmit(transcript);
          }
        }
      };

      instance.onerror = (event: RecognitionErrorEventLike): void => {
        if (this.disposed || this.recognition !== instance) {
          return;
        }

        const fatal =
          event.error === "not-allowed" ||
          event.error === "service-not-allowed" ||
          event.error === "audio-capture";

        if (fatal) {
          this.listeningRequested = false;
          this.recognition = null;
          this.setStatus(
            "error",
            event.error === "audio-capture"
              ? "No microphone detected."
              : "Microphone permission denied.",
          );
          return;
        }

        if (event.error !== "no-speech" && event.error !== "aborted") {
          this.setStatus("error", `Voice link notice: ${event.error}`);
        }
      };

      instance.onend = (): void => {
        if (this.disposed || this.recognition !== instance) {
          return;
        }

        if (!this.listeningRequested) {
          this.recognition = null;
          this.setStatus("stopped", "Voice co-pilot muted");
          return;
        }

        this.clearRestartTimer();
        if (this.restartAttempts >= MAX_RESTART_RETRIES) {
          this.listeningRequested = false;
          this.recognition = null;
          this.setStatus(
            "error",
            "Voice recognition ended repeatedly — click mic to retry.",
          );
          return;
        }
        const delayMs = 240 * Math.pow(2, this.restartAttempts);
        this.restartAttempts += 1;
        this.restartTimer = window.setTimeout(() => {
          if (!this.disposed && this.listeningRequested) {
            try {
              instance.start();
            } catch {
              this.recognition = null;
              this.start();
            }
          }
        }, delayMs);
      };

      this.recognition = instance;
      this.setStatus("starting", "Initializing voice link");
      instance.start();
      return true;
    } catch {
      this.listeningRequested = false;
      this.recognition = null;
      this.setStatus("error", "Could not start SpeechRecognition.");
      return false;
    }
  }

  private matchAndEmit(transcript: string): void {
    if (NEGATION_PATTERN.test(transcript)) {
      return;
    }
    const now = performance.now();

    for (const entry of COMMAND_PATTERNS) {
      if (!entry.pattern.test(transcript)) {
        continue;
      }

      if (
        this.lastCommand === entry.command &&
        now - this.lastCommandTimestamp < COMMAND_DEBOUNCE_MS
      ) {
        return;
      }

      this.lastCommand = entry.command;
      this.lastCommandTimestamp = now;
      this.callbacks.onCommand(entry.command, transcript);
      return;
    }
  }

  public stop(): void {
    this.listeningRequested = false;
    this.clearRestartTimer();

    if (this.recognition) {
      const target = this.recognition;
      this.recognition = null;
      try {
        target.stop();
      } catch {
        // Ignore invalid-state stop calls during rapid teardown.
      }
    }

    if (VoiceCommander.isSupported() && !this.disposed) {
      this.setStatus("stopped", "Voice co-pilot offline");
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }

    this.listeningRequested = false;
    this.clearRestartTimer();

    if (this.recognition) {
      const target = this.recognition;
      this.recognition = null;
      target.onstart = null;
      target.onend = null;
      target.onerror = null;
      target.onresult = null;
      try {
        target.abort();
      } catch {
        // Ignore teardown race.
      }
    }

    this.disposed = true;
  }
}
