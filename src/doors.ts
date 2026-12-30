import * as THREE from "three";
import { address, type Address, type Building, type Door } from "./address";
import { PEAK } from "./buffalo";
import { Build } from "./build";
import type { Placed } from "./camps";
import type { Chairlifts } from "./chairlift";
import { CREST, onCrest } from "./crest";
import { plastic } from "./light";
import type { Role } from "./neighbors";
import type { outing } from "./outing";
import type { Outpost } from "./outpost";
import { glowMat } from "./props";
import { around } from "./spots";
import { SLO } from "./valley";
import type { ViewBox } from "./gaze";
import { edge, height, type House, key, wall, type World } from "./world";

interface Pose { x: number; z: number; yaw: number }
interface Way extends Pose {
  gap: number;
  y: number;
  tall?: number;
  made?: boolean;
  back?: number;
}
type Round = { x: number; z: number; r: number };

const REACH = 2.2;
const STEP = 0.9;
const WOOD = 0x3a2418, INSET = 0x5b3a26, TRIM = 0xf3ead6, IRON = 0x20262f, BRASS = 0xd9a93a, SNOW = 0xf4f8ff, STONE = 0x7d848e, LAMP = 0xffffff;

const from = (o: Pose, x: number, z: number, out = 0): Pose => {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  return { x: o.x + x * c + z * s, z: o.z - x * s + z * c, yaw: o.yaw + out };
};
const front = (p: Pose, gap: number) => from(p, 0, gap);

/** The way into every building you can walk up to. Bob's cabin, his garage and the real lodge have doors of their own. */
export class Doors {
  readonly all: Door[] = [];
  readonly entrances: ViewBox[] = [];
  readonly group = new THREE.Group();
  private cells = new Map<number, Door[]>();
  private ids = new Map<string, Door>();
  private tiles = new Map<number, { wood: Build; glow: Build }>();
  private solids: Round[];

  constructor(private w: World, camps: Placed[], places: ReturnType<typeof outing>, lifts: Chairlifts | null, outpost: Outpost | null) {
    this.solids = [
      ...lifts?.solids ?? [], ...outpost?.solids ?? [], ...outpost?.lodge?.walkSolids ?? [],
      ...camps.flatMap(p => p.camp.colliders.filter(c => c.kind === "hut").map(c => { const [x, z] = p.toWorld(c.x, c.z); return { x, z, r: c.r }; })),
    ];
    const real = !!w.level.route;
    w.houses.forEach((h, i) => this.add(address(h, i, real), this.sides(h, real), { house: h }));
    camps.forEach((p, i) => this.fishing(p, i));
    this.hosts(places);
    (w.level.tents ?? []).forEach(([x, n], i) => {
      const o = { x, z: -n, yaw: i * 1.9 };
      this.place("tent-" + i, "Winter Tent", "tent", "rider", 700 + i, { ...from(o, -2.47, 0, -Math.PI / 2), gap: 1.2, y: this.snow(o) });
    });
    if (real) this.landmarks();
    lifts?.lifts.forEach((l, i) => {
      const side = l.plan.side, o = { ...l.at(-10.5), yaw: -l.yaw };
      this.place("lift-" + i, l.plan.name === "LOOKOUT CHAIR" ? "Lookout Chair Hut" : "Village Express Hut", "hut", "rider", 720 + i,
        { ...from(o, side * 1.78, 0.8, side * Math.PI / 2), gap: 1.3, y: this.snow(o) });
    });
    if (outpost) this.outpost(outpost);
    this.build();
  }

  near(x: number, z: number): Door | undefined {
    let best: Door | undefined, low = REACH;
    for (const d of this.cells.get(key(x, z)) ?? []) {
      const far = Math.hypot(d.x - x, d.z - z);
      if (far < low && d.open?.() !== false) { best = d; low = far; }
    }
    return best;
  }
  get(id: string) { return this.ids.get(id); }

  private snow(p: { x: number; z: number }) { return height(this.w, p.x, p.z); }
  private free(x: number, z: number, solids: Round[]) {
    const { w } = this;
    return edge(w, x, z).past < 60
      && !w.nearbyHouses(x, z).some(h => w.level.route ? wall(h, x, z, 0.6) : Math.hypot(h.x - x, h.z - z) < 7.5)
      && !around(w, x, z, 1.2).some(k => w.trees.size[k] > 0)
      && !solids.some(c => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + 0.6);
  }
  private clear(p: Pose) {
    const solids = this.solids.filter(c => Math.hypot(c.x - p.x, c.z - p.z) < c.r + 10);
    return [0, 0.5, -0.5, 1, -1, 1.4, -1.4].some(a => {
      for (let d = 0; d <= 8; d += 0.5) if (!this.free(p.x + Math.sin(p.yaw + a) * d, p.z + Math.cos(p.yaw + a) * d, solids)) return false;
      return true;
    });
  }

  private sides(h: World["houses"][number], real: boolean): Way[] {
    const sides = h.home ? [0, 2] : [0, 2, 1, 3];
    return sides.flatMap(k => {
      const wide = (k % 2 ? h.d : h.w) / 2, deep = (k % 2 ? h.w : h.d) / 2, o = { x: h.x, z: h.z, yaw: h.yaw + k * Math.PI / 2 };
      return (k === 0 ? [-h.w / 5] : k === 2 ? [h.w / 5] : [wide - 1.5, 1.5 - wide]).map((u): Way => ({
        ...from(o, u, deep), y: h.y - 0.2, tall: h.home ? 2.2 : 3, made: !!h.home || k > 0,
        gap: real ? 1.1 : Math.sqrt(7.8 ** 2 - u * u) - deep,
      }));
    });
  }
  private fishing({ camp, x, z, yaw }: Placed, i: number) {
    camp.colliders.filter(c => c.kind === "hut").forEach((c, j) => {
      const o = from({ x, z, yaw }, c.x, c.z, c.z > 0 ? Math.PI : 0);
      this.place(`fish-${i}-${j}`, "Fishing Hut", "hut", i === 0 && j === 0 ? "angler" : "visitor", 740 + i * 8 + j, { ...from(o, 0, 2.85), gap: 1.25, y: this.snow(o) }, () => c.r > 0);
    });
  }
  private hosts({ eric, santa }: ReturnType<typeof outing>) {
    const facing = ({ x, z }: { x: number; z: number }): Pose => ({ x, z, yaw: Math.atan2(-x, -z) }), e = facing(eric), s = facing(santa);
    this.place("eric", "Eric’s Hut", "hut", "rider", 760, { ...from(e, 0, -3.1, Math.PI), gap: 1.65, y: this.snow(e) + 0.1, tall: 2.4, made: true });
    this.place("santa", "Santa’s Hut", "hut", "visitor", 761, { ...from(s, 0, -1.65, Math.PI), gap: 3.05, y: this.snow(s), tall: 2.4, made: true, back: 4.3 });
  }
  private landmarks() {
    const visitor = { x: 1979, z: -2622, yaw: 101 * Math.PI / 180 }, marina = { x: 220, z: -2264, yaw: 145 * Math.PI / 180 };
    this.place("visitor", "State Park Visitor Center", "visitor", "ranger", 770, { ...from(visitor, 0, 13.65), gap: 1.9, y: this.snow(visitor) });
    this.place("marina", "Steamboat Lake Marina", "marina", "marina", 771, { ...from(marina, 0, 6.15), gap: 1.9, y: this.snow(marina) });
    const [x, n] = onCrest(438, 9.5), dam = { x, z: -n, yaw: -Math.atan2(CREST[1][0] - CREST[0][0], CREST[1][1] - CREST[0][1]) };
    this.place("dam", "Dam Keeper’s Hut", "hut", "neighbor", 772, { ...from(dam, -2.1, 1, -Math.PI / 2), gap: 1.7, y: this.snow(dam) + 0.3 });
    const [px, pz] = PEAK.real, o = { x: px - 8, z: pz - 3, yaw: 0.7 };
    this.add({ id: "lookout", name: "Hahns Peak Lookout", kind: "lookout", role: "lookout", seed: 773 }, [0, 3, 2].map(k => {
      const p = from({ ...o, yaw: o.yaw + k * Math.PI / 2 }, 0, 3);
      return { ...p, gap: 1.2, y: this.snow(front(p, 0.6)), tall: 2.8, made: true };
    }));
  }
  private outpost(o: Outpost) {
    const at = { ...o.out(0, 0), yaw: o.yaw }, shop = this.snow(o.out(-14, 1));
    this.place("workshop", "Outpost Workshop", "workshop", "rider", 780, { ...from(at, -14, -3.4, Math.PI), gap: 1.3, y: shop + 0.1, tall: 2.5, made: true });
    if (o.lodge) {
      const barn = { x: 3509, z: -1831 };
      this.place("barn", "SLO Barn", "stable", "stable", 781, { ...from({ ...barn, yaw: 0 }, 0, -5.6, Math.PI), gap: 1.6, y: this.snow(barn) });
    } else {
      const [x, n, turn] = SLO.lodge, p = { x, z: -n, yaw: -turn * Math.PI / 180 };
      this.place("outpost", "The Outpost Lodge", "inn", "cook", 782, { ...from(p, -7.2, 5.5), gap: 5.8, y: this.snow(p) - 0.2, tall: 3 });
    }
  }

  private place(id: string, name: string, kind: Building, role: Role, seed: number, way: Way, open?: () => boolean) { this.add({ id, name, kind, role, seed }, [way], { open }); }
  private add(a: Address, ways: Way[], { house: h, open }: { house?: House; open?: () => boolean } = {}) {
    let way = ways[0], low = Infinity;
    for (const o of ways) {
      const t = front(o, o.gap), off = Math.abs(this.snow(t) - o.y), cost = (this.clear(t) ? 0 : 1e3) + (off > STEP + 0.2 ? off : 0);
      if (cost < low) { low = cost; way = o; }
      if (!cost) break;
    }
    const { x, z, yaw } = front(way, way.gap), door: Door = { ...a, x, z, yaw, ...open && { open } };
    if (h) {
      const over = a.id === "clark" ? 3.1 : a.id === "school" ? 1.6 : a.id === "glen" || a.id === "butcher" ? 1.8 : 0;
      if (over) this.entrances.push({
        ...from(h, a.id === "school" ? -h.w / 5 : 0, h.d / 2 + over / 2),
        w: a.id === "school" ? 5.5 : h.w + 1, d: over, y: h.y + 4.6, halfHeight: 1.7,
      });
    } else {
      const porch = a.id === "visitor" || a.id === "marina";
      this.entrances.push({ ...from(way, 0, -2.5), w: porch ? 13 : 6, d: 5, y: way.y, halfHeight: 6, open });
      if (porch) this.entrances.push({ ...front(way, 1.7), w: 13, d: 3.4, y: way.y + 5.4, halfHeight: 1.6 });
    }
    this.all.push(door); this.ids.set(a.id, door);
    const seen = new Set<number>();
    for (const dx of [-REACH, 0, REACH]) for (const dz of [-REACH, 0, REACH]) seen.add(key(x + dx, z + dz));
    for (const k of seen) this.cells.set(k, [...this.cells.get(k) ?? [], door]);
    this.draw(way, door);
  }

  private draw(o: Way, d: Door) {
    const k = this.w.level.route ? Math.floor(o.x / 900) * 100 + Math.floor(o.z / 900) : 0;
    let tile = this.tiles.get(k); if (!tile) this.tiles.set(k, tile = { wood: new Build(), glow: new Build() });
    const { wood: b, glow } = tile;
    if (o.tall) {
      const h = o.tall; b.at(o.x, o.y, o.z, o.yaw); glow.at(o.x, o.y, o.z, o.yaw);
      if (o.back) b.box(0, 0, -0.12, 4.4, o.back, 0.16, INSET);
      if (o.made) {
        b.box(0, 0, 0.02, 1.5, h, 0.3, WOOD);
        for (const y of [0.35, h / 2 + 0.1]) b.box(0, y, 0.16, 1, h / 2 - 0.4, 0.08, INSET);
      }
      b.box(0.52, h * 0.45, 0.24, 0.14, 0.14, 0.14, BRASS);
      for (const s of [-1, 1]) b.box(s * 0.87, 0, 0.08, 0.22, h, 0.34, TRIM);
      b.box(0, h, 0.1, 2.2, 0.24, 0.42, TRIM).box(0, h + 0.24, 0.1, 2.2, 0.1, 0.42, SNOW);
      for (const s of [-1, 1]) { b.box(s * 1.25, h - 0.55, 0.16, 0.34, 0.1, 0.4, IRON); glow.box(s * 1.25, h - 1, 0.2, 0.24, 0.45, 0.24, LAMP); }
      const drop = o.y - this.snow(front(o, 1));
      for (let i = 0; i === 0 || i * 0.35 < drop + 0.28; i++) b.box(0, 0.28 - (i + 1) * 0.35, 0.45 + i * 0.4, 2.1, 0.35, 0.6, STONE);
    }
    const side = [1.35, -1.35].find(s => { const p = from(d, s, 0); return this.free(p.x, p.z, this.solids); }) ?? 1.35, p = from(d, side, 0), y = this.snow(p);
    b.at(p.x, y, p.z, d.yaw).box(0, -0.6, 0, 0.2, 2.5, 0.2, INSET).box(0, 1.9, 0, 0.5, 0.1, 0.5, IRON).box(0, 2.42, 0, 0.56, 0.12, 0.56, IRON).box(0, 2.54, 0, 0.5, 0.1, 0.5, SNOW);
    for (const s of [-0.2, 0.2]) for (const t of [-0.2, 0.2]) b.box(s, 2, t, 0.06, 0.42, 0.06, IRON);
    glow.at(p.x, y, p.z, d.yaw).box(0, 2, 0, 0.32, 0.42, 0.32, LAMP);
  }
  private build() {
    const wood = plastic(), lit = glowMat(0xffa63d, 2);
    for (const t of this.tiles.values()) {
      const m = new THREE.Mesh(t.wood.geometry(), wood); m.receiveShadow = true;
      this.group.add(m, new THREE.Mesh(t.glow.geometry(), lit));
    }
    this.tiles.clear();
  }
}
