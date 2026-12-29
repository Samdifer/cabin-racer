import { KINDS } from "./birds";
import { icon } from "./gear";
import { isPaid, type Job, JOBS, progressOf } from "./jobs";
import { LEGENDS, WHO } from "./legends";
import type { Logbook, Pack } from "./logbook";
import { album } from "./photos";
import { el, riderName, type Settings } from "./ui";

const number = (n: number) => n.toLocaleString("en-US");
/** Whose jobs, and which one is unfolded: undefined for the first that is left, null for none. */
export interface JobShelf { player: number; open?: string | null; idPrefix: string }

function strip(p: Pack, seat: number, target: number) {
  const taken = p.jobs?.photos ?? [], mine = album(seat);
  return el("span", { class: "job-photos" }, ...Array.from({ length: target }, (_, k) => {
    const bird = KINDS.find(b => b.id === taken[k]); if (!bird) return el("span", { class: "empty" });
    const frame = el("span", { title: bird.name }), url = mine[bird.id];
    frame.append(url ? el("img", { src: url, alt: bird.name, error: () => frame.replaceChildren(icon(bird.name)) }) : icon(bird.name)); return frame;
  }));
}
function legendStrip(p: Pack, seat: number) {
  const mine = album(seat);
  return el("span", { class: "job-photos legends" }, ...WHO.map(who => {
    const name = LEGENDS[who], url = mine[who], taken = p.jobs?.legends?.includes(who), frame = el("span", taken ? { title: name } : { class: "empty" }, name);
    if (taken && url) frame.replaceChildren(el("img", { src: url, alt: name, error: () => frame.replaceChildren(name) }));
    return frame;
  }));
}
export function jobBoard(book: Logbook, shelf: JobShelf, body: HTMLElement, redraw: (id: string) => void, riders: HTMLElement[] = []) {
  const p = book.packs[shelf.player], done = JOBS.filter(q => isPaid(p, q)).length;
  const open = shelf.open === undefined ? JOBS.find(q => !isPaid(p, q))?.id : shelf.open;
  const card = (q: Job) => {
    const id = shelf.idPrefix + "job-" + q.id, paid = isPaid(p, q), have = progressOf(p, q), on = open === q.id, unit = q.unit ?? "";
    return el("button", { id, class: "job" + (paid ? " paid" : ""), "aria-expanded": String(on), click: () => { shelf.open = on ? null : q.id; redraw(id); } },
      icon(q.art), el("span", { class: "job-text" }, el("small", {}, q.who), el("strong", {}, q.title), el("span", {}, q.ask)),
      el("b", { class: "job-pay" }, paid ? "✓ Paid" : number(q.pay) + " pts"),
      el("progress", { max: q.target, value: have, "aria-label": q.title }), el("small", { class: "job-count" }, q.unit && have ? `Best ${have}${unit} of ${q.target}${unit}` : `${have} of ${q.target}${unit}`),
      q.id === "birds" && (on || have) ? strip(p, shelf.player, q.target) : null,
      q.id === "legends" && (on || have) ? legendStrip(p, shelf.player) : null,
      on ? el("span", { class: "job-hint" }, paid ? `Done. ${number(q.pay)} points went to your wallet.` : q.hint) : null);
  };
  body.append(el("div", { class: "book-heading" }, el("h2", {}, "Cabin jobs"), el("div", { class: "choices" }, ...riders), el("strong", { class: "wallet" }, icon("points"), number(p.balance) + " pts")),
    el("div", { class: "section-head" }, el("h3", {}, done === JOBS.length ? "Every job is done" : "Do them in any order"), el("span", {}, `${done} of ${JOBS.length} paid`)),
    el("div", { class: "jobs" }, ...JOBS.map(card)));
}
export const jobRiders = (set: Settings, shelf: JobShelf, redraw: (id: string) => void) => set.players < 2 ? [] : set.riders.slice(0, 2).map((r, i) => {
  const id = `${shelf.idPrefix}jobs-${i}`; return el("button", { id, "aria-pressed": String(shelf.player === i), click: () => { shelf.player = i; shelf.open = undefined; redraw(id); } }, `P${i + 1} · ${riderName(r, i)}`);
});
export function jobSheet(book: Logbook, set: Settings, close: () => void) {
  const shelf: JobShelf = { player: 0, idPrefix: "board-" }, body = el("div", { class: "book-body" });
  const draw = (id = "") => {
    const top = body.scrollTop; body.replaceChildren(); jobBoard(book, shelf, body, draw, jobRiders(set, shelf, draw)); body.scrollTop = top;
    if (id) body.querySelector<HTMLElement>("#" + id)?.focus();
  };
  draw();
  return el("section", { class: "sheet logbook", role: "dialog", "aria-modal": "true", "aria-label": "Cabin jobs" }, el("div", { class: "book-nav" }, el("button", { class: "back", id: "board-close", click: close }, "Back")), body);
}
