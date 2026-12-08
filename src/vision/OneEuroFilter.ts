export interface OneEuroOptions {
  minCutoff?: number;
  beta?: number;
  derivativeCutoff?: number;
  initialFrequency?: number;
}

export interface LandmarkLike {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

class LowPassFilter {
  private initialized = false;
  private previous = 0;

  public filter(value: number, alpha: number): number {
    const safeAlpha = Math.min(1, Math.max(0, alpha));

    if (!this.initialized) {
      this.initialized = true;
      this.previous = value;
      return value;
    }

    const filtered =
      safeAlpha * value + (1 - safeAlpha) * this.previous;

    this.previous = filtered;
    return filtered;
  }

  public reset(): void {
    this.initialized = false;
    this.previous = 0;
  }
}

/**
 * Mathematical One-Euro Filter from:
 * Casiez, Roussel and Vogel, "1€ Filter: A Simple Speed-based
 * Low-pass Filter for Noisy Input in Interactive Systems".
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly derivativeCutoff: number;
  private readonly initialFrequency: number;

  private readonly valueFilter = new LowPassFilter();
  private readonly derivativeFilter = new LowPassFilter();

  private previousRawValue: number | null = null;
  private previousTimestampMs: number | null = null;

  public constructor(options: OneEuroOptions = {}) {
    this.minCutoff = options.minCutoff ?? 1.15;
    this.beta = options.beta ?? 0.045;
    this.derivativeCutoff = options.derivativeCutoff ?? 1;
    this.initialFrequency = options.initialFrequency ?? 60;
  }

  private alpha(cutoff: number, deltaSeconds: number): number {
    const safeCutoff = Math.max(1e-5, cutoff);
    const tau = 1 / (2 * Math.PI * safeCutoff);
    return 1 / (1 + tau / Math.max(1e-6, deltaSeconds));
  }

  public filter(value: number, timestampMs: number): number {
    if (!Number.isFinite(value)) {
      return this.previousRawValue ?? 0;
    }

    let deltaSeconds = 1 / this.initialFrequency;

    if (
      this.previousTimestampMs !== null &&
      timestampMs > this.previousTimestampMs
    ) {
      deltaSeconds = Math.min(
        0.25,
        Math.max(1 / 240, (timestampMs - this.previousTimestampMs) / 1000),
      );
    }

    let derivative = 0;

    if (this.previousRawValue !== null) {
      derivative =
        (value - this.previousRawValue) / Math.max(1e-6, deltaSeconds);
    }

    const filteredDerivative = this.derivativeFilter.filter(
      derivative,
      this.alpha(this.derivativeCutoff, deltaSeconds),
    );

    const dynamicCutoff =
      this.minCutoff + this.beta * Math.abs(filteredDerivative);

    const filteredValue = this.valueFilter.filter(
      value,
      this.alpha(dynamicCutoff, deltaSeconds),
    );

    this.previousRawValue = value;
    this.previousTimestampMs = timestampMs;

    return filteredValue;
  }

  public reset(): void {
    this.valueFilter.reset();
    this.derivativeFilter.reset();
    this.previousRawValue = null;
    this.previousTimestampMs = null;
  }
}

interface AxisFilterSet {
  x: OneEuroFilter;
  y: OneEuroFilter;
  z: OneEuroFilter;
}

/** Applies independent One-Euro filters to all three axes of every landmark. */
export class LandmarkOneEuroFilter {
  private readonly filters: AxisFilterSet[];

  public constructor(
    landmarkCount = 21,
    options: OneEuroOptions = {},
  ) {
    this.filters = Array.from({ length: landmarkCount }, () => ({
      x: new OneEuroFilter(options),
      y: new OneEuroFilter(options),
      z: new OneEuroFilter(options),
    }));
  }

  public filter(
    landmarks: readonly LandmarkLike[],
    timestampMs: number,
  ): LandmarkLike[] {
    return landmarks.map((landmark, index) => {
      const filters = this.filters[index];

      if (!filters) {
        return {
          x: landmark.x,
          y: landmark.y,
          z: landmark.z,
          visibility: landmark.visibility,
        };
      }

      return {
        x: filters.x.filter(landmark.x, timestampMs),
        y: filters.y.filter(landmark.y, timestampMs),
        z: filters.z.filter(landmark.z, timestampMs),
        visibility: landmark.visibility,
      };
    });
  }

  public reset(): void {
    for (const filters of this.filters) {
      filters.x.reset();
      filters.y.reset();
      filters.z.reset();
    }
  }
}
