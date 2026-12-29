import { parseVoiceIntent, type VoiceIntent } from "../utils/voiceIntent";

export type VoiceStatus =
  | "unsupported"
  | "idle"
  | "starting"
  | "listening"
  | "error"
  | "stopped";

export type VoiceLang = "en-US" | "en-IN" | "en-GB";

export interface VoiceCommanderCallbacks {
  onIntent?: (intent: VoiceIntent, transcript: string) => void;
  onUnmatched?: (transcript: string) => void;
  onStatus?: (status: VoiceStatus, message: string) => void;
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onSpeechActive?: (speaking: boolean) => void;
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
  onaudiostart?: ((event: Event) => void) | null;
  onsoundstart?: ((event: Event) => void) | null;
  onspeechstart?: ((event: Event) => void) | null;
  onspeechend?: ((event: Event) => void) | null;
  onnomatch?: ((event: Event) => void) | null;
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

const SAME_COMMAND_COOLDOWN_MS = 220;
const NUMERIC_SETTLE_MS = 120;
const START_WATCHDOG_MS = 2800;
const MAX_RESTART_RETRIES = 10;

const DEFERRED_INTERIM_TYPES = new Set<VoiceIntent["type"]>([
  "wind-speed",
  "aoa",
  "slicer-layer",
  "query",
]);

const FINAL_ONLY_TYPES = new Set<VoiceIntent["type"]>([
  "reset",
  "export-stl",
  "export-glb",
  "export-svg-ribs",
  "save-slot",
]);

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function splitWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/**
 * Low-Latency Spatial Voice Co-Pilot (silent execution — zero bot voice):
 * - Always instantiates a fresh SpeechRecognition object on restart (prevents hung Chromium sockets)
 * - Tracks live hardware lifecycle: starting -> audio ready -> hearing speech -> live words
 * - Start watchdog auto-recovers if Chromium stalls opening the mic stream
 * - Per-slot word-offset consumption guarantees every command runs strictly ONCE and immediately
 */
export class VoiceCommander {
  private readonly callbacks: Required<VoiceCommanderCallbacks>;
  private recognition: SpeechRecognitionLike | null = null;
  private status: VoiceStatus = "idle";
  private langMode: VoiceLang = "en-US";
  private listeningRequested = false;
  private disposed = false;

  private restartTimer: number | null = null;
  private interimTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private restartAttempts = 0;

  private activeResultIndex = -1;
  private consumedWordsInSlot = 0;
  private slotHadMatch = false;
  private lastSignature = "";
  private lastFiredAt = 0;
  private lastEmittedRaw = "";
  private speaking = false;

  public constructor(callbacks: VoiceCommanderCallbacks = {}) {
    this.callbacks = {
      onIntent: callbacks.onIntent ?? (() => undefined),
      onUnmatched: callbacks.onUnmatched ?? (() => undefined),
      onStatus: callbacks.onStatus ?? (() => undefined),
      onTranscript: callbacks.onTranscript ?? (() => undefined),
      onSpeechActive: callbacks.onSpeechActive ?? (() => undefined),
    };

    if (!VoiceCommander.isSupported()) {
      this.setStatus(
        "unsupported",
        "Voice unsupported in this browser (use Chrome or Edge).",
      );
    }
  }

  public static isSupported(): boolean {
    return getSpeechConstructor() !== null;
  }

  public get currentStatus(): VoiceStatus {
    return this.status;
  }

  public get currentLang(): VoiceLang {
    return this.langMode;
  }

  public get isListening(): boolean {
    return this.status === "listening" || this.status === "starting";
  }

  public setLanguage(mode: VoiceLang): void {
    if (this.langMode === mode) return;
    this.langMode = mode;
    if (this.listeningRequested) {
      this.teardownInstance(true);
      this.launchFreshInstance();
    }
  }

  private setStatus(status: VoiceStatus, message: string): void {
    this.status = status;
    this.callbacks.onStatus(status, message);
  }

  private setSpeaking(active: boolean): void {
    if (this.speaking === active) return;
    this.speaking = active;
    this.callbacks.onSpeechActive(active);
  }

  public start(): boolean {
    if (this.disposed) return false;
    if (!getSpeechConstructor()) {
      this.setStatus(
        "unsupported",
        "Voice unsupported in this browser (use Chrome or Edge).",
      );
      return false;
    }
    if (this.listeningRequested && this.recognition) return true;

    this.listeningRequested = true;
    this.restartAttempts = 0;
    this.activeResultIndex = -1;
    this.consumedWordsInSlot = 0;
    this.slotHadMatch = false;
    this.lastEmittedRaw = "";
    this.clearTimers();

    return this.launchFreshInstance();
  }

  private launchFreshInstance(): boolean {
    if (this.disposed || !this.listeningRequested) return false;
    const Constructor = getSpeechConstructor();
    if (!Constructor) return false;

    this.teardownInstance(true);

    try {
      const instance = new Constructor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = this.langMode;
      instance.maxAlternatives = 3;

      const startedAt = performance.now();

      const markHot = (evName: string): void => {
        if (this.disposed || this.recognition !== instance) return;
        this.clearWatchdog();
        this.restartAttempts = 0;
        if (this.status !== "listening") {
          console.debug(`[Voice] ${evName} in ${Math.round(performance.now() - startedAt)}ms`);
          this.setStatus("listening", "Ready — speak now");
        }
      };

      instance.onstart = () => markHot("onstart");
      instance.onaudiostart = () => markHot("onaudiostart");
      instance.onsoundstart = () => {
        if (this.disposed || this.recognition !== instance) return;
        markHot("onsoundstart");
        this.setSpeaking(true);
      };
      instance.onspeechstart = () => {
        if (this.disposed || this.recognition !== instance) return;
        markHot("onspeechstart");
        this.setSpeaking(true);
      };
      instance.onspeechend = () => {
        if (this.disposed || this.recognition !== instance) return;
        this.setSpeaking(false);
      };
      instance.onnomatch = () => {
        if (this.disposed || this.recognition !== instance) return;
        this.setSpeaking(false);
      };

      instance.onresult = (event: RecognitionEventLike): void => {
        if (this.disposed || this.recognition !== instance) return;
        markHot("onresult");
        this.setSpeaking(true);

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const primary = result?.[0];
          if (!primary) continue;
          const rawPrimary = primary.transcript.trim();
          if (!rawPrimary) continue;

          if (i !== this.activeResultIndex) {
            this.activeResultIndex = i;
            this.consumedWordsInSlot = 0;
            this.slotHadMatch = false;
          }

          if (rawPrimary !== this.lastEmittedRaw) {
            this.lastEmittedRaw = rawPrimary;
            this.callbacks.onTranscript(rawPrimary, result.isFinal);
          }

          const totalPrimaryWords = splitWords(rawPrimary).length;
          if (totalPrimaryWords < this.consumedWordsInSlot) {
            this.consumedWordsInSlot = 0;
          }

          if (result.isFinal) {
            this.clearInterimTimer();
            this.setSpeaking(false);
            let matchedFinal = false;

            for (let a = 0; a < result.length && !matchedFinal; a += 1) {
              const altRaw = result[a]?.transcript?.trim();
              if (!altRaw) continue;
              const words = splitWords(altRaw);
              const candidates: string[] = [];

              if (words.length > this.consumedWordsInSlot) {
                candidates.push(words.slice(this.consumedWordsInSlot).join(" "));
              }
              // Only fall back to sliding tail if NOTHING in this slot executed during interim
              if (!this.slotHadMatch) {
                if (words.length >= 2) {
                  candidates.push(words.slice(-Math.min(4, words.length)).join(" "));
                }
                if (words.length >= 1) {
                  candidates.push(words[words.length - 1]);
                }
              }

              for (const cand of candidates) {
                const intent = parseVoiceIntent(cand);
                if (intent && this.fireIntent(intent, cand)) {
                  this.slotHadMatch = true;
                  matchedFinal = true;
                  break;
                }
              }
            }

            if (!matchedFinal && !this.slotHadMatch) {
              this.callbacks.onUnmatched(rawPrimary);
            }

            this.activeResultIndex = -1;
            this.consumedWordsInSlot = 0;
            this.slotHadMatch = false;
            this.lastEmittedRaw = "";
          } else {
            // Instant 0ms interim execution across ALL alternatives
            let firedNow = false;
            let deferred: { intent: VoiceIntent; text: string; wordsLen: number } | null = null;

            for (let a = 0; a < result.length && !firedNow; a += 1) {
              const altRaw = result[a]?.transcript?.trim();
              if (!altRaw) continue;
              const words = splitWords(altRaw);
              if (words.length <= this.consumedWordsInSlot) continue;

              const fresh = words.slice(this.consumedWordsInSlot).join(" ");
              const intent = parseVoiceIntent(fresh);
              if (!intent) continue;
              if (FINAL_ONLY_TYPES.has(intent.type)) continue;

              if (DEFERRED_INTERIM_TYPES.has(intent.type)) {
                deferred = { intent, text: fresh, wordsLen: words.length };
                break;
              }

              if (this.fireIntent(intent, fresh)) {
                this.consumedWordsInSlot = words.length;
                this.slotHadMatch = true;
                firedNow = true;
                break;
              }
            }

            this.clearInterimTimer();
            if (!firedNow && deferred) {
              const target = deferred;
              this.interimTimer = window.setTimeout(() => {
                this.interimTimer = null;
                if (this.fireIntent(target.intent, target.text)) {
                  this.consumedWordsInSlot = target.wordsLen;
                  this.slotHadMatch = true;
                }
              }, NUMERIC_SETTLE_MS);
            }
          }
        }
      };

      instance.onerror = (event: RecognitionErrorEventLike): void => {
        if (this.disposed || this.recognition !== instance) return;
        this.clearWatchdog();
        this.setSpeaking(false);

        const fatal =
          event.error === "not-allowed" ||
          event.error === "service-not-allowed" ||
          event.error === "audio-capture";
        if (fatal) {
          this.listeningRequested = false;
          this.teardownInstance(true);
          this.setStatus(
            "error",
            event.error === "audio-capture"
              ? "No microphone detected."
              : "Microphone permission blocked in browser settings.",
          );
          return;
        }
        if (event.error === "network") {
          this.setStatus("error", "Speech cloud unreachable (network/VPN check).");
          return;
        }
        // no-speech / aborted are normal idle pauses — let onend launch a fresh instance seamlessly
      };

      instance.onend = (): void => {
        if (this.disposed || this.recognition !== instance) return;
        this.clearWatchdog();
        this.setSpeaking(false);
        this.recognition = null;

        if (!this.listeningRequested) {
          this.setStatus("stopped", "Microphone muted");
          return;
        }

        this.clearRestartTimer();
        if (this.restartAttempts >= MAX_RESTART_RETRIES) {
          this.listeningRequested = false;
          this.setStatus(
            "error",
            "Mic stopped responding — click Voice to restart.",
          );
          return;
        }

        const delayMs = this.restartAttempts === 0 ? 15 : 80 * this.restartAttempts;
        this.restartAttempts += 1;
        this.restartTimer = window.setTimeout(() => {
          this.restartTimer = null;
          if (!this.disposed && this.listeningRequested) {
            this.launchFreshInstance();
          }
        }, delayMs);
      };

      this.recognition = instance;
      this.setStatus("starting", "Opening mic…");

      // Watchdog: if Chromium hangs >2.8s without firing onaudiostart/onstart, abort & retry fresh
      this.clearWatchdog();
      this.watchdogTimer = window.setTimeout(() => {
        this.watchdogTimer = null;
        if (
          !this.disposed &&
          this.listeningRequested &&
          this.recognition === instance &&
          this.status === "starting"
        ) {
          console.debug("[Voice] Startup watchdog triggered — relaunching fresh instance");
          this.launchFreshInstance();
        }
      }, START_WATCHDOG_MS);

      instance.start();
      return true;
    } catch {
      this.listeningRequested = false;
      this.teardownInstance(true);
      this.setStatus("error", "Could not open microphone.");
      return false;
    }
  }

  private fireIntent(intent: VoiceIntent, labelTranscript: string): boolean {
    const signature = JSON.stringify(intent);
    const now = performance.now();
    if (signature === this.lastSignature && now - this.lastFiredAt < SAME_COMMAND_COOLDOWN_MS) {
      return false;
    }
    this.lastSignature = signature;
    this.lastFiredAt = now;
    this.callbacks.onIntent(intent, labelTranscript);
    return true;
  }

  private teardownInstance(abort: boolean): void {
    const target = this.recognition;
    this.recognition = null;
    if (!target) return;
    target.onstart = null;
    target.onaudiostart = null;
    target.onsoundstart = null;
    target.onspeechstart = null;
    target.onspeechend = null;
    target.onnomatch = null;
    target.onend = null;
    target.onerror = null;
    target.onresult = null;
    try {
      if (abort) target.abort();
      else target.stop();
    } catch {
      // Ignore teardown races.
    }
  }

  public stop(): void {
    this.listeningRequested = false;
    this.clearTimers();
    this.setSpeaking(false);
    this.teardownInstance(false);
    if (VoiceCommander.isSupported() && !this.disposed) {
      this.setStatus("stopped", "Microphone muted");
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private clearInterimTimer(): void {
    if (this.interimTimer !== null) {
      window.clearTimeout(this.interimTimer);
      this.interimTimer = null;
    }
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearRestartTimer();
    this.clearInterimTimer();
    this.clearWatchdog();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeningRequested = false;
    this.clearTimers();
    this.setSpeaking(false);
    this.teardownInstance(true);
  }
}
