const EVERY = 4, SOON = 4;

export class Mishaps {
  private phase: "clear" | "hurt" | "towed" = "clear"; private until = -Infinity; private since = EVERY - 1;
  crash() { if (this.phase !== "clear") return; this.phase = "hurt"; this.since++; }
  tow(now: number) { if (this.phase === "clear" && now >= this.until) this.since++; this.phase = "towed"; }
  settle(trouble: boolean, now: number) { if (trouble || this.phase === "clear") return; this.until = this.phase === "hurt" ? now + SOON : -Infinity; this.phase = "clear"; }
  leave() { this.phase = "clear"; this.until = -Infinity; }
  get due() { return this.since >= EVERY; }
  spoke() { this.since = 0; }
}
