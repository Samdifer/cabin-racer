const WINDOW = 40, MIN_SCALE = 0.55;

/** Learns what refresh rate the screen can hold (60, 90, 120 or 144 Hz) and adjusts render scale to keep up.
 * Never drops sharpness on a 60 Hz screen, or when the browser holds a page to 30 or 60 Hz (e.g. Low Power Mode). */
export class Tuner {
  targetMs = 1000 / 60;
  drops = 0;
  private samples: number[] = [];
  private calm = 0;
  private ceiling = 9;
  private drop: { scale: number; avg: number; steps: number } | null = null;
  private capped = 0;
  private before = 0;

  /** The preview menu can reveal the native refresh rate before the first heavy race frame. */
  observe(ms: number) {
    if (ms <= 0 || ms > 250) { this.before = 0; return null; }
    const hitch = this.before > 0 && ms > 3 * this.before;
    this.before = ms;
    if (hitch) return null;

    this.samples.push(ms);
    if (this.samples.length < WINDOW) return null;

    let sum = 0;
    for (let i = 0; i < WINDOW; i++) sum += this.samples[i];
    const avg = sum / WINDOW;
    const sorted = this.samples.sort((a, b) => a - b);
    const med = sorted[WINDOW >> 1], fast = sorted[WINDOW >> 2];
    const spread = sorted[WINDOW-4] - sorted[3];
    this.samples.length = 0;

    // Learn a faster display once sustained frames arrive faster than 60 Hz.
    if (fast < 12.2) {
      const detected = fast < 7.6 ? 1000 / 144 : fast < 9.8 ? 1000 / 120 : 1000 / 90;
      if (detected < this.targetMs) { this.targetMs = detected; this.capped = 0; this.drop = null; }
    }

    return {avg,med,spread};
  }

  step(ms: number, scale: number, maxScale: number): { scale: number; detail: number } | null {
    const window = this.observe(ms);
    if (!window) return null;
    const {avg,med,spread}=window;
    if (this.capped > 0 && avg < this.capped * 0.85) this.capped = 0;

    const high = this.targetMs * (this.targetMs < 12.2 ? 1.09 : 1.26), low = this.targetMs * 1.06;
    if (avg <= high) this.drop = null;

    if (avg > high && avg > this.capped * 1.15) {
      this.drop ??= { scale, avg, steps: 0 };
      const steady = spread < med * .12;
      // A 120 Hz screen stays at 60 until a whole frame fits into 8.33 ms.
      const probes = this.targetMs < 12.2 ? 4 : 2;
      if ((this.drop.steps >= probes || scale <= MIN_SCALE) && avg > this.drop.avg * 0.95 && steady) {
        // Dropping pixels did not speed frames up: the browser or OS is capping the frame rate.
        scale = this.ceiling = this.drop.scale;
        this.capped = this.drop.avg;
        this.drop = null;
      } else if (scale > MIN_SCALE) {
        this.drops++;
        this.calm = 0;
        this.drop.steps++;
        this.ceiling = Math.min(this.ceiling, scale * 0.97);
        // Dropping area in proportion to frame time avoids a run of small, costly resizes.
        const ratio = this.targetMs < 12.2 ? Math.max(.68, Math.sqrt(this.targetMs / avg)) : .86;
        scale = Math.max(MIN_SCALE, scale * Math.min(.86,ratio));
      }
    } else if (avg < low && ++this.calm > 12) {
      this.calm = 0;
      this.capped = 0;
      scale = Math.min(maxScale, this.ceiling, scale * 1.06);
    }

    return { scale, detail: scale < 0.8 ? 0.8 : 1 };
  }
}
