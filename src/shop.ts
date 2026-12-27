import { icon } from "./gear";
import { buyCocoa, buyTune, CUP, DRINK, type Pack, TUNE } from "./logbook";
import type { SledId } from "./rider";
import { el } from "./ui";

export interface Visit {
  who: string; pack: Pack; model: SledId;
  /** Why the mechanic cannot work on it now, or "". */ no: string;
  /** Paid for. Save it, and put a new tune in the sled. */ sold(): void;
  close(): void;
}
const points = (n: number) => n.toLocaleString("en-US") + " pts";

/** The counter at the SLO workshop. A "refresh" event draws it again after the logbook was open on top of it. */
export function shopSheet(v: Visit) {
  const p = v.pack, sled = `your ${v.model}`;
  let asking = false, news = "";
  const canTune = () => !v.no && !p.tuned?.includes(v.model) && p.balance >= TUNE;
  const show = (asks: boolean, focus: string, said = "") => { asking = asks; news = said; draw(focus); };
  const box = el("section", {
    class: "sheet shop", role: "dialog", "aria-modal": "true", "aria-label": "SLO workshop", refresh: () => draw(document.activeElement?.id),
    // A key still down from the ride must not buy anything.
    keydown: e => { if (e instanceof KeyboardEvent && e.repeat && e.key !== "Tab") e.preventDefault(); },
  });
  function draw(focus?: string) {
    if (asking && !canTune()) asking = false;
    box.replaceChildren(...(asking ? confirm() : counter()));
    const to = focus ? box.querySelector<HTMLButtonElement>(`#${focus}:enabled`) : null;
    (to ?? box.querySelector<HTMLButtonElement>("button:enabled"))?.focus({ preventScroll: true });
  }
  function counter() {
    const tuned = p.tuned?.includes(v.model);
    return [
      el("h2", {}, "SLO workshop"), el("p", { class: "gold" }, `${v.who} · ${points(p.balance)}`),
      el("div", { class: "ware" }, icon("cocoa"), el("div", {}, el("h3", {}, "Hot chocolate"),
        el("p", {}, p.cocoa ? "Open Inventory on the map and choose Drink." : `Double your own sled’s speed for ${DRINK} seconds in Free Ride.`)),
        el("button", { id: "shop-cocoa", disabled: !!p.cocoa || p.balance < CUP, click: () => { if (buyCocoa(p)) { v.sold(); show(false, "shop-close", "Hot chocolate packed."); } } }, p.cocoa ? "You have one" : `Buy · ${points(CUP)}`)),
      el("div", { class: "ware" }, el("div", {}, el("h3", {}, `Engine tune · ${v.model}`),
        el("p", {}, tuned ? `Hold the throttle on a long straight, or in the air, to reach 500 mph.` : v.no || `Reach 500 mph on the snow and in the air in Free Ride. This model only.`)),
        el("button", { id: "shop-tune", disabled: !canTune(), click: () => show(true, "shop-cancel") }, tuned ? "Tuned" : `Tune · ${points(TUNE)}`)),
      el("p", { class: "gold", role: "status" }, news),
      el("div", { class: "row" }, el("button", { class: "back", id: "shop-close", click: v.close }, "Back to the snow")),
    ];
  }
  function confirm() {
    return [
      el("h2", {}, `Tune ${sled}?`),
      el("p", {}, `Spend ${points(TUNE)} to unlock 500 mph on your ${v.model}, on the snow and in the air, in Free Ride. You’ll have ${points(p.balance - TUNE)} left.`),
      el("div", { class: "row" },
        el("button", { class: "main back", id: "shop-cancel", click: () => show(false, "shop-tune") }, "Not now"),
        el("button", { id: "confirm-tune", click: e => { if (e instanceof MouseEvent && e.detail > 1) return; if (canTune() && buyTune(p, v.model)) v.sold(); show(false, "shop-close", p.tuned?.includes(v.model) ? `The ${v.model} is tuned.` : ""); } }, `Tune my ${v.model} · ${points(TUNE)}`)),
    ];
  }
  draw("shop-cocoa");
  return box;
}
