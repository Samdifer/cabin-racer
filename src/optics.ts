import * as THREE from "three";
import { type Bird, type Birds, KINDS } from "./birds";
import { type Breed, type Herds, VIEW } from "./herds";
import type { Legends, Who } from "./legends";
import { markBreed, type Pack } from "./logbook";
import type { Circle } from "./sim";
import { girth, height, key, type World } from "./world";

export type Target = { type: "bird"; bird: Bird } | { type: "horse"; breed: Breed; x: number; y: number; z: number } | { type: "legend"; who: Who; x: number; y: number; z: number };
type Horse = Extract<Target, { type: "horse" }>;
interface Scene {
  world: World; birds: Pick<Birds, "aim" | "point">; herds: Pick<Herds, "horses">; legends?: Pick<Legends, "target">;
  /** How far along the way from a to b the ground or a building is; over 1 is clear. */
  blocked: (a: THREE.Vector3, b: THREE.Vector3) => number;
  solids: () => readonly Circle[]; storm: () => number;
}
const CONE = 0.05;
/** How far a horse shows through a blizzard. The haze in post.ts covers 93% of it from here on. */
export const range = (storm: number) => storm <= 0.93 ? VIEW : Math.min(VIEW, 52 * (-Math.log(1 - 0.93 / storm)) ** (2 / 3));

export function claim(pack: Pack, offered: Breed, now: Target | null, track: string): Horse | null {
  return now?.type === "horse" && now.breed === offered && markBreed(pack, offered, { track, x: now.x, z: now.z }) ? now : null;
}

export function optics({ world: w, birds, herds, legends, blocked, solids, storm }: Scene) {
  const to = new THREE.Vector3(), mid = new THREE.Vector3(), face = { yaw: 0, pitch: 0 }, t = w.trees;
  /** Whether something round stands in the way. `wide` is its radius at a height above its foot. */
  const covers = (eye: THREE.Vector3, x: number, z: number, foot: number, wide: (up: number) => number) => {
    const flat = to.x * to.x + to.z * to.z, k = ((x - eye.x) * to.x + (z - eye.z) * to.z) / (flat || 1); if (k <= 0 || k >= 1) return false;
    return Math.hypot(eye.x - x, eye.z - z) > wide(eye.y - foot) && Math.hypot(eye.x + to.x * k - x, eye.z + to.z * k - z) < wide(eye.y + to.y * k - foot);
  };
  const crown = (size: number, width: number) => (up: number) => up > 1.3 * size && up < 12 * size ? 2.4 * width * (1 - up / (12 * size)) : 0;
  const wooded = (eye: THREE.Vector3) => {
    const n = Math.ceil(Math.hypot(to.x, to.z) / 8);
    for (let i = 0; i <= n; i++) for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8)
      for (const k of w.grid.get(key(eye.x + (to.x * i) / (n || 1) + a, eye.z + (to.z * i) / (n || 1) + b)) ?? [])
        if (!t.kind[k] && t.size[k] > 0 && t.gone[k] <= t.now && covers(eye, t.x[k], t.z[k], t.y[k], crown(t.size[k], girth(t, k)))) return true;
    return false;
  };
  // Posts, piers and people are too thin or too low to hide a horse, and `blocked` has the cabin's own shape.
  const walled = (eye: THREE.Vector3) => solids().some(c => (c.top === undefined ? c.r > 1.5 : c.r >= 1) && !(c.soft && c.r > 10) && covers(eye, c.x, c.z, 0, y => y < (c.top ?? height(w, c.x, c.z) + 3) ? c.r : 0));
  return (eye: THREE.Vector3, dir: THREE.Vector3): Target | null => {
    const reach = range(storm()), near: { gap: number; far: number; seen: Target }[] = [];
    const consider = (seen: Exclude<Target, { type: "bird" }>, r: number) => {
      const far = to.set(seen.x, seen.y, seen.z).sub(eye).length(); if (far < 2 || far > reach) return;
      const gap = Math.max(0, to.angleTo(dir) - r / far); if (gap < CONE) near.push({ gap, far, seen });
    };
    for (const h of herds.horses()) consider({ type: "horse", breed: h.breed, x: h.x, y: h.y, z: h.z }, h.r);
    const l = legends?.target(); if (l) consider({ type: "legend", who: l.who, x: l.x, y: l.y, z: l.z }, l.r);
    const bird = birds.aim(eye, dir);
    if (bird) {
      birds.point(eye, bird, face); const c = Math.cos(face.pitch), far = Math.hypot(bird.x - eye.x, bird.y - eye.y, bird.z - eye.z);
      near.push({ gap: Math.max(0, to.set(Math.sin(face.yaw) * c, Math.sin(face.pitch), -Math.cos(face.yaw) * c).angleTo(dir) - KINDS[bird.kind].size / 2 / far), far, seen: { type: "bird", bird } });
    }
    near.sort((a, b) => a.gap - b.gap || a.far - b.far);
    // The first one in the open ends the search. Only drawn horses inside the narrow cone get here, and herds live far apart, so that is seldom more than a herd or two.
    for (const { seen } of near) {
      if (seen.type === "bird") return seen;
      mid.set(seen.x, seen.y, seen.z); to.copy(mid).sub(eye);
      if (!walled(eye) && !wooded(eye) && blocked(eye, mid) > 1) return seen;
    }
    return null;
  };
}
