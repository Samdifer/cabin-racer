import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Cabin } from "../src/cabin";
import { CABIN_RACK, GARAGE_BENCH } from "../src/garage";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { Logbook } from "../src/logbook";
import { RideArms } from "../src/rideArms";
import { STARTERS } from "../src/rider";
import { Rig } from "../src/rig";
import { makeSled } from "../src/sim";
import { Walker } from "../src/walk";
import { buildWorld } from "../src/world";

async function read(name: string) {
  const data = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${name}.bin`).arrayBuffer()));
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}
const world = buildWorld(await read(LEVELS[0].survey), LEVELS[0]);
const kit = new Kit(await read("cabin")), cabin = new Cabin(kit, world.cabinY);

function rider(book = new Logbook(null), i = 0, horse = false) {
  const { look, trim } = STARTERS[i], rig = new Rig(makeSled(i, { human: i }), kit, world, look, trim, horse);
  const w = new Walker(world, cabin, [], look), arms = new RideArms(book.packs[i], rig, w, look, cabin.y);
  const stand = (place: { x: number; z: number }, floor: number) => {
    rig.s.parked = true;
    w.put(place.x, place.z, 0, cabin.y + floor);
  };
  return { book, rig, w, arms, stand };
}

test("the rack and workbench each require a visit on foot to the right floor", () => {
  const { arms, book, stand, w, rig } = rider();
  arms.toggle("rifle"); arms.toggle("mounts");
  expect(arms.equipped("rifle")).toBeFalse(); expect(arms.equipped("mounts")).toBeFalse();
  expect(arms.collect("rifle")).toBeFalse(); expect(arms.collect("mounts")).toBeFalse();
  stand(CABIN_RACK, 0);
  expect(arms.collect("rifle")).toBeFalse();
  stand(GARAGE_BENCH, Cabin.FLOOR.y);
  expect(arms.collect("mounts")).toBeFalse();
  stand(CABIN_RACK, Cabin.FLOOR.y);
  expect(arms.pickup()).toBe("rifle");
  w.leave();
  expect(arms.collect("rifle")).toBeFalse();
  stand(CABIN_RACK, Cabin.FLOOR.y);
  expect(arms.collect("rifle")).toBeTrue();
  expect(arms.collect("rifle")).toBeFalse();
  expect(arms.equipped("rifle")).toBeFalse();
  expect(book.packs[0].mounts).toBeUndefined();
  stand(GARAGE_BENCH, 0);
  expect(arms.pickup()).toBe("mounts");
  expect(arms.collect("mounts")).toBeTrue();
  expect(arms.pickup()).toBeUndefined();
  expect(arms.equipped("mounts")).toBeTrue();
  expect(book.packs[1].rifle).toBeUndefined(); expect(book.packs[1].mounts).toBeUndefined();
  rig.dispose();
});

test("both unlocks follow the owner to a new outing, switching the gear on stays local to one ride", () => {
  const { book, arms, stand, rig } = rider();
  stand(CABIN_RACK, Cabin.FLOOR.y); arms.collect("rifle"); arms.toggle("rifle");
  stand(GARAGE_BENCH, 0); arms.collect("mounts");
  expect(arms.equipped("rifle") && arms.equipped("mounts")).toBeTrue();
  const saved = new Logbook(JSON.parse(JSON.stringify(book))), next = rider(saved), other = rider(saved, 1);
  for (const item of ["rifle", "mounts"] as const) {
    expect(next.arms.equipped(item)).toBeFalse();
    next.arms.toggle(item); other.arms.toggle(item);
    expect(next.arms.equipped(item)).toBeTrue(); expect(other.arms.equipped(item)).toBeFalse();
  }
  rig.dispose(); next.rig.dispose(); other.rig.dispose();
});

test("rifle stows inside and on skis without overwriting the skier or duplicating the gun", () => {
  const { arms, rig, stand, w } = rider();
  const body = w.mesh.geometry;
  stand(CABIN_RACK, Cabin.FLOOR.y); arms.collect("rifle"); arms.toggle("rifle");
  expect(arms.available()).toBeUndefined();
  w.put(-60, -30, 0);
  expect(arms.available()).toBe("rifle");
  arms.show(arms.available(), true);
  const held = w.mesh.geometry, parts = w.mesh.children.length;
  expect(w.strafing).toBeTrue(); expect(held).not.toBe(body);
  w.ski(true); const skis = w.mesh.geometry;
  arms.show(arms.available(), true);
  expect(w.strafing).toBeFalse(); expect(w.mesh.geometry).toBe(skis);
  w.ski(false); arms.show(arms.available(), true);
  expect(w.mesh.geometry).toBe(held); expect(w.mesh.children).toHaveLength(parts);
  arms.toggle("rifle"); arms.show(arms.available(), true);
  expect(w.strafing).toBeFalse(); expect(w.mesh.geometry).toBe(body);
  rig.dispose();
});

test("the workbench arms only a usable snowmobile outside the garage", () => {
  for (const horse of [false, true]) {
    const { arms, rig, stand, w } = rider(undefined, 0, horse);
    stand(GARAGE_BENCH, 0); arms.collect("mounts");
    expect(arms.available()).toBeUndefined();
    const s = rig.s;
    w.leave(); s.parked = false; s.x = GARAGE_BENCH.x; s.z = GARAGE_BENCH.z; s.y = cabin.y;
    expect(arms.available()).toBeUndefined();
    s.x = -65;
    expect(arms.available()).toBe(horse ? undefined : "mounts");
    s.buried = true; expect(arms.available()).toBeUndefined();
    s.buried = false; s.dead = 1; expect(arms.available()).toBeUndefined();
    s.dead = 0; s.parked = true; expect(arms.available()).toBeUndefined();
    rig.dispose();
  }
});
