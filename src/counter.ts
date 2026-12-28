import { FISH, RODS } from "./fishing";
import { icon } from "./gear";
import type { Pane, Scheme } from "./input";
import { buy, buyCocoa, CUP, DRINK, equip, type Pack } from "./logbook";
import type { RiderPanel } from "./panel";
import { el, rich } from "./ui";

/** What the restaurant cooks. `seconds` is how long the rider runs faster on foot. */
export const MEALS = [
  { id: "burger", name: "Burger", cost: 50, seconds: 60 },
  { id: "steak", name: "Steak", cost: 100, seconds: 120 },
] as const;
/** One rider's meal on this ride: the seconds of running boost left, 0 for none. The game counts it down. */
export interface Meal { seconds: number }
export function buyMeal(p: Pack, meal: Meal, dish: typeof MEALS[number]) {
  if (meal.seconds > 0 || p.balance < dish.cost) return false;
  p.balance -= dish.cost; meal.seconds = dish.seconds;
  return true;
}

export interface CounterPanelParts {
  seat: number; name: string; color: string; counter: "store" | "diner"; pack: Pack; meal: Meal;
  kind: () => Scheme; /** The line of [buttons] at the foot, "" for none. */ hint: () => string;
  bind: (pane: Pane) => () => void;
  /** The pack changed, so save it. `rod` is the number of a rod that was just bought. */ sold: (rod?: number) => void;
  closed: () => void;
}
interface Good { id: string; name: string; gain: string; art: HTMLElement; tag: () => string; blockedReason: () => string | null; take: () => string }

const points = (n: number) => n.toLocaleString("en-US") + " pts";
const ART = ["jig", "lake", "deep"] as const;
const OPEN_GUARD_MS = 400;

export function counterPanel(o: CounterPanelParts, host: HTMLElement): RiderPanel {
  const id = `counter-${o.seat}-`, { pack: p, meal } = o, title = o.counter === "store" ? "General store" : "Restaurant", opened = performance.now();
  const short = (cost: number) => p.balance < cost ? `You need ${points(cost - p.balance)} more.` : null;
  const cocoa = (): Good => ({
    id: "cocoa", name: "Hot chocolate", gain: `Double your own sled’s speed for ${DRINK} seconds`, art: icon("cocoa"),
    tag: () => p.cocoa ? "Packed" : `Buy · ${points(CUP)}`,
    blockedReason: () => p.cocoa ? "You have a cup. Open Inventory on the map to drink it." : short(CUP),
    take: () => { buyCocoa(p); o.sold(); return "Hot chocolate packed. Drink it from Inventory on the map."; },
  });
  const rod = (n: number): Good => {
    const { name, cost, reach } = RODS[n], have = () => n <= (p.owned ?? p.rod);
    return {
      id: "rod-" + n, name, gain: `Adds ${FISH[reach - 1]}`, art: icon(ART[n]),
      tag: () => p.rod === n ? "Equipped" : have() ? "Equip" : `Buy · ${points(cost)}`,
      blockedReason: () => p.rod === n ? `Your ${name} is equipped.` : have() ? null : short(cost),
      take: () => {
        if (have()) { equip(p, n); o.sold(); return `${name} equipped.`; }
        buy(p, n); o.sold(n); return `${name} bought and equipped.`;
      },
    };
  };
  const dish = (m: typeof MEALS[number]): Good => ({
    id: m.id, name: m.name, gain: `Run faster on foot for ${m.seconds} seconds`, art: el("span", { class: "photo meal " + m.id }),
    tag: () => `Buy · ${points(m.cost)}`,
    blockedReason: () => meal.seconds > 0 ? "One meal at a time. Wait until the boost ends." : short(m.cost),
    take: () => { buyMeal(p, meal, m); o.sold(); return `${m.name} eaten for ${points(m.cost)}.`; },
  });
  const goods = o.counter === "store" ? [cocoa(), ...RODS.flatMap((r, n) => r.cost ? [rod(n)] : [])] : MEALS.map(dish);

  const wallet = el("b", { class: "counter-pts" }), note = el("p", { class: "counter-note", hidden: o.counter === "store" }), news = el("p", { class: "job-news", role: "status" }), keys = el("p", { class: "rider-keys" });
  const rows = goods.map(g => {
    const tag = el("b", {});
    const row = el("button", { class: "good", id: id + g.id, click: e => {
      if (performance.now() - opened < OPEN_GUARD_MS || (e instanceof MouseEvent && e.detail > 1)) return;
      news.textContent = g.blockedReason() ?? g.take(); draw();
    } }, g.art, el("span", {}, el("strong", {}, g.name), el("small", {}, g.gain)), tag);
    return { g, row, tag };
  });
  const draw = () => {
    wallet.textContent = points(p.balance);
    note.textContent = meal.seconds > 0 ? `Running boost · ${Math.ceil(meal.seconds)} s left` : "One meal at a time, for this ride";
    for (const { g, row, tag } of rows) { tag.textContent = g.tag(); row.setAttribute("aria-disabled", String(g.blockedReason() !== null)); }
  };
  let next = 0, told = "", release = () => {};
  const tick = (now: number) => {
    if (now < next) return;
    next = now + .25; draw();
    const hint = o.hint(); if (hint !== told) { told = hint; keys.replaceChildren(...rich(o.kind(), hint)); }
  };
  const close = () => { if (!root.parentElement) return; release(); root.remove(); o.closed(); };
  const root = el("section", {
    class: "rider-panel job-panel counter-panel", "data-seat": o.seat, "aria-label": `${title} for ${o.name}, player ${o.seat + 1}`,
    mousedown: e => e.preventDefault(),
    // A key held down on a focused button must not order again when the boost runs out.
    keydown: e => { if (e instanceof KeyboardEvent && e.repeat && e.key !== "Tab") e.preventDefault(); },
  },
    el("div", { class: "rider-bar" }, el("strong", {}, `P${o.seat + 1}`), o.name === `Player ${o.seat + 1}` ? null : el("span", { class: "rider-name" }, o.name), el("span", { class: "rider-live" }, title), wallet,
      el("button", { class: "back", id: id + "close", click: close }, "Close")),
    note, el("div", { class: "job-list" }, ...rows.map(r => r.row)), news, keys);
  root.style.setProperty("--rider", o.color);
  host.append(root); tick(0);
  release = o.bind({ root, selected: id + goods[0].id });
  return { root, tick, close };
}
