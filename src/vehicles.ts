import type { Placed } from "./camps";
import type { Berth } from "./park";
import type { Rig } from "./rig";
import { type Circle, type Craft, makeSled, type Sim, type Sled } from "./sim";

export interface Vehicle {
  readonly kind: Craft; readonly trim: number; readonly home: { x: number; z: number; yaw: number }; readonly sled: Sled;
  driver: number | null;
  taken: boolean; rig: Rig | null;
  readonly solids: Circle[];
  readonly prop: { ready(): boolean; take(): void; restore(): void };
}
const NONE = -9;
const SIZE: Record<Craft, { reach: number; along: number[]; r: number; side: number; end: number }> = {
  snowmobile: { reach: 3.4, along: [0], r: 1.5, side: 2.6, end: 3.4 },
  iceboat: { reach: 5.6, along: [-1.9, 1.9], r: 2, side: 4, end: 5.2 },
};

export class Fleet {
  readonly all: Vehicle[];
  readonly solids: Circle[];
  constructor(private sim: Sim, camps: Placed[], boats: Berth[]) {
    const add = (kind: Craft, home: Vehicle["home"], hull: number, trim: number, solids: Circle[], prop: Vehicle["prop"], id: number): Vehicle =>
      ({ kind, trim, home, solids, prop, driver: null, taken: false, rig: null, sled: makeSled(100 + id, { model: "Drifter", craft: kind, color: hull, parked: true }) });
    const sleds = camps.flatMap(c => c.camp.sleds.map(s => { const [x, z] = c.toWorld(s.x, s.z); return { x, z, yaw: Math.PI - s.yaw - c.yaw, s }; }));
    const parked = sleds.map(({ s, ...home }, i) => add("snowmobile", home, s.hull, s.accent, [{ x: home.x, z: home.z, r: NONE }], { ready: s.ready, take: s.take, restore() {} }, i));
    this.all = [...parked, ...boats.map((b, i) => {
      const was = b.solids.map(c => ({ ...c }));
      return add("iceboat", { x: b.x, z: b.z, yaw: b.yaw }, b.hull, b.trim, b.solids, { ready: () => true, take() { b.mesh.visible = false; }, restore() { b.mesh.visible = true; b.solids.forEach((c, k) => Object.assign(c, was[k])); } }, parked.length + i);
    })];
    this.solids = parked.flatMap(v => v.solids); this.reset();
  }
  near(x: number, y: number, z: number): { v: Vehicle; d: number } | null {
    return this.all.map(v => ({ v, d: Math.hypot(v.sled.x - x, v.sled.z - z) }))
      .filter(({ v, d }) => d < SIZE[v.kind].reach && Math.abs(v.sled.y - y) < 3 && v.driver === null && (v.taken || v.prop.ready())).sort((a, b) => a.d - b.d)[0] ?? null;
  }
  private carry(from: Sled, to: Sled) {
    to.score = from.score; to.balls = from.balls; to.name = from.name;
    for (const ball of this.sim.balls) if (ball.by === from) ball.by = to;
  }
  /** Player i takes it, with the score and the snowballs from `own`. False if somebody was faster. */
  board(v: Vehicle, i: number, own: Sled): boolean {
    if (v.driver !== null || !v.taken && !v.prop.ready() || this.all.some(o => o.driver === i)) return false;
    if (!v.taken) { v.taken = true; v.prop.take(); }
    const s = v.sled; v.driver = s.human = i; s.parked = false; s.stuck = 0; this.carry(own, s); for (const c of v.solids) c.r = NONE;
    this.sim.sleds.push(s); return true;
  }
  /** Get off. It stays where it is. Gives the first free place beside it or at its ends to stand on, or null, and then nothing has changed. */
  leave(v: Vehicle, own: Sled, free: (x: number, z: number) => boolean): { x: number; z: number } | null {
    const s = v.sled, { side, end } = SIZE[v.kind], fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    const spot = [[side, 0], [-side, 0], [0, -end], [0, end]].map(([a, b]) => ({ x: s.x - fz * a + fx * b, z: s.z + fx * a + fz * b })).find(p => free(p.x, p.z));
    if (!spot) return null; this.release(v, own); return spot;
  }
  release(v: Vehicle, own: Sled) {
    const s = v.sled, { along, r } = SIZE[v.kind]; this.carry(s, own); v.driver = null; s.human = -1; s.parked = true; s.vx = s.vy = s.vz = s.throttle = s.turn = s.mode = 0;
    this.sim.sleds = this.sim.sleds.filter(o => o !== s); v.solids.forEach((c, k) => Object.assign(c, { x: s.x + Math.sin(s.yaw) * along[k], z: s.z - Math.cos(s.yaw) * along[k], r }));
  }
  berth(v: Vehicle) { this.sim.put(v.sled, v.home.x, v.home.z, v.home.yaw); }
  /** A new game: everything stands where it always stood. The camps have to be reset too. */
  reset() {
    for (const v of this.all) {
      v.driver = null; v.taken = false; v.rig = null; Object.assign(v.sled, makeSled(v.sled.id, { model: "Drifter", craft: v.kind, color: v.sled.color, parked: true })); this.berth(v);
      for (const c of v.solids) c.r = NONE; v.prop.restore();
    }
  }
}
