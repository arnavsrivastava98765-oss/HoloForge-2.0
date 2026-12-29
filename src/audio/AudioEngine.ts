import { clamp01 } from "../utils/math";

interface AudioWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

/**
 * 100% client-side synthesized sci-fi sound engine built on the Web Audio API.
 * Lazily unlocks on user interaction and synthesizes subtle UI ticks, gesture
 * lock chimes, export confirmations, and a reactive wind-tunnel turbine bed.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windBandpass: BiquadFilterNode | null = null;
  private windLowpass: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private muted = false;
  private windEnabled = false;
  private windSpeedKmh = 120;
  private windBuffet = 0;
  private lastDetentAt = 0;
  private disposed = false;

  public get isMuted(): boolean {
    return this.muted;
  }

  private getAudioConstructor(): typeof AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }
    const audioWindow = window as AudioWindow;
    return window.AudioContext ?? audioWindow.webkitAudioContext ?? null;
  }

  private ensureContext(allowCreate: boolean): AudioContext | null {
    if (this.disposed || this.muted) {
      return null;
    }

    if (!this.context) {
      if (!allowCreate) {
        return null;
      }

      const Constructor = this.getAudioConstructor();
      if (!Constructor) {
        return null;
      }

      const context = new Constructor();
      const master = context.createGain();
      master.gain.value = 0.7;
      master.connect(context.destination);

      this.context = context;
      this.masterGain = master;
      this.setupWindBed(context, master);
    }

    if (this.context.state === "suspended") {
      void this.context.resume().catch(() => undefined);
    }

    return this.context;
  }

  private setupWindBed(context: AudioContext, master: GainNode): void {
    const seconds = 2;
    const sampleCount = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
    const channel = buffer.getChannelData(0);

    // Filtered pink-leaning noise for a smooth turbine airbed.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < sampleCount; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      channel[i] = (b0 + b1 + b2 + white * 0.06) * 0.65;
    }

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const bandpass = context.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 260;
    bandpass.Q.value = 1.15;

    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 920;

    const windGain = context.createGain();
    windGain.gain.value = 0;

    source.connect(bandpass);
    bandpass.connect(lowpass);
    lowpass.connect(windGain);
    windGain.connect(master);
    source.start();

    this.windSource = source;
    this.windBandpass = bandpass;
    this.windLowpass = lowpass;
    this.windGain = windGain;
  }

  public unlock(): void {
    this.ensureContext(true);
    this.syncWindNodes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;

    if (muted && this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
      }
      return;
    }

    if (!muted) {
      const context = this.ensureContext(true);
      if (context && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.7, context.currentTime, 0.04);
        this.syncWindNodes();
        this.playTick();
      }
    }
  }

  public updateWind(enabled: boolean, speedKmh: number, buffet01 = 0): void {
    this.windEnabled = enabled;
    this.windSpeedKmh = speedKmh;
    this.windBuffet = clamp01(buffet01);

    if (enabled && !this.muted) {
      this.ensureContext(true);
    }
    this.syncWindNodes();
  }

  private syncWindNodes(): void {
    if (!this.context || !this.windGain || !this.windBandpass || !this.windLowpass) {
      return;
    }

    const now = this.context.currentTime;
    const speedFactor = clamp01((this.windSpeedKmh - 20) / 280);
    const buffet = this.windBuffet;

    if (!this.windEnabled || this.muted) {
      this.windGain.gain.setTargetAtTime(0, now, 0.14);
      return;
    }

    const targetGain = 0.022 + speedFactor * 0.062 + buffet * 0.028;
    const centerHz = 180 + speedFactor * 480 + buffet * 160;
    const cutoffHz = 620 + speedFactor * 1450 + buffet * 480;

    this.windGain.gain.setTargetAtTime(targetGain, now, 0.12);
    this.windBandpass.frequency.setTargetAtTime(centerHz, now, 0.12);
    this.windLowpass.frequency.setTargetAtTime(cutoffHz, now, 0.12);
  }

  /** Subtle mechanical detent tick pitched by normalized slider/control value (0..1). */
  public playDetent(norm01 = 0.5): void {
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (nowMs - this.lastDetentAt < 38) {
      return;
    }
    this.lastDetentAt = nowMs;

    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    const n = clamp01(norm01);

    osc.type = "triangle";
    osc.frequency.setValueAtTime(920 + n * 620, now);
    osc.frequency.exponentialRampToValueAtTime(480 + n * 240, now + 0.022);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.024, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /** Soft crystalline glass shimmer played on preset/material/compare reveals. */
  public playShimmer(): void {
    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const notes = [1046.5, 1318.5, 1567.98];
    notes.forEach((hz, i) => {
      const start = now + i * 0.028;
      const osc = context.createOscillator();
      const gain = context.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.022, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  public playTick(): void {
    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.042);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playChime(): void {
    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const notes = [880, 1318.5];

    notes.forEach((frequency, index) => {
      const start = now + index * 0.065;
      const osc = context.createOscillator();
      const gain = context.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.075, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public playOptimizeSweep(): void {
    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.65);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playExport(): void {
    const context = this.ensureContext(true);
    if (!context || !this.masterGain) {
      return;
    }

    const now = context.currentTime;
    const notes = [659.25, 880, 1174.66];

    notes.forEach((frequency, index) => {
      const start = now + index * 0.055;
      const osc = context.createOscillator();
      const gain = context.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(frequency, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.07, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    if (this.windSource) {
      try {
        this.windSource.stop();
      } catch {
        // Ignore already-stopped source.
      }
      this.windSource.disconnect();
      this.windSource = null;
    }

    this.windBandpass?.disconnect();
    this.windLowpass?.disconnect();
    this.windGain?.disconnect();
    this.masterGain?.disconnect();

    if (this.context) {
      void this.context.close().catch(() => undefined);
      this.context = null;
    }
  }
}
