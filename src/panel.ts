import { reveal } from "./cursor";
import { RODS } from "./fishing";
import { huntMap, type Hunting } from "./huntMap";
import type { Pane, Scheme } from "./input";
import { jobBoard, type JobShelf } from "./jobsheet";
import { type Bag, cupStatus, type GuideShelf, inventory, type Shelf, stock, wildlife } from "./journal";
import { distance, el, type Map2, PIN, type Pinned, rich } from "./ui";
import { clamp } from "./util";
import { type Destination, STOPS } from "./real";
import { describe, type Hit, KINDS, MAP_LABEL_UNITS, signAt, TRAIL_KINDS, type Trail, trailAt, type TrailKind } from "./trails";

type Bounds = Map2["bounds"];
type Spot = NonNullable<Pinned["pin"]>;
const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
function towards(from: Spot, to: Spot) {
  const east = to.x - from.x, north = from.z - to.z, meters = Math.hypot(east, north);
  const way = Math.round(Math.atan2(east, north) / (Math.PI / 4));
  return meters < 15 ? distance(meters) : distance(meters) + " " + COMPASS[(way + 8) % 8];
}
export const mapKeys = (xbox: boolean, pin = false) => (xbox ? "[RT] [LT] Zoom [R] Pan [RS] Fit" : "[R2] [L2] Zoom [R] Pan [R3] Fit") + (pin ? xbox ? " [Y] Pin" : " [Triangle] Pin" : "");
function trailKey(kind: TrailKind, text: string) {
  const { color, width, dash } = TRAIL_KINDS[kind];
  return el("span", { class: "trail-line" }, el("i", { style: `--line:${Math.max(2, width)}px ${dash.length ? kind === "path" ? "dashed" : "dotted" : "solid"} ${color}` }), text);
}
export const trailKeys = (text: "label" | "short") => KINDS.map(k => trailKey(k, TRAIL_KINDS[k][text]));
function svg<K extends keyof SVGElementTagNameMap>(tag: K, props: Record<string, string>) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
  return e;
}
const SCALE_YARDS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 880, 1760, 3520, 8800];
interface MapOptions {
  split?: boolean;
  trails?: boolean;
  riders?: Pinned[];
  from?: () => Spot;
  zoomed?: (scale: number, placing: boolean) => void;
}
export function mapPaper(whole: HTMLElement, bounds: () => Bounds, id: string, options: MapOptions) {
  const { split, trails, riders = [], from, zoomed } = options;
  const lit = trails ? svg("svg", { class: "trail-lit", "aria-hidden": "true" }) : null;
  const maxZoom = trails ? 10 : 6;
  const own = riders.length === 1 ? riders[0] : undefined, pins = svg("svg", { class: "map-pins", "aria-hidden": "true" });
  const paper = el("div", { class: "map-paper" }, whole, lit, pins);
  const larger = el("button", { "aria-label": "Zoom in", id: id + "plus", click: () => zoom(scale * 1.6) }, "+");
  const smaller = el("button", { "aria-label": "Zoom out", id: id + "minus", click: () => zoom(scale / 1.6) }, "−");
  const fit = el("button", { id: id + "fit", "data-pad": 11, click: () => zoom(1) }, "Fit");
  const locate = ({ x, z }: Spot) => show(x, z, Math.max(scale, clamp(1000 / paper.clientHeight, 2.5, 5)), false);
  const find = from ? el("button", { id: id + "find", click: () => locate(from()) }, "Find me") : null;
  const see = !split && own && from ? el("button", { id: id + "view-pin", class: "view-pin", click: () => {
    if (own.pin) locate(own.pin);
  } }) : null;
  const rule = el("i"), length = el("span");
  const ruler = split ? null : el("span", { class: "map-scale" }, length, rule);
  let pixelsPerMeter = 0;
  const measure = (k: number) => {
    if (!ruler || k === pixelsPerMeter) return;
    pixelsPerMeter = k;
    const yards = SCALE_YARDS.findLast(y => y * .9144 * k <= 55) ?? 1;
    length.textContent = yards === 880 ? "½ mi" : yards >= 1760 ? yards / 1760 + " mi" : yards + " yd";
    rule.style.width = yards * .9144 * k + "px";
    for (const ring of rings) ring.setAttribute("r", String(14 / k));
  };
  const named = el("div", { class: "trail-name", role: "status" });
  const frame = el("div", { class: "map-frame" }, paper, trails ? el("div", { class: "map-over" }, split ? el("div", { class: "trail-legend" }, ...trailKeys("short")) : null, named, el("small", {}, "© OpenStreetMap contributors · Overture Maps · USFS · Colorado Parks and Wildlife · For play only")) : null);
  const flag = el("button", { id: id + "pin", "data-pad": 3 });
  flag.addEventListener("click", () => { if (aim) put(aim); else place(true); });
  flag.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const way = aim && ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[e.key];
    if (way) { e.preventDefault(); steer(...way); }
  });
  const drop = el("button", { id: id + "unpin", click: () => { if (!aim && own) own.pin = undefined; place(false); } }), help = el("small", { role: "status" });
  const pinTools = own ? el("div", { class: "pin-tools" }, flag, drop, see, help) : null;
  const rings = !split && from ? ["#0c192b", "#ffd23f"].map((stroke, i) => svg("circle", { stroke, "stroke-width": i ? "2" : "5", "vector-effect": "non-scaling-stroke" })) : [];
  let aim: Spot | undefined, scale = 1, told = "", shown: Trail | undefined;
  // Browsers may round a scroll position to whole pixels, which would lose slow panning and pull a smooth zoom to one side. This is the exact one, until something else scrolls.
  const at = { x: 0, y: 0 }, exact = (kept: number, now: number) => Math.abs(kept - now) < 1 ? kept : now;
  let center: (Spot & { region?: boolean }) | undefined;
  const position = (left?: number, top?: number) => {
    const w = paper.clientWidth, h = paper.clientHeight;
    if (!w || !h) return;
    const b = bounds(), k = scale * Math.min(w / b.width, h / b.depth);
    measure(k);
    const x = w * (scale - 1) / 2, y = h * (scale - 1) / 2;
    const cx = b.x + b.width / 2, cz = b.z + b.depth / 2;
    if (left !== undefined && top !== undefined) {
      const dx = Math.min(x / k, b.width / 2), dz = Math.min(y / k, b.depth / 2);
      center = { x: cx + clamp((left - x) / k, -dx, dx), z: cz + clamp((top - y) / k, -dz, dz) };
    }
    if (!center) return;
    const side = center.region ? Math.min(x, Math.max(0, (b.width * k - w * .75) / 2)) : x;
    paper.scrollLeft = at.x = x + clamp((center.x - cx) * k, -side, side);
    paper.scrollTop = at.y = y + (center.z - cz) * k;
  };
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { position(); zoomed?.(scale, !!aim); });
  resize?.observe(paper);
  const dispose = () => resize?.disconnect();
  const light = (trail?: Trail) => {
    if (!lit || trail === shown) return;
    shown = trail;
    if (!trail) return lit.replaceChildren();
    const b = bounds(), points = trail.line.map(([x, north]) => `${x},${-north}`).join(" "), dash = TRAIL_KINDS[trail.kind].dash;
    lit.setAttribute("viewBox", `${b.x} ${b.z} ${b.width} ${b.depth}`);
    lit.replaceChildren(svg("polyline", { points }), svg("polyline", { points, "stroke-dasharray": dash.map(d => d * 2).join(" ") || "none" }));
  };
  const read = (hit: Hit | null, aim = false) => {
    frame.classList.toggle("map-aim", aim);
    light(hit?.trail);
    const text = hit ? describe(hit.trail, hit.winter) : "";
    if (text === told) return;
    told = text;
    named.replaceChildren(...(hit ? [trailKey(hit.trail.kind, text)] : []));
  };
  const point = (left: number, top: number) => {
    const b = bounds(), r = whole.getBoundingClientRect(), k = Math.min(r.width / b.width, r.height / b.depth);
    const x = b.x + b.width / 2 + (left - r.left - r.width / 2) / k, z = b.z + b.depth / 2 + (top - r.top - r.height / 2) / k;
    return { x, z, k, inside: x >= b.x && x <= b.x + b.width && z >= b.z && z <= b.z + b.depth };
  };
  const middle = () => { const p = paper.getBoundingClientRect(); return point(p.left + p.width / 2, p.top + p.height / 2); };
  const identify = (e?: PointerEvent) => {
    const { x, z, k, inside } = e ? point(e.clientX, e.clientY) : { ...middle(), ...(aim && { ...aim, inside: true }) };
    const unit = bounds().depth / MAP_LABEL_UNITS, reach = Math.min(180, (e?.pointerType === "touch" ? 22 : 10) / k);
    if (!inside) return read(null, !e);
    const sign = signAt(x, -z, unit);
    read(trailAt(x, -z, sign ? Math.min(reach, unit / 2) : reach) ?? sign, !e);
  };
  const pan = (x: number, y: number, centred = false) => {
    position(x, y);
    if (trails) {
      if (centred && (scale > 1 || aim)) identify();
      else read(null);
    }
  };
  const zoom = (next: number, x = paper.clientWidth / 2, y = paper.clientHeight / 2, centred = false, fromX = x, fromY = y) => {
    const u = (exact(at.x, paper.scrollLeft) + fromX) / scale, v = (exact(at.y, paper.scrollTop) + fromY) / scale;
    scale = clamp(next, 1, maxZoom);
    for (const e of [whole, lit, pins]) if (e) e.style.width = e.style.height = 100 * scale + "%";
    pan(u * scale - x, v * scale - y, centred);
    paper.classList.toggle("zoomed", scale > 1);
    smaller.toggleAttribute("disabled", scale === 1);
    larger.toggleAttribute("disabled", scale === maxZoom);
    zoomed?.(scale, !!aim);
    follow();
  };
  const show = (x: number, z: number, k: number, region = true) => slide(() => {
    zoom(k);
    center = { x, z, region };
    position();
  });
  // A line without length has round ends only: a disc that keeps its size on the screen at every zoom.
  const disc = ({ x, z }: Spot, ...rings: [stroke: string, width: number, opacity?: number][]) => rings.map(([stroke, width, opacity = 1]) => svg("path", { d: `M${x} ${z}h0`, stroke, "stroke-width": String(width), "stroke-opacity": String(opacity) }));
  const markRider = () => {
    if (!from || !rings.length) return;
    const rider = from();
    for (const ring of rings) {
      ring.setAttribute("cx", String(rider.x));
      ring.setAttribute("cy", String(rider.z));
    }
    if (see && own?.pin && !aim) see.textContent = "Pin · " + towards(rider, own.pin);
  };
  const draw = () => {
    const b = bounds(); pins.setAttribute("viewBox", `${b.x} ${b.z} ${b.width} ${b.depth}`);
    pins.replaceChildren(...rings, ...riders.flatMap(({ pin }) => pin ? disc(pin, ["#0e1826", 25], [PIN, 20], ["#fff", 7]) : []), ...(aim ? disc(aim, ["#0e1826", 38, .5], [PIN, 34, .5], ["#fff", 5]) : []));
  };
  const hold = ({ x, z }: Spot) => { const b = bounds(); return { x: clamp(x, b.x, b.x + b.width), z: clamp(z, b.z, b.z + b.depth) }; };
  const follow = () => {
    if (!aim) return;
    const b = bounds(), { k } = middle();
    pan(paper.clientWidth * (scale - 1) / 2 + (aim.x - b.x - b.width / 2) * k, paper.clientHeight * (scale - 1) / 2 + (aim.z - b.z - b.depth / 2) * k, true);
    draw();
  };
  const steer = (right: number, down: number) => { const { k } = middle(); if (aim) aim = hold({ x: aim.x + right / k, z: aim.z + down / k }); follow(); };
  const slide = (move: () => void) => { const on = aim; aim = undefined; move(); if (on) { aim = hold(middle()); zoomed?.(scale, true); draw(); } };
  const step = (x: number, y: number) => {
    if (aim) steer(x * paper.clientWidth * .05, y * paper.clientHeight * .05);
    else pan(paper.scrollLeft + x * paper.clientWidth * .3, paper.scrollTop + y * paper.clientHeight * .3);
  };
  if (!split) {
    paper.tabIndex = 0;
    paper.setAttribute("aria-label", "Pan map with arrow keys");
    paper.addEventListener("keydown", e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const x = +(e.key === "ArrowRight") - +(e.key === "ArrowLeft");
      const y = +(e.key === "ArrowDown") - +(e.key === "ArrowUp");
      if (x || y) { e.preventDefault(); step(x, y); }
    });
  }
  const place = (on: boolean) => {
    aim = on ? hold((scale === 1 && (own?.pin ?? from?.())) || middle()) : undefined;
    if (!split && (on || document.activeElement === drop)) flag.focus({ preventScroll: true });
    frame.classList.toggle("placing", on);
    flag.textContent = on ? "Pin here" : own?.pin ? "Move pin" : "Place pin";
    drop.textContent = on ? "Cancel" : "Clear pin"; drop.hidden = !on && !own?.pin;
    if (see) see.hidden = on || !own?.pin;
    help.textContent = on ? "Tap a spot or move the ring" : "";
    zoomed?.(scale, on); markRider(); draw();
  };
  const put = (at: Spot) => { if (own) own.pin = { x: at.x, z: at.z }; place(false); };
  const fingers = new Map<number, { x: number; y: number }>();
  let tap: number | undefined;
  paper.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tap = fingers.size === 1 ? e.pointerId : undefined;
    paper.setPointerCapture(e.pointerId);
  });
  paper.addEventListener("pointermove", e => {
    const old = fingers.get(e.pointerId);
    if (!old) {
      if (trails && e.pointerType === "mouse" && !e.buttons && !fingers.size) identify(e);
      return;
    }
    const next = { x: e.clientX, y: e.clientY };
    if (tap === e.pointerId && Math.hypot(next.x - old.x, next.y - old.y) <= 8) return;
    tap = undefined;
    if (fingers.size === 1) {
      fingers.set(e.pointerId, next);
      if (scale > 1) slide(() => pan(paper.scrollLeft + old.x - next.x, paper.scrollTop + old.y - next.y));
      return;
    }
    const [a, b] = fingers.values(), distance = Math.hypot(a.x - b.x, a.y - b.y);
    fingers.set(e.pointerId, next);
    if (old !== a && old !== b) return;
    const [c, d] = fingers.values(), r = paper.getBoundingClientRect();
    const x = (c.x + d.x) / 2 - r.left, y = (c.y + d.y) / 2 - r.top;
    const nextScale = distance > 0 ? scale * Math.hypot(c.x - d.x, c.y - d.y) / distance : scale;
    slide(() => zoom(nextScale, x, y, false, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top));
  });
  const release = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (tap === e.pointerId) tap = undefined;
  };
  paper.addEventListener("pointerup", e => {
    const old = fingers.get(e.pointerId), tapped = tap === e.pointerId && old && Math.hypot(e.clientX - old.x, e.clientY - old.y) <= 8;
    release(e);
    if (!tapped) return;
    if (aim) {
      const at = point(e.clientX, e.clientY);
      if (at.inside) put(at);
    } else if (trails) identify(e);
  });
  paper.addEventListener("touchend", e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  paper.addEventListener("pointercancel", release);
  paper.addEventListener("lostpointercapture", release);
  paper.addEventListener("pointerleave", e => { if (trails && e.pointerType === "mouse" && !fingers.size) read(null); });
  paper.addEventListener("wheel", e => {
    e.preventDefault();
    const r = paper.getBoundingClientRect();
    slide(() => zoom(scale * Math.exp(-clamp(e.deltaY, -100, 100) * .004), e.clientX - r.left, e.clientY - r.top));
  }, { passive: false });
  const pad: Pick<Pane, "stick" | "zoom"> = {
    stick: (x, y, dt) => {
      const step = dt * Math.max(800, paper.clientWidth);
      if (aim) return steer(x * step * .4, y * step * .4);
      pan(exact(at.x, paper.scrollLeft) + x * step, exact(at.y, paper.scrollTop) + y * step, true);
    },
    zoom: (by, dt) => zoom(scale * Math.exp(by * dt * 1.5), undefined, undefined, true),
  };
  place(false);
  return { paper, frame, ruler, larger, smaller, fit, find, pinTools, zoom, show, pad, step, dispose };
}

interface Guide extends Pinned { destination?: Destination }
export function destinations(id: string, show: (x: number, z: number, zoom: number) => void, rider?: Guide, at?: () => Spot) {
  const group = el("div", { class: "destinations", role: "group", "aria-label": rider ? "Guide me to" : "Zoom to" },
    el("span", {}, rider ? "Guide to" : "Zoom to"));
  const choices = (Object.keys(STOPS) as Destination[]).map(key => {
    const { name, x, z } = STOPS[key];
    const howFar = el("small");
    const button = el("button", { id: id + key, click: () => {
      if (key === "sand") show(-5820, 1850, 3.15);
      else show(x, z, 5);
      if (rider) {
        rider.destination = rider.destination === key ? undefined : key;
        refresh();
      }
    } }, name, howFar);
    group.append(button);
    return { key, button, howFar };
  });
  let selected: Destination | undefined;
  function refresh() {
    if (!rider) return;
    selected = rider.destination;
    for (const { key, button, howFar } of choices) {
      button.setAttribute("aria-pressed", String(key === selected));
      if (at) howFar.textContent = key === selected ? towards(at(), STOPS[key]) : "";
    }
  }
  refresh();
  return { group, sync: () => { if (rider?.destination !== selected) refresh(); } };
}
export type Page = "map" | "inventory" | "guide" | "jobs";
const PAGES = { map: "Map", inventory: "Inventory", guide: "Wildlife", jobs: "Jobs" } as const;
export interface RiderPanelParts {
  seat: number; name: string; color: string; bag: Bag; map: Pick<Map2, "bounds" | "live">;
  viewOnly: boolean; first?: Page;
  real?: boolean; guide?: Guide; hunting?: Hunting;
  at: () => { x: number; z: number };
  kind: () => Scheme; hint: (page: Page) => string;
  bind: (pane: Pane) => () => void;
  closed: () => void;
}
export interface RiderPanel { readonly root: HTMLElement; tick(now: number): void; close(): void }

/** One rider's map and inventory, over their own picture while everybody goes on riding. Put `root` on the page before `open`. */
export function riderPanel(o: RiderPanelParts, host: HTMLElement): RiderPanel {
  const id = `rider-${o.seat}-`, who = `P${o.seat + 1}`, shelf: Shelf = { player: o.seat, selection: "binoculars", idPrefix: id, viewOnly: o.viewOnly }, work: JobShelf = { player: o.seat, idPrefix: id }, field: GuideShelf = { player: o.seat, group: 0, species: 0, idPrefix: id };
  const bag: Bag = { ...o.bag, photo: (name, look) => { const image = o.bag.photo(name, look); image.decoding = "sync"; return image; } };
  let page: Page = "map", next = 0, seen = "", told = "", release = () => {}, hunt: ReturnType<typeof huntMap> | undefined;
  const canvas = el("canvas", { class: "whole", role: "img", "aria-label": "Live map" }) as HTMLCanvasElement;
  const arrows = ([["left", "←", -1, 0], ["up", "↑", 0, -1], ["down", "↓", 0, 1], ["right", "→", 1, 0]] as const).map(([name, text, x, y]) =>
    el("button", { id: id + name, "aria-label": `Move the map ${name}`, click: () => chart.step(x, y) }, text));
  const chart = mapPaper(canvas, () => o.map.bounds, id, {
    split: true, trails: o.real, riders: o.guide && [o.guide], from: o.at,
    zoomed(k, placing) {
      for (const a of arrows) a.toggleAttribute("disabled", k === 1 && !placing);
      hunt?.zoomed(k);
    },
  });
  const { frame } = chart;
  const body = el("div", { class: "rider-bag" }), keys = el("p", { class: "rider-keys" });
  const stops = o.real ? destinations(id, chart.show, o.guide) : null;
  const nav = el("div", { class: "map-nav" },
    el("div", { class: "map-zoom", role: "group", "aria-label": "Map view" }, chart.smaller, chart.fit, chart.larger, chart.find),
    el("div", { class: "rider-map-actions" }, el("div", { class: "rider-pan", role: "group", "aria-label": "Pan" }, ...arrows), chart.pinTools),
    stops?.group ?? null);
  const tabs = (["map", "inventory", "guide", "jobs"] as const).map(p => ({ p, e: el("button", { id: id + p, click: () => { if (page !== p) turn(p); } }, PAGES[p]) }));
  if (o.hunting && stops) hunt = huntMap({ id, hunting: o.hunting, pack: () => bag.book.packs[o.seat], at: o.at, bounds: () => o.map.bounds, whole: canvas, chart, group: stops.group, changed: lost => { if (lost && page === "map") bind(lost); } });
  const live = el("span", { class: "rider-live", role: "status" });
  const say = (news = "") => { live.textContent = news || "Game live"; live.classList.toggle("news", !!news); };
  const owned = () => { const p = bag.book.packs[o.seat]; return p.owned ?? p.rod; };
  let rods = owned();
  const close = () => { chart.dispose(); release(); root.remove(); canvas.width = 0; o.closed(); };
  const root = el("section", { class: "rider-panel", "data-seat": o.seat, "aria-label": `Map, inventory, wildlife and jobs for ${o.name}, player ${o.seat + 1}`, /* A click must not take the page's focus, or the other rider's keys would press this button. */ mousedown: e => e.preventDefault() },
    el("div", { class: "rider-bar" }, el("strong", {}, who), o.name === `Player ${o.seat + 1}` ? null : el("span", { class: "rider-name" }, o.name), live, ...tabs.map(t => t.e),
      el("button", { class: "back", id: id + "close", click: close }, "Close")),
    frame, body, el("div", { class: "rider-foot" }, nav, keys));
  root.style.setProperty("--rider", o.color);
  body.addEventListener("click", e => { if (e.detail > 1) e.stopPropagation(); }, true);

  const bind = (selected: string) => {
    release = o.bind({ root, selected, ...(page === "map" ? chart.pad : { stick: (_, y, dt) => { body.scrollTop += y * dt * 800; } }) });
  };
  const tops: Record<Page, number> = { map: 0, inventory: 0, guide: 0, jobs: 0 };
  const state = () => page === "guide" ? JSON.stringify([bag.book.finds, bag.book.packs[o.seat].breeds]) : stock(bag, o.seat);
  const fill = (to = "") => {
    const top = body.scrollTop, lit = root.querySelector(".seat-focus")?.id, held = body.contains(document.activeElement) ? document.activeElement?.id : "";
    if (shelf.selection === "boots" && bag.carried(o.seat)?.skis) shelf.selection = "skis";
    seen = state(); body.replaceChildren(); if (page === "jobs") jobBoard(bag.book, work, body, fill); else if (page === "guide") wildlife(bag.book, field, body, fill); else inventory(bag, shelf, body, fill); body.scrollTop = top;
    const slot = id + "gear-" + shelf.selection;
    if (page !== "inventory") {
      const e = to ? root.querySelector<HTMLElement>("#" + to) : null, note = root.querySelector<HTMLElement>(`#${id}animal-note`);
      if (e) { bind(to); if (note) reveal(note, body); reveal(e, body); }
    } else if (to) {
      const use = root.querySelector<HTMLElement>(`#${id}use-item:enabled`);
      say(owned() > rods ? "Bought " + RODS[owned()].name : ""); rods = owned();
      bind(use?.id ?? slot);
      for (const e of [root.querySelector<HTMLElement>(".item-detail"), use]) if (e) reveal(e, body);
    } else if (lit && !root.querySelector(`#${lit}:enabled`)) bind(slot);
    if (held) root.querySelector<HTMLElement>(`#${held}`)?.focus({ preventScroll: true });
  };
  const tick = (now: number) => {
    if (now < next) return;
    next = now + .25;
    const hint = o.hint(page); if (hint !== told) { told = hint; keys.replaceChildren(...rich(o.kind(), hint)); }
    if (page === "map") { stops?.sync(); hunt?.sync(); return o.map.live(o.seat ? 2 : 1, canvas, hunt?.active); }
    if (state() !== seen) return fill();
    const left = page === "inventory" && shelf.selection === "cocoa" ? Math.ceil(bag.carried(o.seat)?.drink ?? 0) : 0;
    if (left) root.querySelector(`#${id}item-status`)!.textContent = cupStatus(left);
  };
  const turn = (to: Page) => {
    tops[page] = body.scrollTop; page = to; root.setAttribute("data-page", to);
    frame.hidden = nav.hidden = to !== "map"; body.hidden = to === "map";
    for (const t of tabs) { t.e.setAttribute("aria-pressed", String(t.p === to)); if (t.p === (to === "map" ? "inventory" : "map")) t.e.setAttribute("data-pad", "2"); else t.e.removeAttribute("data-pad"); }
    say(); if (to !== "map") { fill(); body.scrollTop = tops[to]; }
    next = 0; tick(0); bind(id + to);
  };
  host.append(root); chart.zoom(1); turn(o.first ?? "map");
  return { root, tick, close };
}
