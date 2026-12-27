import { clamp } from "./util";

export const RODS = [
  { name: "Ice jig", cost: 0, band: .15, reach: 2 },
  { name: "Lake rod", cost: 750, band: .19, reach: 3 },
  { name: "Deepwater rod", cost: 2000, band: .22, reach: 4 },
];
export const FISH = ["Rainbow trout", "Cutthroat trout", "Brook trout", "Lake trout"];
const FORGIVENESS = 3;

export class Fishing {
  phase: "wait" | "bite" | "fight" | "lost" | "landed" = "wait";
  time = 0;
  fish = .5;
  depth = .4;
  velocity = 0;
  progress = .32;
  readonly band: number;
  readonly species: number;
  readonly inches: number;
  readonly biteAt: number;
  private readonly shift: number;

  constructor(rod: number, random = Math.random) {
    const gear = RODS[rod];
    this.species = Math.floor(random() * gear.reach);
    this.inches = Math.round(8 + random() ** 2 * 16 + this.species * 3);
    this.band = gear.band - this.species * .012;
    this.biteAt = 1.8 + random() * 3;
    this.shift = random() * Math.PI * 2;
  }
  get close() { return Math.abs(this.depth - this.fish) <= this.band; }
  step(dt: number, hook: boolean, hold: boolean) {
    this.time += dt;
    if (this.phase === "wait") {
      if (this.time >= this.biteAt) { this.phase = "bite"; this.time = 0; }
    } else if (this.phase === "bite") {
      if (this.time > 1.7 * FORGIVENESS) this.phase = "lost";
      else if (hook) { this.phase = "fight"; this.time = 0; }
    } else if (this.phase === "fight") {
      const t = this.time * (1.5 + .18 * this.species);
      this.fish = .5 + .29 * Math.sin(t + this.shift) + .1 * Math.sin(2.7 * t);
      this.velocity += ((hold ? .95 : -.83) - this.velocity) * (1 - Math.exp(-8 * dt));
      this.depth = clamp(this.depth + this.velocity * dt, 0, 1);
      if (this.depth === 0 || this.depth === 1) this.velocity = 0;
      this.progress = clamp(this.progress + (this.close ? .23 : -.14 / FORGIVENESS) * dt, 0, 1);
      if (this.progress === 1) this.phase = "landed";
      else if (this.progress === 0 || this.time > 16) this.phase = "lost";
    }
  }
}
