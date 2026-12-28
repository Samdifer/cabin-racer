import { reveal } from "./cursor";
import { RODS } from "./fishing";
import type { Pane, Scheme } from "./input";
import { jobBoard, type JobShelf } from "./jobsheet";
import { type Bag, cupStatus, inventory, type Shelf, stock } from "./journal";
import { el, type Map2, rich } from "./ui";
import { clamp } from "./util";
import { type Destination, STOPS } from "./real";

type Bounds = Map2["bounds"];
export const mapKeys = (xbox: boolean) => xbox ? "[RT] [LT] Zoom [R] Pan [RS] Fit" : "[R2] [L2] Zoom [R] Pan [R3] Fit";
/** A map to zoom and drag, and its buttons. `id` goes before their ids. The full-screen map and each rider's panel have one. */
export function mapPaper(whole: HTMLElement, bounds: () => Bounds, id: string, zoomed: (scale: number) => void = () => {}) {
  const paper = el("div", { class: "map-paper" }, whole);
  const larger = el("button", { "aria-label": "Zoom in", id: id + "plus", click: () => zoom(scale * 1.6) }, "+");
  const smaller = el("button", { "aria-label": "Zoom out", id: id + "minus", click: () => zoom(scale / 1.6) }, "−");
  const fit = el("button", { id: id + "fit", "data-pad": 11, click: () => zoom(1) }, "Fit");
  let scale = 1, dragging: { x: number; y: number; left: number; top: number } | null = null;
  // Browsers may round a scroll position to whole pixels, which would lose slow panning and pull a smooth zoom to one side. This is the exact one, until something else scrolls.
  const at = { x: 0, y: 0 }, exact = (kept: number, now: number) => Math.abs(kept - now) < 1 ? kept : now;
  let anchor: ResizeObserver | undefined;
  const unpin = () => { anchor?.disconnect(); anchor = undefined; };
  const pan = (x: number, y: number) => { unpin(); paper.scrollLeft = at.x = x; paper.scrollTop = at.y = y; };
  const zoom = (next: number, x = paper.clientWidth / 2, y = paper.clientHeight / 2) => {
    const u = (exact(at.x, paper.scrollLeft) + x) / scale, v = (exact(at.y, paper.scrollTop) + y) / scale;
    scale = clamp(next, 1, 6);
    whole.style.width = whole.style.height = 100 * scale + "%";
    pan(u * scale - x, v * scale - y);
    paper.classList.toggle("zoomed", scale > 1);
    smaller.toggleAttribute("disabled", scale === 1);
    larger.toggleAttribute("disabled", scale === 6);
    zoomed(scale);
  };
  const show = (x: number, z: number, k: number) => {
    zoom(k);
    const center = () => {
      const b = bounds(), ratio = Math.min(paper.clientWidth / b.width, paper.clientHeight / b.depth);
      paper.scrollLeft = at.x = paper.clientWidth * (scale - 1) / 2 + (x - b.x - b.width / 2) * ratio * scale;
      paper.scrollTop = at.y = paper.clientHeight * (scale - 1) / 2 + (z - b.z - b.depth / 2) * ratio * scale;
    };
    center();
    if (typeof ResizeObserver !== "undefined") {
      anchor = new ResizeObserver(center);
      anchor.observe(paper);
    }
  };
  paper.addEventListener("wheel", e => {
    e.preventDefault();
    zoom(scale * Math.exp(-clamp(e.deltaY, -100, 100) * .004), e.offsetX, e.offsetY);
  }, { passive: false });
  paper.addEventListener("pointerdown", e => {
    if (scale === 1) return;
    paper.setPointerCapture(e.pointerId);
    dragging = { x: e.clientX, y: e.clientY, left: paper.scrollLeft, top: paper.scrollTop };
  });
  paper.addEventListener("pointermove", e => {
    if (!dragging) return;
    pan(dragging.left + dragging.x - e.clientX, dragging.top + dragging.y - e.clientY);
  });
  paper.addEventListener("lostpointercapture", () => { dragging = null; });
  const pad: Pick<Pane, "stick" | "zoom"> = {
    stick: (x, y, dt) => {
      const step = dt * Math.max(800, paper.clientWidth);
      pan(exact(at.x, paper.scrollLeft) + x * step, exact(at.y, paper.scrollTop) + y * step);
    },
    zoom: (by, dt) => zoom(scale * Math.exp(by * dt * 1.5)),
  };
  return { paper, larger, smaller, fit, zoom, show, pad, pan, unpin };
}

interface Guide { destination?: Destination }
export function destinations(id: string, show: (x: number, z: number, zoom: number) => void, rider?: Guide) {
  const group = el("div", { class: "destinations", role: "group", "aria-label": rider ? "Guide me to" : "Zoom to" },
    el("span", {}, rider ? "Guide to" : "Zoom to"));
  const choices = (Object.keys(STOPS) as Destination[]).map(key => {
    const { name, x, z } = STOPS[key];
    const button = el("button", { id: id + key, click: () => {
      show(x, z, 5);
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
  real?: boolean; guide?: Guide;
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
  let page: Page = "map", next = 0, seen = "", told = "", scale = 1, release = () => {};
  const canvas = el("canvas", { class: "whole", role: "img", "aria-label": "Live map" }) as HTMLCanvasElement;
  const arrows = ([["left", "←", -1, 0], ["up", "↑", 0, -1], ["down", "↓", 0, 1], ["right", "→", 1, 0]] as const).map(([name, text, x, y]) =>
    el("button", { id: id + name, "aria-label": `Move the map ${name}`, click: () => chart.pan(paper.scrollLeft + x * paper.clientWidth * .3, paper.scrollTop + y * paper.clientHeight * .3) }, text));
  const chart = mapPaper(canvas, () => o.map.bounds, id, k => { scale = k; for (const a of arrows) a.toggleAttribute("disabled", k === 1); }), { paper } = chart;
  const body = el("div", { class: "rider-bag" }), keys = el("p", { class: "rider-keys" });
  const find = el("button", { id: id + "find", click: () => { const { x, z } = o.at(); chart.show(x, z, Math.max(scale, 2.5)); } }, "Find me");
  const stops = o.real ? destinations(id, chart.show, o.guide) : null;
  const nav = el("div", { class: "map-nav" }, chart.smaller, chart.fit, chart.larger, find, ...arrows, stops?.group ?? null);
  const tabs = (["map", "inventory", "jobs"] as const).map(p => ({ p, e: el("button", { id: id + p, click: () => { if (page !== p) turn(p); } }, PAGES[p]) }));
  const live = el("span", { class: "rider-live", role: "status" });
  const say = (news = "") => { live.textContent = news || "Game live"; live.classList.toggle("news", !!news); };
  const owned = () => { const p = bag.book.packs[o.seat]; return p.owned ?? p.rod; };
  let rods = owned();
  const close = () => { chart.unpin(); release(); root.remove(); canvas.width = 0; o.closed(); };
  const root = el("section", { class: "rider-panel", "data-seat": o.seat, "aria-label": `Map, inventory and jobs for ${o.name}, player ${o.seat + 1}`, /* A click must not take the page's focus, or the other rider's keys would press this button. */ mousedown: e => e.preventDefault() },
    el("div", { class: "rider-bar" }, el("strong", {}, who), o.name === `Player ${o.seat + 1}` ? null : el("span", { class: "rider-name" }, o.name), live, ...tabs.map(t => t.e),
      el("button", { class: "back", id: id + "close", click: close }, "Close")),
    paper, body, el("div", { class: "rider-foot" }, nav, keys));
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
    if (page === "map") { stops?.sync(); return o.map.live(o.seat ? 2 : 1, canvas); }
    if (stock(bag, o.seat) !== seen) return fill();
    const left = page === "inventory" && shelf.selection === "cocoa" ? Math.ceil(bag.carried(o.seat)?.drink ?? 0) : 0;
    if (left) root.querySelector(`#${id}item-status`)!.textContent = cupStatus(left);
  };
  const turn = (to: Page) => {
    page = to; root.setAttribute("data-page", to);
    paper.hidden = nav.hidden = to !== "map"; body.hidden = to === "map";
    for (const t of tabs) { t.e.setAttribute("aria-pressed", String(t.p === to)); if (t.p === (to === "map" ? "inventory" : "map")) t.e.setAttribute("data-pad", "2"); else t.e.removeAttribute("data-pad"); }
    say(); if (to !== "map") fill();
    next = 0; tick(0); bind(id + to);
  };
  host.append(root); chart.zoom(1); turn(o.first ?? "map");
  return { root, tick, close };
}
