import { reveal } from "./cursor";
import { RODS } from "./fishing";
import { huntMap, type Hunting } from "./huntMap";
import type { Pane, Scheme } from "./input";
import { jobBoard, type JobShelf } from "./jobsheet";
import { type Bag, cupStatus, inventory, type Shelf, stock } from "./journal";
import { el, type Map2, PIN, type Pinned, rich } from "./ui";
import { clamp } from "./util";
import { type Destination, STOPS } from "./real";
import { describe, type Hit, KINDS, MAP_LABEL_UNITS, signAt, TRAIL_KINDS, type Trail, trailAt, type TrailKind } from "./trails";

type Bounds = Map2["bounds"];
type Spot = NonNullable<Pinned["pin"]>;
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
/** A map to zoom and drag, and its buttons. `id` goes before their ids. The full-screen map and each rider's panel have one. It shows the pins of `riders`; one rider alone can also place theirs, starting `from` where they are. */
export function mapPaper(whole: HTMLElement, bounds: () => Bounds, id: string, zoomed: (scale: number, placing: boolean) => void = () => {}, trails = false, riders: Pinned[] = [], from?: () => Spot) {
  const lit = trails ? svg("svg", { class: "trail-lit", "aria-hidden": "true" }) : null;
  const maxZoom = trails ? 10 : 6;
  const own = riders.length === 1 ? riders[0] : undefined, pins = svg("svg", { class: "map-pins", "aria-hidden": "true" });
  const paper = el("div", { class: "map-paper" }, whole, lit, pins);
  const larger = el("button", { "aria-label": "Zoom in", id: id + "plus", click: () => zoom(scale * 1.6) }, "+");
  const smaller = el("button", { "aria-label": "Zoom out", id: id + "minus", click: () => zoom(scale / 1.6) }, "−");
  const fit = el("button", { id: id + "fit", "data-pad": 11, click: () => zoom(1) }, "Fit");
  const named = el("div", { class: "trail-name", role: "status" });
  const frame = el("div", { class: "map-frame" }, paper, trails ? el("div", { class: "map-over" }, el("div", { class: "trail-legend" }, ...trailKeys("short")), named, el("small", {}, "© OpenStreetMap contributors, USFS & Colorado Parks and Wildlife, for play only")) : null);
  const flag = el("button", { id: id + "pin", "data-pad": 3 });
  flag.addEventListener("click", () => { if (aim) put(aim); else place(true); });
  flag.addEventListener("keydown", e => {
    const way = aim && ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[e.key];
    if (way) { e.preventDefault(); steer(...way); }
  });
  const drop = el("button", { id: id + "unpin", click: () => { if (!aim && own) own.pin = undefined; place(false); } }), help = el("small", { role: "status" });
  if (own) frame.append(el("div", { class: "pin-tools" }, help, drop, flag));
  let aim: Spot | undefined, scale = 1, tap: { x: number; y: number } | null = null, told = "", shown: Trail | undefined, dragging: { x: number; y: number; left: number; top: number } | null = null;
  // Browsers may round a scroll position to whole pixels, which would lose slow panning and pull a smooth zoom to one side. This is the exact one, until something else scrolls.
  const at = { x: 0, y: 0 }, exact = (kept: number, now: number) => Math.abs(kept - now) < 1 ? kept : now;
  let anchor: ResizeObserver | undefined;
  const unpin = () => { anchor?.disconnect(); anchor = undefined; };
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
    unpin();
    paper.scrollLeft = at.x = x; paper.scrollTop = at.y = y;
    if (trails) {
      if (centred && (scale > 1 || aim)) identify();
      else read(null);
    }
  };
  const zoom = (next: number, x = paper.clientWidth / 2, y = paper.clientHeight / 2, centred = false) => {
    const u = (exact(at.x, paper.scrollLeft) + x) / scale, v = (exact(at.y, paper.scrollTop) + y) / scale;
    scale = clamp(next, 1, maxZoom);
    for (const e of [whole, lit, pins]) if (e) e.style.width = e.style.height = 100 * scale + "%";
    pan(u * scale - x, v * scale - y, centred);
    paper.classList.toggle("zoomed", scale > 1);
    smaller.toggleAttribute("disabled", scale === 1);
    larger.toggleAttribute("disabled", scale === maxZoom);
    zoomed(scale, !!aim);
    follow();
  };
  const show = (x: number, z: number, k: number) => {
    zoom(k);
    const center = () => {
      const b = bounds(), ratio = Math.min(paper.clientWidth / b.width, paper.clientHeight / b.depth);
      const side = Math.max(0, (b.width * ratio * scale - paper.clientWidth * .75) / 2);
      paper.scrollLeft = at.x = paper.clientWidth * (scale - 1) / 2 + clamp((x - b.x - b.width / 2) * ratio * scale, -side, side);
      paper.scrollTop = at.y = paper.clientHeight * (scale - 1) / 2 + (z - b.z - b.depth / 2) * ratio * scale;
    };
    center();
    if (typeof ResizeObserver !== "undefined") {
      anchor = new ResizeObserver(center);
      anchor.observe(paper);
    }
  };
  // A line without length has round ends only: a disc that keeps its size on the screen at every zoom.
  const disc = ({ x, z }: Spot, ...rings: [stroke: string, width: number, opacity?: number][]) => rings.map(([stroke, width, opacity = 1]) => svg("path", { d: `M${x} ${z}h0`, stroke, "stroke-width": String(width), "stroke-opacity": String(opacity) }));
  const draw = () => {
    const b = bounds(); pins.setAttribute("viewBox", `${b.x} ${b.z} ${b.width} ${b.depth}`);
    pins.replaceChildren(...riders.flatMap(({ pin }) => pin ? disc(pin, ["#0e1826", 25], [PIN, 20], ["#fff", 7]) : []), ...(aim ? disc(aim, ["#0e1826", 38, .5], [PIN, 34, .5], ["#fff", 5]) : []));
  };
  const hold = ({ x, z }: Spot) => { const b = bounds(); return { x: clamp(x, b.x, b.x + b.width), z: clamp(z, b.z, b.z + b.depth) }; };
  const follow = () => {
    if (!aim) return;
    const b = bounds(), { k } = middle();
    pan(paper.clientWidth * (scale - 1) / 2 + (aim.x - b.x - b.width / 2) * k, paper.clientHeight * (scale - 1) / 2 + (aim.z - b.z - b.depth / 2) * k, true);
    draw();
  };
  const steer = (right: number, down: number) => { const { k } = middle(); if (aim) aim = hold({ x: aim.x + right / k, z: aim.z + down / k }); follow(); };
  const slide = (move: () => void) => { const on = aim; aim = undefined; move(); if (on) { aim = hold(middle()); zoomed(scale, true); draw(); } };
  const step = (x: number, y: number) => {
    if (aim) steer(x * paper.clientWidth * .05, y * paper.clientHeight * .05);
    else pan(paper.scrollLeft + x * paper.clientWidth * .3, paper.scrollTop + y * paper.clientHeight * .3);
  };
  const place = (on: boolean) => {
    aim = on ? hold((scale === 1 && (own?.pin ?? from?.())) || middle()) : undefined;
    if (document.activeElement === drop) flag.focus();
    frame.classList.toggle("placing", on);
    flag.textContent = on ? "Pin here" : own?.pin ? "Move pin" : "Place pin";
    drop.textContent = on ? "Cancel" : "Remove pin"; drop.hidden = !on && !own?.pin;
    help.textContent = on ? "Tap the map, or move the ring" : "";
    zoomed(scale, on); draw();
  };
  const put = (at: Spot) => { if (own) own.pin = { x: at.x, z: at.z }; place(false); };
  if (trails || own) {
    paper.addEventListener("pointerdown", e => { tap = e.isPrimary && !e.button ? { x: e.clientX, y: e.clientY } : null; });
    paper.addEventListener("pointermove", e => {
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null;
      if (trails && e.pointerType === "mouse" && !e.buttons) identify(e);
    });
    paper.addEventListener("pointerup", e => { if (tap && e.isPrimary) { if (aim) { const at = point(e.clientX, e.clientY); if (at.inside) put(at); } else if (trails) identify(e); } tap = null; });
    paper.addEventListener("touchend", e => e.preventDefault(), { passive: false });
    paper.addEventListener("pointercancel", () => { tap = null; });
    paper.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") read(null); });
  }
  paper.addEventListener("wheel", e => {
    e.preventDefault();
    slide(() => zoom(scale * Math.exp(-clamp(e.deltaY, -100, 100) * .004), e.offsetX, e.offsetY));
  }, { passive: false });
  paper.addEventListener("pointerdown", e => {
    if (scale === 1) return;
    paper.setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, y: e.clientY, left: paper.scrollLeft, top: paper.scrollTop };
  });
  paper.addEventListener("pointermove", e => {
    if (!dragging) return;
    const { x, y, left, top } = dragging;
    slide(() => pan(left + x - e.clientX, top + y - e.clientY));
  });
  paper.addEventListener("lostpointercapture", () => { dragging = null; });
  const pad: Pick<Pane, "stick" | "zoom"> = {
    stick: (x, y, dt) => {
      const step = dt * Math.max(800, paper.clientWidth);
      if (aim) return steer(x * step * .4, y * step * .4);
      pan(exact(at.x, paper.scrollLeft) + x * step, exact(at.y, paper.scrollTop) + y * step, true);
    },
    zoom: (by, dt) => zoom(scale * Math.exp(by * dt * 1.5), undefined, undefined, true),
  };
  place(false);
  return { paper, frame, larger, smaller, fit, zoom, show: (x: number, z: number, k: number) => slide(() => show(x, z, k)), pad, step, unpin };
}

interface Guide extends Pinned { destination?: Destination }
export function destinations(id: string, show: (x: number, z: number, zoom: number) => void, rider?: Guide) {
  const group = el("div", { class: "destinations", role: "group", "aria-label": rider ? "Guide me to" : "Zoom to" },
    el("span", {}, rider ? "Guide to" : "Zoom to"));
  const choices = (Object.keys(STOPS) as Destination[]).map(key => {
    const { name, x, z } = STOPS[key];
    const button = el("button", { id: id + key, click: () => {
      if (key === "sand") show(-5820, 1850, 3.15);
      else show(x, z, 5);
      if (rider) {
        rider.destination = rider.destination === key ? undefined : key;
        refresh();
      }
    } }, name);
    group.append(button);
    return { key, button };
  });
  let selected: Destination | undefined;
  function refresh() {
    if (!rider) return;
    selected = rider.destination;
    for (const entry of choices) entry.button.setAttribute("aria-pressed", String(entry.key === selected));
  }
  refresh();
  return { group, sync: () => { if (rider?.destination !== selected) refresh(); } };
}
export type Page = "map" | "inventory" | "jobs";
const PAGES = { map: "Map", inventory: "Inventory", jobs: "Jobs" } as const;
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
  const id = `rider-${o.seat}-`, who = `P${o.seat + 1}`, shelf: Shelf = { player: o.seat, selection: "binoculars", idPrefix: id, viewOnly: o.viewOnly }, work: JobShelf = { player: o.seat, idPrefix: id };
  const bag: Bag = { ...o.bag, photo: (name, look) => { const image = o.bag.photo(name, look); image.decoding = "sync"; return image; } };
  let page: Page = "map", next = 0, seen = "", told = "", scale = 1, release = () => {}, hunt: ReturnType<typeof huntMap> | undefined;
  const canvas = el("canvas", { class: "whole", role: "img", "aria-label": "Live map" }) as HTMLCanvasElement;
  const arrows = ([["left", "←", -1, 0], ["up", "↑", 0, -1], ["down", "↓", 0, 1], ["right", "→", 1, 0]] as const).map(([name, text, x, y]) =>
    el("button", { id: id + name, "aria-label": `Move the map ${name}`, click: () => chart.step(x, y) }, text));
  const chart = mapPaper(canvas, () => o.map.bounds, id, (k, placing) => { scale = k; for (const a of arrows) a.toggleAttribute("disabled", k === 1 && !placing); hunt?.zoomed(k); }, o.real, o.guide && [o.guide], o.at), { frame } = chart;
  const body = el("div", { class: "rider-bag" }), keys = el("p", { class: "rider-keys" });
  const find = el("button", { id: id + "find", click: () => { const { x, z } = o.at(); chart.show(x, z, Math.max(scale, 2.5)); } }, "Find me");
  const stops = o.real ? destinations(id, chart.show, o.guide) : null;
  const nav = el("div", { class: "map-nav" }, chart.smaller, chart.fit, chart.larger, find, ...arrows, stops?.group ?? null);
  const tabs = (["map", "inventory", "jobs"] as const).map(p => ({ p, e: el("button", { id: id + p, click: () => { if (page !== p) turn(p); } }, PAGES[p]) }));
  if (o.hunting && stops) hunt = huntMap({ id, hunting: o.hunting, pack: () => bag.book.packs[o.seat], at: o.at, bounds: () => o.map.bounds, whole: canvas, chart, group: stops.group, changed: lost => { if (lost && page === "map") bind(lost); } });
  const live = el("span", { class: "rider-live", role: "status" });
  const say = (news = "") => { live.textContent = news || "Game live"; live.classList.toggle("news", !!news); };
  const owned = () => { const p = bag.book.packs[o.seat]; return p.owned ?? p.rod; };
  let rods = owned();
  const close = () => { chart.unpin(); release(); root.remove(); canvas.width = 0; o.closed(); };
  const root = el("section", { class: "rider-panel", "data-seat": o.seat, "aria-label": `Map, inventory and jobs for ${o.name}, player ${o.seat + 1}`, /* A click must not take the page's focus, or the other rider's keys would press this button. */ mousedown: e => e.preventDefault() },
    el("div", { class: "rider-bar" }, el("strong", {}, who), o.name === `Player ${o.seat + 1}` ? null : el("span", { class: "rider-name" }, o.name), live, ...tabs.map(t => t.e),
      el("button", { class: "back", id: id + "close", click: close }, "Close")),
    frame, body, el("div", { class: "rider-foot" }, nav, keys));
  root.style.setProperty("--rider", o.color);
  body.addEventListener("click", e => { if (e.detail > 1) e.stopPropagation(); }, true);

  const bind = (selected: string) => {
    release = o.bind({ root, selected, ...(page === "map" ? chart.pad : { stick: (_, y, dt) => { body.scrollTop += y * dt * 800; } }) });
  };
  const fill = (to = "") => {
    const top = body.scrollTop, lit = root.querySelector(".seat-focus")?.id, held = body.contains(document.activeElement) ? document.activeElement?.id : "";
    if (shelf.selection === "boots" && bag.carried(o.seat)?.skis) shelf.selection = "skis";
    const jobs = page === "jobs"; seen = stock(bag, o.seat); body.replaceChildren(); if (jobs) jobBoard(bag.book, work, body, fill); else inventory(bag, shelf, body, fill); body.scrollTop = top;
    const slot = id + "gear-" + shelf.selection;
    if (jobs) { const e = to ? root.querySelector<HTMLElement>("#" + to) : null; if (e) { bind(to); reveal(e, body); } } else if (to) {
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
    if (stock(bag, o.seat) !== seen) return fill();
    const left = page === "inventory" && shelf.selection === "cocoa" ? Math.ceil(bag.carried(o.seat)?.drink ?? 0) : 0;
    if (left) root.querySelector(`#${id}item-status`)!.textContent = cupStatus(left);
  };
  const turn = (to: Page) => {
    page = to; root.setAttribute("data-page", to);
    frame.hidden = nav.hidden = to !== "map"; body.hidden = to === "map";
    for (const t of tabs) { t.e.setAttribute("aria-pressed", String(t.p === to)); if (t.p === (to === "map" ? "inventory" : "map")) t.e.setAttribute("data-pad", "2"); else t.e.removeAttribute("data-pad"); }
    say(); if (to !== "map") fill();
    next = 0; tick(0); bind(id + to);
  };
  host.append(root); chart.zoom(1); turn(o.first ?? "map");
  return { root, tick, close };
}
