import { Group } from "three";
import type { Door } from "./address";
import type { Cabin } from "./cabin";
import type { Placed } from "./camps";
import type { Chairlifts } from "./chairlift";
import { Doors } from "./doors";
import type { Stops } from "./expedition";
import { Household, type HomeUse } from "./household";
import { furnish, planRoom } from "./interior";
import { neighbor, type Role } from "./neighbors";
import type { outing } from "./outing";
import type { Outpost } from "./outpost";
import type { Look } from "./rider";
import { Traffic } from "./traffic";
import type { Service } from "./visitPanel";
import { Visits } from "./visits";
import type { Walker } from "./walk";
import type { World } from "./world";

type Open = (service: Service, present: () => boolean, fridge?: string) => void;
type Offer = { text: string; act(): void };
type Seat = { chair: HomeUse; rise(): void };
const activity = { fire: "Warm up", range: "Use cooking range", fridge: "Open fridge" };

export class Town {
  readonly group = new Group();
  readonly doors: Doors;
  readonly homes: Household;
  readonly visits = new Visits(planRoom, furnish);
  readonly traffic: Traffic;
  readonly stops?: Stops;
  private seats: (Seat | undefined)[] = [];
  private chats = new Map<string, number>();
  private rotation = 0;

  constructor(world: World, cabin: Cabin, camps: Placed[], places: ReturnType<typeof outing>, lifts: Chairlifts | null, post: Outpost | null) {
    this.doors = new Doors(world, camps, places, lifts, post);
    this.homes = new Household(cabin, post?.lodge ?? null);
    this.traffic = new Traffic(world);
    this.group.add(this.doors.group, this.traffic.group);
    const visitor = this.doors.get("visitor"), butcher = this.doors.get("butcher");
    if (world.level.route && visitor && butcher) this.stops = { visitor, butcher };
  }

  start() {
    this.rotation = Math.floor(Math.random() * 1e6);
    this.group.add(this.homes.group);
    this.traffic.reset();
    this.group.visible = true;
  }
  clear() {
    this.homes.group.removeFromParent();
    this.visits.clear();
    this.seats.length = 0;
    this.chats.clear();
    this.group.visible = false;
  }

  private host(role: Role, seed: number, id: string) {
    return neighbor(role, seed + this.rotation, this.chats.get(id) ?? 0);
  }
  private talk(id: string, role: Role, seed: number, open: Open, present: () => boolean) {
    const person = this.host(role, seed, id);
    this.chats.set(id, (this.chats.get(id) ?? 0) + 1);
    const desk = id === "visitor" ? "ranger" : id === "butcher" ? "butcher" : undefined;
    open({ kind: "talk", person, desk }, present);
  }

  enter(i: number, w: Walker, door: Door, look: Look) {
    if (w.sheltered || door.open?.() === false) return;
    this.visits.enter(i, door, look, this.host(door.role, door.seed, door.id));
    w.sheltered = () => this.visits.leave(i);
    w.mesh.visible = false;
  }
  leave(w: Walker) {
    w.put(w.x, w.z, w.yaw + Math.PI, w.y);
  }
  room(i: number, w: Walker, open: Open): Offer | null {
    const stay = this.visits.get(i);
    if (!stay) return null;
    if (stay.seat) return { text: "Stand up", act: () => this.visits.stand(i) };
    const f = this.visits.near(i);
    if (!f) return null;
    const here = () => this.visits.get(i) === stay && this.visits.near(i) === f;
    const { door, host } = stay;
    switch (f.kind) {
      case "exit": return { text: "Go outside", act: () => this.leave(w) };
      case "chair": return { text: "Sit at table", act: () => this.visits.sit(i, f) };
      case "host": return {
        text: door.id === "visitor" ? "Ask Nora for tags" : door.id === "butcher" ? "Talk to Wade · Butcher" : "Talk to " + host.name,
        act: () => this.talk(door.id, door.role, door.seed, open, here),
      };
      case "fire": case "range": case "fridge": {
        const kind = f.kind;
        return { text: activity[kind], act: () => open({ kind }, here) };
      }
      default: return null;
    }
  }

  seated(i: number) { return this.seats[i]; }
  home(i: number, w: Walker, open: Open): Offer | null {
    const seat = this.seats[i];
    if (seat) return { text: "Stand up", act: seat.rise };
    const near = () => this.homes.near(w, this.seats[1 - i]?.chair), item = near();
    if (!item) return null;
    const { id, kind, x, y, z, yaw } = item;
    const here = () => near()?.id === id;
    if (kind === "chair") return { text: id === "slo-rocker" ? "Sit by the fire" : "Sit at table", act: () => {
      if (!here() || w.sheltered) return;
      const start = { x: w.x, y: w.y, z: w.z, yaw: w.yaw };
      this.seats[i] = { chair: item, rise: () => w.put(start.x, start.z, start.yaw, start.y) };
      w.sheltered = () => { this.seats[i] = undefined; };
      w.sit(x, y - 0.58, z, yaw);
    } };
    if (kind === "cook" || kind === "mechanic") return {
      text: kind === "cook" ? "Talk to Celia" : "Talk to Dale",
      act: () => this.talk(id, kind, 0, open, here),
    };
    return { text: activity[kind], act: () => open({ kind }, here, kind === "fridge" ? id : undefined) };
  }
}
