import { type BufferGeometry, type Mesh, Vector3 } from "three";
import { armSled, armWalker } from "./arms";
import { person } from "./figure";
import { CABIN_RACK, GARAGE_BENCH, isGarage, underCover } from "./garage";
import type { Weapon } from "./input";
import type { Pack } from "./logbook";
import type { Look } from "./rider";
import { type Rig, shape } from "./rig";
import type { Walker } from "./walk";

export class RideArms {
  private readonly stand: BufferGeometry;
  private rifle?: { gun: Mesh; pose: BufferGeometry };
  private mounted?: ReturnType<typeof armSled>;
  private ready = new Set<Weapon>();
  private focus = new Vector3();
  active?: Weapon;

  constructor(private pack: Pack, private rig: Rig, private walker: Walker, private look: Look, private floor: number) {
    this.stand = walker.mesh.geometry;
  }

  private station(): Weapon | undefined {
    const w = this.walker;
    if (!w.onFoot || w.mount || w.skis || w.flying || w.down > 0) return;
    const y = w.y - this.floor, near = (s: typeof CABIN_RACK | typeof GARAGE_BENCH) => Math.hypot(w.x - s.x, w.z - s.z) <= s.radius;
    if (w.upstairs && near(CABIN_RACK)) return "rifle";
    if (isGarage(w.x, y, w.z) && near(GARAGE_BENCH)) return "mounts";
  }

  pickup() {
    const item = this.station();
    return item && !this.pack[item] ? item : undefined;
  }

  display() {
    const w = this.walker, item = this.station();
    if (item === "rifle" && Math.sin(w.facing) < -.5) return this.focus.set(-5.2, this.floor + 6.9, CABIN_RACK.z);
    if (item === "mounts" && Math.cos(w.facing) < -.5) return this.focus.set(GARAGE_BENCH.x, this.floor + 2, 4.1);
    return null;
  }

  collect(item: Weapon) {
    if (this.pickup() !== item) return false;
    this.pack[item] = true;
    if (item === "mounts") this.ready.add(item);
    return true;
  }

  toggle(item: Weapon) {
    if (!this.pack[item]) return;
    if (!this.ready.delete(item)) this.ready.add(item);
  }

  equipped(item: Weapon) { return !!this.pack[item] && this.ready.has(item); }

  available(): Weapon | undefined {
    const w = this.walker, s = this.rig.s;
    if (w.onFoot) {
      if (this.equipped("rifle") && w.open && !w.skis && !w.flight && w.down <= 0) return "rifle";
    } else if (this.equipped("mounts") && !this.rig.horse && !s.parked && !s.buried && s.dead <= 0 && !underCover(s, this.floor)) return "mounts";
  }

  show(next: Weapon | undefined, loaded: boolean) {
    const w = this.walker, rig = this.rig;
    if (next === "rifle" && !this.rifle) {
      this.rifle = { gun: armWalker(w.mesh, this.look, rig.s.color), pose: shape("rifle " + JSON.stringify(this.look), () => person(this.look, "rifle")) };
    }
    if (this.rifle) {
      this.rifle.gun.visible = next === "rifle";
      if (next === "rifle") w.mesh.geometry = this.rifle.pose;
      else if (w.mesh.geometry === this.rifle.pose) w.mesh.geometry = this.stand;
    }
    const mounted = !rig.horse && this.equipped("mounts");
    if (mounted) this.mounted ??= armSled(rig);
    if (this.mounted) {
      for (const part of this.mounted.barrels) part.visible = mounted;
      this.mounted.missile.visible = mounted && loaded;
    }
    w.strafing = next === "rifle";
    this.active = next;
  }
}
