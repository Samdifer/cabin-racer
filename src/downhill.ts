import mountain from "./mountain.json";

const park = mountain.runs.find(r => r.name === "Rabbit Ears Park")!;
export const PARK = park.name;
const line = park.line.map(([x, north]) => ({x, z:-north}));
export const dropIn = { ...line[0], yaw:Math.atan2(line[1].x-line[0].x, line[0].z-line[1].z) };

export class ParkRun {
  private next = 0;
  private start = 0;
  private score = 0;
  get target() { return this.next ? line[this.next] : null; }
  get finish() { return this.next === line.length-1; }
  elapsed(now: number) { return now - this.start; }
  reset() { this.next = 0; }
  step(w: {x:number; z:number; skis:boolean; speed:number}, now:number, score:number) {
    if (!w.skis) return this.reset();
    const target = line[this.next], distance = Math.hypot(target.x-w.x, target.z-w.z);
    if (!this.next) {
      if (distance < 22 && w.speed > 1) {
        this.start = now; this.score = score; this.next++;
      }
      return;
    }
    if (distance > 440) return this.reset();
    if (distance > (this.finish ? 28 : 48)) return;
    if (!this.finish) { this.next++; return; }
    this.reset();
    return {route:PARK, time:this.elapsed(now), points:score-this.score};
  }
}
