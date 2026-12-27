import type { Pane, Scheme } from "./input";
import { cleanName, type Rider, type SledId } from "./rider";
import { board, builder, COLUMN, el, type Garage, type Mode, rich, type Tab } from "./ui";

/** Keeps the finished draft of a rider who builds alone. A name nobody touched stays what it is now: a newer one may have come over the network. True when the name was changed here. */
export function accept(riders: Rider[], i: number, draft: Rider, before: string): boolean {
  const edited = cleanName(draft.name) !== before;
  riders[i] = { ...draft, built: true, name: cleanName(edited ? draft.name : riders[i].name) };
  return edited;
}

type Want = "edit" | "ready" | "leave";
const HOME = "Done · Play menu", READY: Record<Mode, string> = { race: "Ready to race", rings: "Ready to race", ride: "Ready to ride", ski: "Ready to ski", school: "Ready for school", pvp: "Ready for PvP", cabin: "Ready to visit" };

export interface SetupParts {
  /** What starts when both are ready; null goes back to the Play menu. */ to: Mode | null; homeLabel?: string;
  /** The saved riders. Every change goes in here at once, except a name still waiting in `typed`. */ riders: Rider[];
  /** Names that wait here until their rider is finished, when others can see them. */ typed: (string | null)[];
  swap: boolean; horses: boolean;
  kind(i: number): Scheme; xbox(i: number): boolean; missing(i: number): boolean; half(i: number): number;
  bind(i: number, pane: Pane): () => void;
  model(i: number, draft: Rider): { changed(): void; tab(t: Tab): void; turn(by: number): void; open?: readonly SledId[]; garage?: Garage };
  click(): void;
  /** True when the browser really kept it. */ save(): boolean;
  /** Tells everybody a rider's new name; null when names stay in this browser. */ publish: ((i: number) => void) | null;
  /** Both are ready. */ done(): void;
  leave(): void;
}
export interface Setup { tick(): void; close(): void }

export function setup(o: SetupParts, host: HTMLElement): Setup {
  const want: Want[] = ["edit", "edit"], before = o.riders.map(r => cleanName(r.name));
  const drafts = [0, 1].map((i): Rider => ({ ...structuredClone(o.riders[i]), name: o.typed[i] ?? o.riders[i].name }));
  const state = () => JSON.stringify([o.riders, o.typed]);
  let over = false, kept = o.save(), stored = state();
  const close = () => { over = true; for (const s of seats) s.release(); };
  const keep = (i: number) => {
    if (over) return;
    const name = cleanName(drafts[i].name), now = o.riders[i];
    if (o.publish) o.typed[i] = name === before[i] ? null : name;
    o.riders[i] = { ...drafts[i], look: { ...drafts[i].look }, built: now.built, name: o.publish ? now.name : name };
    const next = state(); if (kept && next === stored) return;
    stored = next; kept = o.save(); tick();
  };
  const end = (finished: boolean) => {
    if (over) return;
    const renamed = [0, 1].filter(i => o.typed[i] !== null && !seats[i].typing());
    for (const i of renamed) { o.riders[i].name = o.typed[i] ?? ""; o.typed[i] = null; }
    if (finished) for (const r of o.riders) r.built = true;
    close(); o.save();
    if (o.publish) renamed.forEach(o.publish);
    if (finished) o.done(); else o.leave();
  };
  const turn = (i: number, to: Want) => {
    if (over) return;
    want[i] = to; seats[i].show();
    if (want.includes("edit")) tick(); else end(want.every(w => w === "ready"));
  };
  const seat = (i: number) => {
    const id = `p${i}-`, other = 1 - i, them = `Player ${other + 1}`, model = o.model(i, drafts[i]);
    const goal = () => o.to && want[other] !== "leave" ? READY[o.to] : o.homeLabel ?? HOME;
    const chip = el("strong", { class: "build-chip", role: "status" }), saved = el("span", { class: "build-kept", id: id + "kept", role: "status" }), hand = el("span", { class: "build-hand" }), next = el("p", { class: "build-next", id: id + "next" }), keys = el("p", { class: "build-keys" });
    const form = builder(drafts[i], i, true, {
      get press() { return o.xbox(i) ? "[A]" : "[Cross]"; }, get ready() { return goal(); }, leave: o.to ? "Back to Play" : null,
      changed: () => { model.changed(); keep(i); }, typed: () => keep(i), tab: model.tab, click: o.click, done: () => turn(i, "ready"), back: () => { o.click(); turn(i, "leave"); }, garage: model.garage,
    }, o.horses, id, model.open);
    const root = el("section", {
      class: "build-pane", "data-seat": i, "data-place": o.swap ? other : i, "aria-label": `Player ${i + 1} setup`,
      padtype: e => {
        e.stopPropagation(); if (!(e.target instanceof HTMLInputElement) || root.querySelector(".board")) return;
        o.click();
        if (o.kind(i) === "keys" && o.kind(other) !== "keys") e.target.focus(); else root.append(board(e.target, o.click, id));
      },
    }, el("header", { class: "build-bar" }, el("div", {}, el("h1", {}, `Player ${i + 1}`), chip, saved, hand, next), keys), form);
    let card: HTMLElement | null = null, alone = el("button", {}), told = "";
    const show = () => {
      root.setAttribute("data-want", want[i]); root.querySelector(".board")?.remove(); card?.remove(); card = null; told = "";
      if (want[i] === "edit") return;
      const ready = want[i] === "ready", to = (w: Want) => () => { o.click(); turn(i, w); };
      alone = el("button", { type: "button", id: id + "alone", click: () => { o.click(); end(false); } }, `Back to Play without ${them}`);
      card = el("div", { class: "sheet build-card" }, el("h2", {}, !ready ? "Back to Play" : o.to ? "Ready!" : "Done!"), el("div", { class: "row" },
        el("button", { type: "button", id: id + "change", class: "back", click: to("edit") }, "Keep editing"),
        ...(ready && o.to ? [el("button", { type: "button", id: id + "leave", click: to("leave") }, "Back to Play")] : []), alone));
      root.append(card);
    };
    const outlook = () => {
      if (o.missing(other)) return `${them} disconnected.`;
      if (want[i] !== "edit") return `${them} is still choosing.`;
      if (want[other] !== "edit") return `${them} is waiting.`;
      return o.to ? "Choose Ready to start together." : "Choose Done to return to Play.";
    };
    const tick = () => {
      const kind = o.kind(i), gone = o.missing(i), now = [kind, gone, o.missing(other), o.xbox(i), o.half(i), kept, ...want].join();
      if (now === told) return; told = now;
      const pad = kind === "pad", x = o.xbox(i); root.classList.toggle("padded", pad); root.classList.toggle("xbox", x);
      chip.textContent = want[i] === "edit" ? "Choosing" : want[i] === "leave" ? "Leaving" : o.to ? "Ready" : "Done"; hand.textContent = gone ? "Reconnect your controller" : pad && x ? "Xbox controller" : COLUMN[kind];
      saved.textContent = kept ? "Auto-saved" : "Can't save · This session only"; saved.classList.toggle("lost", !kept);
      next.textContent = outlook(); alone.hidden = !o.missing(other);
      const go = form.querySelector(`#${id}ready`); if (go) go.textContent = goal();
      keys.replaceChildren(...(pad ? [x ? "[A] Pick" : "[Cross] Pick", "[R] Turn", x ? "[B] Back" : "[Circle] Back"] : o.half(i) ? ["[Arrows] Move", "[Period (.)] Pick", "[Slash (/)] Back"] : ["[WASD] Move", "[E] Pick", "[Space] Back"]).map(t => el("span", {}, ...rich(kind, t), t === "[R] Turn" ? el("span", { class: "more" }, ", scroll") : null)));
    };
    host.append(root); show();
    const release = o.bind(i, { root, selected: id + (o.riders[i].built ? "ready" : "name"), stick: (x, y, dt) => { model.turn(x * dt * 3); const list = form.querySelector(".opts"); if (list) list.scrollTop += y * dt * 800; } });
    return { show, tick, release, typing: () => !!root.querySelector(".board") };
  };
  const seats = [seat(0), seat(1)], tick = () => { if (!over) for (const s of seats) s.tick(); };
  tick();
  return { tick, close };
}
