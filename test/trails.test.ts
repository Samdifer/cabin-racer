import { afterAll, beforeAll, expect, test } from "bun:test";
import { mapPaper } from "../src/panel";
import type { Pinned } from "../src/ui";
import { KINDS, describe, SIGN_BASE, signAt, signed, TRAIL_KINDS, type Trail, trailAt, trailLabels, trails } from "../src/trails";

type Listener = (e: object) => void;
class Part {
  kids: (Part | string)[] = []; heard: Record<string, Listener[]> = {}; style: Record<string, string> = {}; attrs: Record<string, string> = {};
  onResize?: () => void;
  textContent = "";
  box = { left: 10, top: 20, width: 400, height: 800 }; parent?: Part;
  get parentNode() { return this.parent; }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = undefined; }
  get clientWidth() { return Math.round(this.box.width); } get clientHeight() { return Math.round(this.box.height); }
  scrollLeft = 0; scrollTop = 0; classList = { toggle() {} };
  setAttribute(k: string, v: string) { this.attrs[k] = v; } toggleAttribute() {} setPointerCapture() {} focus() {}
  addEventListener(k: string, f: Listener) { (this.heard[k] ??= []).push(f); }
  append(...k: (Part | string)[]) { this.kids.push(...k); for (const p of k) if (p instanceof Part) p.parent = this; } replaceChildren(...k: (Part | string)[]) { for (const p of this.kids) if (p instanceof Part) p.parent = undefined; this.kids = []; this.append(...k); }
  getBoundingClientRect() {
    const { parent, style } = this; if (!parent || !style.width) return this.box;
    const { left, top, width, height } = parent.box;
    return { left: left - parent.scrollLeft, top: top - parent.scrollTop, width: width * parseFloat(style.width) / 100, height: height * parseFloat(style.height) / 100 };
  }
  get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join(""); }
  get all(): Part[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
}
const observer = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
class TestObserver {
  constructor(readonly resize: () => void) {}
  observe(p: Part) { p.onResize = this.resize; }
  disconnect() {}
}
const had = Object.getOwnPropertyDescriptor(globalThis, "document");
beforeAll(() => { Object.assign(globalThis, { ResizeObserver: TestObserver, document: { createElement: () => new Part(), createElementNS: () => new Part() } }); });
afterAll(() => {
  if (observer) Object.defineProperty(globalThis, "ResizeObserver", observer); else Reflect.deleteProperty(globalThis, "ResizeObserver");
  if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document");
});

const BOUNDS = { x: -8030.4, z: -7200, width: 14194.2, depth: 16514.8 };
function open(on = true, riders: Pinned[] = [], from?: () => { x: number; z: number }) {
  const whole = new Part(), chart = mapPaper(whole as unknown as HTMLElement, () => BOUNDS, "t-", { trails: on, riders, from }), frame = chart.frame as unknown as Part, paper = chart.paper as unknown as Part;
  const zoom = (k: number, e: number, n: number) => chart.show(e, -n, k);
  const over = (east: number, north: number) => {
    const { left, top, width: w, height: h } = whole.getBoundingClientRect(), k = Math.min(w / BOUNDS.width, h / BOUNDS.depth);
    return { clientX: left + (w - BOUNDS.width * k) / 2 + (east - BOUNDS.x) * k, clientY: top + (h - BOUNDS.depth * k) / 2 + (-north - BOUNDS.z) * k };
  };
  const send = (type: string, at: object, pointerType = "mouse", more: object = {}) => { for (const k of type === "pointerup" ? [type, "lostpointercapture"] : [type]) paper.heard[k]?.forEach(f => f({ pointerId: 1, button: 0, buttons: 0, pointerType, ...at, ...more })); };
  const lit = () => {
    const svg = frame.all.find(p => p.attrs.class === "trail-lit"), lines = svg?.kids as Part[] | undefined;
    if (!svg || !lines?.length) return null;
    const [x, z, width, depth] = svg.attrs.viewBox.split(" ").map(Number), { left, top, width: w, height: h } = svg.getBoundingClientRect(), k = Math.min(w / width, h / depth);
    const [edge, line] = lines.map(l => l.attrs.points.split(" ").map(p => p.split(",").map(Number)).map(([px, pz]) => ({ clientX: left + (w - width * k) / 2 + (px - x) * k, clientY: top + (h - depth * k) / 2 + (pz - z) * k })));
    expect(edge).toEqual(line); return { line, dash: lines[1].attrs["stroke-dasharray"] };
  };
  const follows = (t: Trail) => { const { line } = lit()!; expect(line).toHaveLength(t.line.length); t.line.forEach(([e, n], i) => { const at = over(e, n); expect(line[i].clientX).toBeCloseTo(at.clientX, 6); expect(line[i].clientY).toBeCloseTo(at.clientY, 6); }); };
  const controls = [chart.fit, chart.larger, chart.smaller, chart.find, ...((chart.pinTools as unknown as Part | null)?.all ?? [])] as (Part | null)[];
  const button = (id: string) => controls.find(p => p?.attrs.id === "t-" + id), click = (id: string, detail = 1) => button(id)!.heard.click.forEach(f => f({ detail }));
  const scaleBar = () => {
    const [label, line] = (chart.ruler as unknown as Part).all;
    return { label: label.textContent, width: parseFloat(line.style.width) };
  };
  return { button, click, scaleBar, discs: () => frame.all.find(p => p.attrs.class === "map-pins")!.kids.length / 3, zoom, over, send, lit, follows, size: () => frame.all.find(p => p.attrs.class === "trail-lit")!.style.width, resize: (width: number, height: number) => { paper.box = { ...paper.box, width, height }; paper.onResize?.(); }, middle: () => ({ x: paper.box.left + paper.box.width / 2, y: paper.box.top + paper.box.height / 2 }), pad: chart.pad, name: () => frame.all.find(p => p.attrs.class === "trail-name")?.text };
}
const ON_480 = [-6522, -1461] as const, NOWHERE = [2000, -7000] as const;

test("pointing at Forest Road 480 names it, at any zoom and wherever the map has been moved", () => {
  const m = open(); m.zoom(1, 0, 0);
  m.send("pointermove", m.over(...ON_480)); expect(m.name()).toBe("Sand Mountain Road · FR 480");
  m.send("pointermove", m.over(...NOWHERE)); expect(m.name()).toBe("");
  m.zoom(6, -6000, -1800); m.send("pointermove", m.over(...ON_480)); expect(m.name()).toContain("FR 480");
  m.send("pointermove", m.over(-6189, -2912)); expect(m.name()).toBe("Sand Mountain Trail · 1175");
});
test.each(["mouse", "touch", "stick"])("%s highlights the short path under the pointer on a map with fractional pixel dimensions", way => {
  const m = open(), e = 197.857, n = 2039.187, short = trailAt(e, n, 1)!.trail;
  m.resize(1222.390625, 570.21875); m.zoom(6, e, n); const at = m.over(e, n);
  if (way === "mouse") m.send("pointermove", at);
  else if (way === "touch") { m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch"); }
  else { const { x, y } = m.middle(); m.pad.stick!((at.clientX - x) / 1222, (at.clientY - y) / 1222, 1); }
  m.follows(short);
});
test("a short campground spur spans a full pixel when zoomed in on a small phone", () => {
  const m = open(), east = 508.45, north = 2663.75;
  m.resize(541, 214); m.zoom(10, east, north);
  const at = m.over(east, north);
  m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch");
  const { line } = m.lit()!;
  m.follows(trailAt(east, north, 1)!.trail);
  expect(Math.abs(line[0].clientX - line[1].clientX)).toBeGreaterThan(1);
});
test("a trail tap consumes the extra browser click that could open a nearby menu", () => {
  const m = open(), at = m.over(...ON_480);
  let consumed = false;
  m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch");
  m.send("touchend", { cancelable: true, preventDefault() { consumed = true; } }, "touch");
  expect(consumed).toBe(true);
  m.send("touchend", { cancelable: false, preventDefault() { throw Error("Scroll already started"); } }, "touch");
  expect(m.name()).toContain("FR 480");
});
test("tapping a printed Sand Mountain number on a phone names and lights its own line, and bare land beside it does not", () => {
  const m = open(), at = (x: number, y: number) => ({ clientX: x - 6.5, clientY: y - 35 }), tap = (x: number, y: number) => { m.send("pointerdown", at(x, y), "touch"); m.send("pointerup", at(x, y), "touch"); };
  m.resize(811, 280); m.zoom(3.15, -5820, -1850);
  for (const [x, y, ref, name] of [[235, 246, "1175.1", "Sand Mountain Trail · 1175"], [235, 210, "480.1A", "Sand Mountain Trail Road · FR 480.1A"], [148, 201, "480.1B", "Moss Quarry Road · FR 480.1B"], [198, 165, "480.1", "Sand Mountain Road · FR 480"]] as const) {
    tap(x, y); expect(m.name()).toBe(name); m.follows(trails.find(t => t.ref === ref)!);
    m.send("pointermove", at(x, y)); expect(m.name()).toBe(name);
  }
  tap(262, 246); expect(m.name()).toBe(""); expect(m.lit()).toBeNull();
});
test("every printed sign finds its nearest own line, and none reaches past its own words", () => {
  const unit = BOUNDS.depth / 850, found = trailLabels.map(([text, [e, n], base = SIGN_BASE]) => {
    const north = n - (base - 3.5) * unit, hit = signAt(e, north, unit)!;
    for (const [dx, dn] of [[text.length * 3 + 3, 0], [0, 7], [0, -7]]) expect(signAt(e + dx * unit, north + dn * unit, unit), text).toBeNull();
    return describe(hit.trail, hit.winter);
  });
  const m = open(), [text, [e, n], base = SIGN_BASE] = trailLabels.find(([t]) => t === "Hahns Peak Lake")!; m.zoom(4, e, n);
  m.send("pointermove", m.over(e, n - (base - 3.5) * unit)); expect(m.name(), text).toBe("Hahns Peak Lake Trail · 1191");
  expect(found).toEqual(["Sand Mountain Road · FR 480", "Sand Mountain Trail Road · FR 480.1A", "Moss Quarry Road · FR 480.1B", "Sand Mountain Trail · 1175", "Meaden Peak Road · FR 42 · Winter route", "Floyd Creek Road · FR 481",
    "Prospector Trail · 1156", "Hahns Peak Lake Trail · 1191", "Deep Creek Road · FR 410 · Winter route", "Farwell Mountain Road · FR 409 · Winter route", "Southern Cross Road · FR 417"]);
});
test("another line that runs through a sign's words can still be pointed at", () => {
  const m = open(), unit = BOUNDS.depth / 850, [e, n] = trails.filter(t => t.ref === "486.1").flatMap(t => t.line.slice(1, -1)).find(([e, n]) => signAt(e, n, unit) && trailAt(e, n, unit)?.trail.ref === "486.1")!;
  m.zoom(4, e, n); m.send("pointermove", m.over(e, n)); expect(m.name()).toBe("Hahns Peak Lake Campground Road · FR 486"); m.follows(trailAt(e, n, unit)!.trail);
});
test("a tap names a line, but dragging the map or a second finger does not", () => {
  const m = open(); m.zoom(4, -6000, -1800); const at = m.over(...ON_480), away = { ...at, clientX: at.clientX - 40 };
  m.send("pointermove", at, "touch"); expect(m.name()).toBe("");
  m.send("pointerdown", away, "touch"); m.send("pointermove", at, "touch"); m.send("pointerup", at, "touch"); expect(m.name()).toBe("");
  m.zoom(4, -6000, -1800); m.send("pointerdown", at, "touch"); m.send("pointerdown", at, "touch", { pointerId: 2 }); m.send("pointerup", at, "touch"); m.send("pointerup", at, "touch", { pointerId: 2 }); expect(m.name()).toBe("");
  m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch"); expect(m.name()).toContain("FR 480");
});
test("moving to the Outpost clears a previous trail name, and the stick identifies a road at the centre", () => {
  const m = open(); m.zoom(4, ...ON_480);
  m.pad.stick!(.05, 0, 1/60); expect(m.name()).toContain("FR 480");
  m.zoom(5, 3485, 1886); expect(m.name()).toBe("");
  m.zoom(3, ...ON_480); m.send("pointermove", m.over(...ON_480)); expect(m.name()).toContain("FR 480");
  m.send("pointerleave", {}); expect(m.name()).toBe("");
});
test("the named line is lit along its own course on the drawing, for a mouse, a tap and the stick", () => {
  const m = open(), road = trailAt(...ON_480, 60)!.trail, path = trailAt(-6189, -2912, 60)!.trail; m.zoom(1, 0, 0); expect(m.lit()).toBeNull();
  m.send("pointermove", m.over(...ON_480)); m.follows(road);
  m.zoom(6, -6000, -1800); m.send("pointermove", m.over(-6189, -2912)); m.follows(path);
  m.zoom(4, -6000, -1800); const at = m.over(...ON_480); m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch"); m.follows(road);
  m.zoom(4, ...ON_480); m.pad.stick!(.05, 0, 1/60); m.follows(road);
  m.pad.zoom!(.5, 1/60); expect(m.name()).toContain("FR 480"); expect(parseFloat(m.size())).toBeGreaterThan(400);
  m.zoom(4, ...ON_480); m.send("pointermove", m.over(...ON_480)); m.resize(844, 390); expect(m.name()).toContain("FR 480"); m.follows(road);
});
test("the light goes out with the name: over open land, on leaving, on a drag, on zooming and at a new destination", () => {
  const m = open(), point = () => { m.zoom(4, ...ON_480); m.send("pointermove", m.over(...ON_480)); expect(m.lit()).not.toBeNull(); }, dark = () => { expect(m.name()).toBe(""); expect(m.lit()).toBeNull(); };
  point(); m.send("pointermove", m.over(...NOWHERE)); dark();
  point(); m.send("pointerleave", {}); dark();
  point(); const at = m.over(...ON_480); m.send("pointerdown", at); m.send("pointermove", { ...at, clientX: at.clientX - 40 }, "mouse", { buttons: 1 }); m.send("pointerup", at); dark();
  point(); m.send("wheel", { deltaY: -50, clientX: 19, clientY: 29, preventDefault() {} }); dark();
  point(); m.zoom(5, 3485, 1886); dark();
});
test("two lines with the same words are still two lines, and each rider's map lights its own", () => {
  const plain = trails.filter(t => describe(t) === "Path"), spots = plain.flatMap(t => { const [e, n] = t.line[t.line.length >> 1]; return trailAt(e, n, 5)?.trail === t ? [{ t, e, n }] : []; }), [a, b] = [spots[0], spots.at(-1)!];
  const m = open(), other = open(); m.zoom(1, 0, 0); expect(a.t).not.toBe(b.t);
  m.send("pointermove", m.over(a.e, a.n)); expect(m.name()).toBe("Path"); m.follows(trailAt(a.e, a.n, 1)!.trail);
  m.send("pointermove", m.over(b.e, b.n)); expect(m.name()).toBe("Path"); m.follows(trailAt(b.e, b.n, 1)!.trail); expect(other.lit()).toBeNull();
});
test("a lit line keeps its kind: a road is whole, a path is dashed and a restricted track is dotted", () => {
  const m = open(), dash = (e: number, n: number) => { m.zoom(6, e, n); m.send("pointermove", m.over(e, n)); return m.lit()!.dash; };
  const [road, path, shut] = [dash(...ON_480), dash(-6189, -2912), dash(-5719, 1068)]; expect(m.name()).toContain("Restricted"); expect(road).toBe("none"); expect(new Set([road, path, shut]).size).toBe(3);
});
test("other maps name and light no trails", () => { const m = open(false); m.send("pointermove", m.over(...ON_480)); expect(m.name()).toBeUndefined(); expect(m.lit()).toBeNull(); });
test("a road that is also a winter route is named as the road it is, and restricted tracks say so", () => {
  const road = trailAt(-7261, -204, 60)!; expect(describe(road.trail, road.winter)).toBe("Meaden Peak Road · FR 42 · Winter route");
  const shut = trailAt(-5719, 1068, 60)!; expect(describe(shut.trail, shut.winter)).toBe("Floyd Creek Road · FR 481 · Restricted");
  expect(trailAt(...NOWHERE, 60)).toBeNull();
});
test("the closed end of Floyd Creek Road is one restricted line from the gate to its far end, with no hole at the unnamed link", () => {
  const floyd = trails.filter(t => t.ref === "481.1"), [shut, ...more] = floyd.filter(t => t.kind === "restricted"), open = floyd.filter(t => t.kind !== "restricted"), ends = [shut.line[0], shut.line.at(-1)!].sort(([a], [b]) => a - b);
  expect(more).toHaveLength(0); expect(ends).toEqual([[-6567.8, 569.1], [-4203.6, 484.2]]);
  expect(open).toHaveLength(1); expect(open[0].line).toContainEqual(ends[1]);
  for (const [e, n] of [[-5719, 1068], [-4717, 924], [-4650, 909], [-4579, 890], [-4407, 841]]) { const hit = trailAt(e, n, 10)!; expect(hit.trail).toBe(shut); expect(describe(hit.trail, hit.winter)).toBe("Floyd Creek Road · FR 481 · Restricted"); }
});
test("signs keep a spur's letter, tell trails from roads and leave a lettered route alone", () => {
  expect(["480.1", "480.1A", "1175.1", "488", "Q"].map(signed)).toEqual(["FR 480", "FR 480.1A", "Trail 1175", "FR 488", "Q"]);
});
test("all four kinds are there and no two look alike", () => {
  expect(Object.fromEntries(KINDS.map(k => [k, trails.filter(t => t.kind === k).length]))).toEqual({ path: 109, forest: 81, winter: 35, restricted: 26 }); expect(trails.every(t => KINDS.includes(t.kind))).toBe(true);
  expect(new Set(KINDS.map(k => TRAIL_KINDS[k].color)).size).toBe(4);
});
test("each label on the map stands beside the line it names", () => {
  for (const [text, [e, n]] of trailLabels) {
    const own = trails.filter(t => t.name.startsWith(text) || (t.ref && signed(t.ref).endsWith(text)));
    const far = Math.min(...own.flatMap(t => t.line.map(([x, y]) => Math.hypot(x - e, y - n))));
    expect(far, text).toBeLessThan(400);
  }
});

const near = (rider: Pinned, east: number, north: number) => { expect(rider.pin!.x).toBeCloseTo(east, 6); expect(rider.pin!.z).toBeCloseTo(-north, 6); };
test.each([true, false])("a tap puts the pin on the exact spot, beside the letterbox and at every zoom (map with trails: %p)", on => {
  const rider: Pinned = {}, m = open(on, [rider]), tap = (e: number, n: number) => { const at = m.over(e, n); m.send("pointerdown", at, "touch"); m.send("pointerup", at, "touch"); };
  m.resize(1222.390625, 570.21875);
  for (const k of [1, 2.5, 6]) { m.zoom(k, ...ON_480); m.click("pin"); tap(...ON_480); near(rider, ...ON_480); expect(m.discs()).toBe(1); }
  m.zoom(1, 0, 0); m.click("pin"); m.send("pointerdown", { clientX: 12, clientY: 300 }); m.send("pointerup", { clientX: 12, clientY: 300 }); near(rider, ...ON_480);
  tap(100, -200); near(rider, 100, -200); m.click("unpin"); expect(rider.pin).toBeUndefined(); expect(m.discs()).toBe(0);
});
test("only a tap after Place pin sets it: trail taps, drags, a second finger, another mouse button and Cancel do not", () => {
  const rider: Pinned = {}, m = open(true, [rider]); m.zoom(4, ...ON_480); const at = m.over(...ON_480), tap = (more = {}) => { m.send("pointerdown", at, "touch", more); m.send("pointerup", at, "touch", more); };
  tap(); expect(m.name()).toContain("FR 480"); expect(rider.pin).toBeUndefined();
  m.click("pin"); m.send("pointerdown", { ...at, clientX: at.clientX - 40 }); m.send("pointermove", at); m.send("pointerup", at); expect(rider.pin).toBeUndefined();
  m.zoom(4, ...ON_480); m.send("pointerdown", at); m.send("pointerdown", at, "touch", { pointerId: 2 }); m.send("pointerup", at); m.send("pointerup", at, "touch", { pointerId: 2 }); tap({ button: 2 }); expect(rider.pin).toBeUndefined();
  m.click("unpin"); tap(); expect(rider.pin).toBeUndefined(); expect(m.name()).toContain("FR 480");
  m.click("pin"); tap(); near(rider, ...ON_480); m.click("pin"); m.zoom(4, 100, -200); m.click("pin"); near(rider, 100, -200); m.click("unpin"); expect(rider.pin).toBeUndefined();
});
test("without a pointer the map opens at the rider, moves under the ring, and Pin here takes its middle", () => {
  const rider: Pinned = {}, m = open(true, [rider], () => ({ x: ON_480[0], z: -ON_480[1] })), key = (k: string) => m.button("pin")!.heard.keydown.forEach(f => f({ key: k, preventDefault() {} }));
  m.zoom(1, 0, 0); m.click("pin", 0); m.pad.zoom!(1, .5); m.click("pin", 0); near(rider, ...ON_480);
  const { x, z } = rider.pin!; m.click("pin", 0); m.pad.stick!(1, 0, .1); key("ArrowUp"); m.click("pin", 0); expect(rider.pin!.x).toBeGreaterThan(x); expect(rider.pin!.z).toBeLessThan(z);
  for (const [k, way, edge] of [[1, -1, BOUNDS.x], [10, 1, BOUNDS.x + BOUNDS.width]] as const) { m.zoom(k, 0, 0); m.click("pin", 0); for (let i = 0; i < 400; i++) m.pad.stick!(way, 0, .05); m.click("pin", 0); expect(rider.pin!.x).toBeCloseTo(edge, 6); }
});
test("a map for two shows both pins and has no buttons to place one, and a map for nobody has none either", () => {
  const m = open(true, [{ pin: { x: 1, z: 2 } }, { pin: { x: 3, z: 4 } }]); expect(m.discs()).toBe(2); expect(m.button("pin")).toBeUndefined(); expect(open().button("pin")).toBeUndefined();
});

test("pinching keeps the terrain under the moving midpoint, and the remaining finger can pan without placing", () => {
  const rider: Pinned = {}, m = open(true, [rider]);
  const east = BOUNDS.x + BOUNDS.width / 2, north = -BOUNDS.z - BOUNDS.depth / 2;
  m.zoom(1, east, north); m.click("pin");
  const { x, y } = m.middle(), send = (action: string, pointerId: number, clientX: number, clientY: number) =>
    m.send("pointer" + action, { clientX, clientY }, "touch", { pointerId });
  send("down", 1, x - 40, y); send("down", 2, x + 40, y);
  send("move", 1, x - 60, y + 20); send("move", 2, x + 100, y + 20);
  expect(m.over(east, north)).toEqual({ clientX: x + 20, clientY: y + 20 });
  expect(parseFloat(m.size())).toBeCloseTo(200);
  send("up", 2, x + 100, y + 20); send("move", 1, x - 36, y + 20); send("up", 1, x - 36, y + 20);
  expect(m.over(east, north)).toEqual({ clientX: x + 44, clientY: y + 20 });
  expect(rider.pin).toBeUndefined();
  send("down", 1, x, y); send("cancel", 1, x, y); send("up", 1, x, y);
  expect(rider.pin).toBeUndefined();
  const target = m.over(east, north);
  send("down", 1, target.clientX, target.clientY); send("up", 1, target.clientX, target.clientY);
  near(rider, east, north);
  m.click("fit");
  expect(parseFloat(m.size())).toBe(100);
});

test("Find me uses the rider's current position and keeps any closer zoom", () => {
  let x = 0, z = 0;
  const m = open(true, [], () => ({ x, z })), centered = () => {
    const { x: cx, y: cy } = m.middle(), p = m.over(x, -z);
    expect(p.clientX).toBeCloseTo(cx); expect(p.clientY).toBeCloseTo(cy);
  };
  m.zoom(1, 0, 0); m.click("find"); centered();
  expect(parseFloat(m.size())).toBe(250);
  m.zoom(4, 0, 0); x = 1000; z = -2500; m.click("find"); centered();
  expect(parseFloat(m.size())).toBe(400);
  expect(open().button("find")).toBeUndefined();
});

test("rotating after a drag keeps the same center and keeps the edge in view at the pan limit", () => {
  const m = open();
  m.zoom(5, 0, 0);
  const target = m.over(1000, 500), { x, y } = m.middle();
  m.send("pointerdown", target, "touch");
  m.send("pointermove", { clientX: x, clientY: y }, "touch");
  m.send("pointerup", { clientX: x, clientY: y }, "touch");
  for (const [w, h] of [[760, 310], [320, 550], [960, 405]]) {
    m.resize(w, h);
    const p = m.over(1000, 500);
    expect(p.clientX).toBeCloseTo(m.middle().x);
    expect(p.clientY).toBeCloseTo(m.middle().y);
  }
  m.pad.stick!(1, 0, 5);
  const edge = BOUNDS.x + BOUNDS.width;
  for (const [w, h] of [[960, 405], [320, 550], [760, 310]]) {
    m.resize(w, h);
    const dx = m.over(edge, 500).clientX - m.middle().x;
    expect(dx).toBeCloseTo(w === 320 ? w / 2 : 0);
  }
  m.click("fit");
  expect(parseFloat(m.size())).toBe(100);
});

test("a pin shows range and bearing, and both recenter buttons leave it in place", () => {
  const rider: Pinned = { pin: { x: 0, z: -1609.344 } };
  const m = open(true, [rider], () => ({ x: 0, z: 0 }));
  m.click("fit");
  expect(m.button("view-pin")!.textContent).toBe("Pin · 1.0 mi N");
  for (const id of ["find", "view-pin"]) {
    m.click(id);
    const p = m.over(0, id === "find" ? 0 : 1609.344);
    expect(p.clientX).toBeCloseTo(m.middle().x);
    expect(p.clientY).toBeCloseTo(m.middle().y);
    near(rider, 0, 1609.344);
  }
  m.click("pin"); m.pad.stick!(1, 0, .2); m.click("unpin");
  near(rider, 0, 1609.344);
});

test("the scale matches distances on the ground at different zooms and screen sizes", () => {
  const m = open();
  for (const [w, h, k] of [[400, 800, 1], [400, 800, 6], [844, 390, 4], [568, 320, 10]]) {
    m.resize(w, h); m.zoom(k, 0, 0);
    const { width, label } = m.scaleBar();
    const meters = parseFloat(label.replace("½", ".5")) * (label.endsWith("mi") ? 1609.344 : .9144);
    expect(width).toBeGreaterThan(0);
    expect(width).toBeLessThanOrEqual(55);
    expect(width).toBeCloseTo(m.over(meters, 0).clientX - m.over(0, 0).clientX);
  }
});
