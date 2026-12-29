import type { CounterPanelParts } from "./counter";
import { type Ground, GROUNDS } from "./grounds";
import type { Neighbor } from "./neighbors";
import type { RiderPanel } from "./panel";
import { burnChance, butcher, cook, cooking, eat, GAME, type Pantry, pantry, SNACK, SPECIES, type Species, tag, takeSnack } from "./pantry";
import { el, rich } from "./ui";

export type Service = { kind: "talk"; person: Neighbor; desk?: "ranger" | "butcher" } | { kind: "fridge" | "range" | "fire" };
export interface VisitParts extends Pick<CounterPanelParts, "seat" | "name" | "color" | "pack" | "meal" | "kind" | "hint" | "bind" | "closed"> {
  service: Service;
  realistic: boolean;
  /** The rider still stands at the station. The panel closes itself when this turns false. */ present: () => boolean;
  /** The rider's own sled, with the animal on it, is parked at the butcher's. */ delivery: () => boolean;
  /** The pack changed, so save it. */ changed: () => void;
  warm: () => void;
  guide: (where: Ground | "butcher" | "visitor" | "cabin") => void;
  /** Bob's stove, for the fire that is one. */ stove?: { lit: () => boolean; toggle: () => void };
}
interface Act { tag?: () => string; no?: () => string | null; go: () => string }
interface Batch { species: Species; total: number; done: number; burnt: number; spent: number }

/** Game seconds one portion spends in the pan. */
export const COOK_SECONDS = 3;
const OPEN_GUARD_MS = 400;
const xp = (n: number) => n.toLocaleString("en-US");
const low = (s: Species) => GAME[s].name.toLowerCase();
const units = (s: Species) => [...new Set(GROUNDS.filter(g => g.species === s).map(g => g.unit))].sort((a, b) => a - b).join(", ");
const hasRaw = (q: Pantry) => SPECIES.some(s => q.meat[s].raw > 0);

function nextStep(q: Pantry, at: Service, delivered: boolean, rifle: boolean): string {
  const h = q.hunt, desk = at.kind === "talk" ? at.desk : undefined;
  if (at.kind === "range" && hasRaw(q)) return "Pick a portion to cook.";
  if (h?.step === "tag") return rifle ? `Hunt on foot in a marked ${low(h.species)} area. Take out your rifle in Inventory.` : `Get the rifle upstairs at Bob’s before you visit the ${low(h.species)} area.`;
  if (h?.step === "down") return `Next: go back to your ${low(h.species)} and choose Field dress.`;
  if (h?.step === "dressed") return "Next: walk to your own parked sled and choose Load.";
  if (h) return desk !== "butcher" ? `Next: ride your ${low(h.species)} to the butcher in Hahns Peak Village.` : delivered ? `Next: hand over your ${low(h.species)}.` : "Next: park your own loaded sled outside this shop.";
  if (hasRaw(q)) return "Next: cook your raw portions on a range.";
  return desk === "ranger" ? "Next: pick a tag." : "Next: get a tag from the ranger at the visitor center.";
}

export function visitPanel(o: VisitParts, host: HTMLElement): RiderPanel {
  const id = `visit-${o.seat}-`, { pack: p, meal, service } = o, q = pantry(p), opened = performance.now();
  const person = service.kind === "talk" ? service.person : null, desk = service.kind === "talk" ? service.desk : undefined;
  const title = person?.name ?? (service.kind === "fridge" ? "Fridge" : service.kind === "range" ? "Cooking range" : o.stove ? "Bob’s stove" : "Fireside");
  const news = el("p", { class: "job-news", role: "status" }), keys = el("p", { class: "rider-keys" });
  const live: (() => void)[] = [], draw = () => { for (const f of live) f(); };
  const words = (tag: string, cls: string, text: () => string) => { const e = el(tag, { class: cls }); live.push(() => { e.textContent = text(); }); return e; };
  const button = (name: string, cls: string, act: Act, ...kids: (HTMLElement | string)[]) => {
    const e = el("button", { id: id + name, class: cls, click: ev => {
      if (performance.now() - opened < OPEN_GUARD_MS || (ev instanceof MouseEvent && ev.detail > 1)) return;
      if (!o.present()) return close();
      news.textContent = act.no?.() ?? act.go(); draw();
    } }, ...kids, act.tag ? words("b", "", act.tag) : null);
    if (act.no) live.push(() => e.setAttribute("aria-disabled", String(!!act.no?.())));
    return e;
  };
  const row = (name: string, art: HTMLElement, head: string, line: string | HTMLElement, act: Act) =>
    button(name, "good", act, art, el("span", {}, el("strong", {}, head), typeof line === "string" ? el("small", {}, line) : line));
  const art = (name: string) => el("span", { class: "photo meal " + name, "aria-hidden": "true" });
  const boost = () => meal.seconds > 0 ? `Running boost · ${Math.ceil(meal.seconds)} s left` : "";
  const full = () => meal.seconds > 0 ? "One meal at a time. Wait until the boost ends." : null;

  let way: Parameters<VisitParts["guide"]>[0] | null = null;
  const guide = (name: string, where: NonNullable<typeof way>, head: string, line: string, shown: () => boolean) => {
    const e = row(name, el("i", { class: "unit", "aria-hidden": "true" }, typeof where === "string" ? "➤" : String(where.unit)), head, line, {
      tag: () => way === where ? "On map" : "Guide me",
      go: () => { way = where; o.guide(where); return `Waypoint set for ${head}.`; },
    });
    live.push(() => e.toggleAttribute("hidden", !shown()));
    return e;
  };
  const places = () => !o.realistic ? [] : [
    guide("go-butcher", "butcher", "Village butcher", "Hahns Peak Village", () => desk !== "butcher" && q.hunt?.step === "loaded"),
    guide("go-cabin", "cabin", "Bob’s cabin", "Cook your portions on the range", () => service.kind !== "range" && hasRaw(q)),
    guide("go-visitor", "visitor", "Visitor center", "The ranger hands out the tags", () => desk !== "ranger" && !q.hunt),
  ];

  function ranger(): HTMLElement[] {
    const used = () => q.hunt && q.hunt.step !== "tag" ? `Finish the ${low(q.hunt.species)} hunt you have first.` : null;
    const mine = (s: Species) => q.hunt?.species === s;
    const tiles = SPECIES.map(s => {
      const { name, portions } = GAME[s];
      const e = button("tag-" + s, "game-tag", {
        tag: () => mine(s) ? "Yours" : q.hunt?.step === "tag" ? "Swap" : "Take tag",
        no: () => used() ?? (mine(s) ? `The ${low(s)} tag is already yours.` : null),
        go: () => { tag(p, s); o.changed(); return `${name} tag is yours. Pick an area below.`; },
      }, el("strong", {}, name), el("small", {}, "Units " + units(s)), el("small", {}, `${portions} portions`));
      live.push(() => e.setAttribute("aria-pressed", String(mine(s))));
      return e;
    });
    return [
      el("p", { class: "visit-rules" }, "It is always rifle season in this made-up game. One tag at a time. No moose, ever."),
      el("div", { class: "game-tags" }, ...tiles),
      guide("go-rifle", "cabin", "Bob’s rifle", "Upstairs, by the door", () => q.hunt?.step === "tag" && !p.rifle),
      ...GROUNDS.map((g, i) => guide("ground-" + i, g, g.name, `Unit ${g.unit} · ${GAME[g.species].name}`, () => q.hunt?.step === "tag" && mine(g.species))),
      button("tag-back", "visit-plain", {
        no: () => used() ?? (q.hunt ? null : "You have no tag to hand back."),
        go: () => { tag(p, null); o.changed(); return "Tag handed back."; },
      }, "Hand back my tag"),
      ...places(),
    ];
  }
  function counter(): HTMLElement[] {
    const line = words("small", "", () => q.hunt ? `${GAME[q.hunt.species].name} · ${GAME[q.hunt.species].portions} portions` : "Elk, black bear or pronghorn. No moose.");
    return [row("process", art("cuts"), "Wrap my game", line, {
      tag: () => q.hunt?.step === "loaded" && o.delivery() ? "Hand over" : "Not here",
      no: () => q.hunt?.step !== "loaded" ? "Bring field-dressed game on your own sled first." : o.delivery() ? null : "Park your own loaded sled outside this shop first.",
      go: () => {
        const name = q.hunt ? low(q.hunt.species) : "", n = butcher(p);
        o.changed(); return `${n} raw ${name} portions, wrapped and packed.`;
      },
    }), ...places()];
  }

  let batch: Batch | null = null, time: number | undefined;
  const bar = (value: () => number, label: string) => { const e = el("progress", { max: 1, "aria-label": label }); live.push(() => e.setAttribute("value", String(value()))); return e; };
  const pan = bar(() => batch ? batch.spent / COOK_SECONDS : 0, "This portion");
  function range(): HTMLElement[] {
    const start = (s: Species, total: number) => { batch = { species: s, total, done: 0, burnt: 0, spent: 0 }; return `${GAME[s].dish} is in the pan.`; };
    const cards = SPECIES.filter(s => q.meat[s].raw || q.meat[s].cooked || q.meat[s].burnt).map(s => {
      const cuts = q.meat[s], { dish } = GAME[s], no = () => batch ? "The pan is busy. Stop it first." : cuts.raw ? null : `No raw ${low(s)} left.`;
      return el("div", { class: "visit-dish", role: "group", "aria-label": dish }, art("dish " + s),
        el("span", {}, el("strong", {}, dish), words("small", "", () => `${cuts.raw} raw · ${cuts.cooked} cooked · ${cuts.burnt} burnt`),
          words("small", "", () => { const risk = Math.round(burnChance(q.xp, s) * 100); return `${risk ? `Burn risk ${risk}%` : "Never burns now"} · ${GAME[s].xp} XP each`; })),
        el("div", { class: "visit-acts" },
          button("one-" + s, "main", { no, go: () => start(s, 1) }, "Cook one"),
          button("all-" + s, "main", { no, go: () => start(s, cuts.raw) }, "Cook all"),
          button("eat-" + s, "", { no: () => cuts.cooked ? full() : "Cook a portion first.", go: () => { eat(p, s, meal); o.changed(); return `${dish} eaten. You run faster on foot.`; } }, "Eat")));
    });
    return cards.length ? [...cards, ...places()] : [el("p", { class: "visit-rules" }, "You have no portions yet."), ...places()];
  }
  const stove = () => [
    el("div", { class: "visit-meter" }, words("b", "", () => `Cooking level ${cooking(q.xp).level}`), words("span", "", () => { const { next } = cooking(q.xp); return next === null ? `${xp(q.xp)} XP · top level` : `${xp(q.xp)} / ${xp(next)} XP`; }),
      bar(() => { const { next } = cooking(q.xp); return next === null ? 1 : q.xp / next; }, "Cooking skill")),
    el("div", { class: "visit-meter pan" }, words("b", "", () => batch ? GAME[batch.species].dish : "The pan is empty"), words("span", "", () => batch ? `Portion ${batch.done + 1} of ${batch.total}` : ""), pan,
      button("stop", "", { no: () => batch ? null : "Nothing is cooking.", go: () => { batch = null; return "Stopped. What was not done is still raw."; } }, "Stop")),
  ];
  function simmer(dt: number) {
    const b = batch; if (!b) return;
    b.spent += dt;
    while (batch === b && b.spent >= COOK_SECONDS) {
      const was = cooking(q.xp).level, done = cook(p, b.species), { dish, xp: gain } = GAME[b.species];
      if (!done) { batch = null; news.textContent = `No raw ${low(b.species)} left.`; break; }
      b.spent -= COOK_SECONDS; b.done++; if (done === "burnt") b.burnt++;
      const { level } = cooking(q.xp), up = level > was ? ` Cooking level ${level}!` : "";
      if (b.done === b.total) batch = null;
      news.textContent = (!batch && b.total > 1 ? `All done: ${b.total - b.burnt} cooked, ${b.burnt} burnt.` : done === "burnt" ? `${dish} burnt. No XP.` : `${dish} cooked. +${gain} XP.`) + up;
      o.changed();
    }
    draw();
  }

  const pocketFull = () => q.snacks >= SNACK.most;
  const fridge = () => [
    row("take", art("snack"), "Trail snack", words("small", "", () => `${q.snacks} in your pocket`), {
      tag: () => pocketFull() ? "Pocket full" : "Take one", no: () => pocketFull() ? "Your snack pocket is full." : null,
      go: () => { takeSnack(p); o.changed(); return "Snack packed."; },
    }),
    row("eat", art("snack"), "Eat a snack", "Run a little faster on foot", {
      tag: () => "Eat", no: () => q.snacks ? full() : "Take a snack first.",
      go: () => { eat(p, "snack", meal); o.changed(); return "Snack eaten. You run faster on foot."; },
    }),
  ];
  const fire = () => {
    const { stove: s } = o;
    return [
      row("warm", art("flame"), "Warm up", "Hold your hands to the heat", { tag: () => "Warm up", no: () => s && !s.lit() ? "The stove is cold. Light it first." : null, go: () => { o.warm(); return "Warm right down to your boots."; } }),
      ...(s ? [row("stove", art("flame"), "Stove", words("small", "", () => s.lit() ? "Burning" : "Cold"), { tag: () => s.lit() ? "Damp" : "Light", go: () => { s.toggle(); return s.lit() ? "The stove is lit." : "The stove is damped."; } })] : []),
    ];
  };

  const bubble = el("p", { role: "status" }, person?.hello ?? ""), asked: HTMLElement[] = (person?.talk ?? []).map(({ ask, answer }, i) =>
    button("ask-" + i, "visit-ask", { go: () => { bubble.textContent = answer; asked.forEach((e, k) => e.setAttribute("aria-pressed", String(k === i))); return ""; } }, ask));
  const work = desk === "ranger" ? ranger() : desk === "butcher" ? counter() : service.kind === "range" ? range() : service.kind === "fridge" ? fridge() : service.kind === "fire" ? fire() : [];
  const list = el("div", { class: "job-list" }, ...work, ...asked);
  const tabs = desk ? (["desk", "talk"] as const).map(t => ({ t, e: button(t, "", { go: () => { turn(t); return ""; } }, t === "talk" ? "Talk" : desk === "ranger" ? "Tags" : "Shop") })) : [];
  const turn = (to: "desk" | "talk") => {
    list.replaceChildren(...(to === "talk" ? asked : work)); list.scrollTop = 0;
    for (const { t, e } of tabs) { e.setAttribute("aria-pressed", String(t === to)); if (t === to) e.removeAttribute("data-pad"); else e.setAttribute("data-pad", "2"); }
  };
  const side = el("div", { class: "visit-side" },
    person ? el("div", { class: "visit-who" }, el("i", { class: "visit-face", style: `background:#${person.color.toString(16).padStart(6, "0")}`, "aria-hidden": "true" }, person.name[0]), el("div", {}, el("small", {}, person.job), bubble)) : null,
    ...(service.kind === "range" ? stove() : []),
    desk || service.kind === "range" ? words("p", "visit-next", () => o.realistic ? nextStep(q, service, o.delivery(), !!p.rifle) :
      hasRaw(q) ? "Pick a portion to cook." : "Hunt for meat in Whole Valley Realistic.") : null,
    service.kind === "range" || service.kind === "fridge" ? words("p", "visit-boost", boost) : null);

  let next = 0, told = "", release = () => {};
  const hint = () => { const h = o.hint(); if (h !== told) { told = h; keys.replaceChildren(...rich(o.kind(), h)); } };
  const tick = (now: number) => {
    if (!root.parentElement) return;
    if (!o.present()) return close();
    const dt = Math.max(0, now - (time ?? now)); time = now;
    if (batch) simmer(dt);
    if (now < next) return;
    next = now + .25; draw(); hint();
  };
  const close = () => { if (!root.parentElement) return; batch = null; release(); root.remove(); o.closed(); };
  const root = el("section", {
    class: "rider-panel job-panel counter-panel visit-panel", "data-seat": o.seat, "data-visit": desk ?? service.kind, "aria-label": `${title} for ${o.name}, player ${o.seat + 1}`,
    mousedown: e => e.preventDefault(),
    keydown: e => { if (e instanceof KeyboardEvent && e.repeat && e.key !== "Tab") e.preventDefault(); },
  },
    el("div", { class: "rider-bar" }, el("strong", {}, `P${o.seat + 1}`), el("span", { class: "rider-live" }, title), ...tabs.map(t => t.e),
      el("button", { class: "back", id: id + "close", click: close }, "Close")),
    side, list, news, keys);
  root.style.setProperty("--rider", o.color);
  if (desk) turn("desk");
  host.append(root); draw(); hint();
  const first = (work[0] ? [...list.querySelectorAll<HTMLElement>("button")] : asked).find(e => !e.matches("[hidden]"));
  release = o.bind({ root, selected: first?.id, stick: (_, y, dt) => { list.scrollTop += y * dt * 800; } });
  return { root, tick, close };
}
