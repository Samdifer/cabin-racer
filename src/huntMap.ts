import { type Ground, GROUNDS } from "./grounds";
import type { Stops, TrailGoal } from "./expedition";
import type { Pack } from "./logbook";
import { GAME, type Harvest, SPECIES } from "./pantry";
import { STOPS } from "./real";
import { el, type Map2 } from "./ui";

type Spot = { x: number; z: number };
export type HuntStop = TrailGoal;
export interface Hunting extends Stops { sled?: () => Spot; guide: (where: HuntStop) => void }
export interface HuntMapParts {
  id: string; hunting: Hunting;
  layer?: (active: boolean) => void;
  /** The rider's pack as it is now. It is only read. */ pack: () => Pack;
  at: () => Spot; bounds: () => Map2["bounds"];
  whole: HTMLElement; chart: { paper: HTMLElement; zoom: (k: number) => void; show: (x: number, z: number, k: number) => void };
  /** The "Guide to" row. While Hunt is open its own buttons make room for those of the hunt. */ group: HTMLElement;
  /** After the buttons changed, with the id of one that is still there if the selected one is not. */ changed?: (lost: string | null) => void;
}
interface Choice { where: HuntStop; text: string; about?: string }

const CLOSE = 5, CUTS = "Cook cuts";
function next(pack: Pack): { note: string; choices: Choice[] } {
  const p = pack.pantry, h = p?.hunt, name = h && GAME[h.species].name;
  switch (h?.step) {
    case "tag": return { note: pack.rifle ? `${name} tag · Hunt on foot inside a marked area.` : `${name} tag · Pick up the rifle upstairs at Bob’s.`, choices: [
      ...(!pack.rifle ? [{ where: "cabin" as const, text: "Bob’s rifle" }] : []),
      ...GROUNDS.filter(g => g.species === h.species).map(g => ({ where: g, text: g.name, about: `${g.name}, unit ${g.unit}, ${name}` })), { where: "visitor", text: "Swap tag" }] };
    case "down": return { note: `${name} down. Go to the mark and use Field dress.`, choices: [{ where: "harvest", text: "Field dress" }] };
    case "dressed": return { note: "Go to your parked sled and use Load.", choices: [{ where: "sled", text: "Load sled" }] };
    case "loaded": return { note: "Take it to the butcher in Hahns Peak Village.", choices: [{ where: "butcher", text: "Butcher" }] };
  }
  const cuts = !!p && SPECIES.some(s => p.meat[s].raw);
  return { note: `Start here: get a game tag at the park visitor center${cuts ? ", or cook your cuts at Bob’s" : ""}.`, choices: [{ where: "visitor", text: "Get a tag" }, ...(cuts ? [{ where: "cabin" as const, text: CUTS }] : [])] };
}
const shape = (tag: string, props: Record<string, string | number>, text = "") => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) e.setAttribute(k, String(v));
  if (text) e.append(text);
  return e;
};

export function huntMap(o: HuntMapParts) {
  const layer = shape("svg", { class: "hunt-map", "aria-hidden": "true" }) as SVGSVGElement;
  o.whole.after(layer);
  const others = [...o.group.children] as HTMLElement[], note = el("small", { class: "hunt-note", role: "status" });
  const toggle = el("button", { id: o.id + "hunt", class: "hunt-toggle", "aria-expanded": "false", click: () => {
    open = !open;
    o.layer?.(open);
    toggle.setAttribute("aria-expanded", String(open));
    for (const e of others) e.hidden = open;
    if (open) o.chart.zoom(1);
    sync();
  } }, "Hunt");
  let open = false, buttons: HTMLElement[] = [], offered = "", drawn = "", scale = 1, picked: Ground | undefined;
  o.group.append(note, toggle);

  const pick = (where: HuntStop) => {
    if (offer()) return;
    const h = o.pack().pantry?.hunt;
    const to = typeof where === "object" ? where : where === "visitor" || where === "butcher" ? o.hunting[where] : where === "cabin" ? STOPS.cabin : where === "sled" && o.hunting.sled ? o.hunting.sled() : where === "harvest" && h?.step === "down" ? h : o.at();
    picked = typeof where === "object" ? where : undefined;
    o.chart.show(to.x, to.z, CLOSE);
    draw();
    o.hunting.guide(where);
  };
  const offer = () => {
    const { note: text, choices } = next(o.pack()), key = open + text + choices.map(c => c.text);
    if (key === offered) return false;
    offered = key;
    const held = buttons.find(b => b === document.activeElement), lost = held ?? buttons.find(b => b.classList.contains("seat-focus"));
    for (const b of buttons) b.remove();
    note.replaceChildren(...(open ? [`${text} `, ...(o.pack().pantry?.hunt ? [] : SPECIES.map(s => el("b", { class: s }, GAME[s].name + " "))), "Made up for this game."] : [])); note.hidden = !open;
    buttons = open ? choices.map((c, i) => el("button", { id: `${o.id}hunt-${i}`, ...(c.about ? { "aria-label": c.about } : {}), ...(i ? {} : { class: "hunt-next" }), click: () => pick(c.where) }, c.text)) : [];
    o.group.append(...buttons);
    picked = undefined;
    if (held) toggle.focus({ preventScroll: true });
    o.changed?.(lost ? toggle.id : null);
    return true;
  };
  const draw = () => {
    const b = o.bounds(), { paper } = o.chart, k = Math.min(paper.clientWidth / b.width, paper.clientHeight / b.depth) * scale;
    if (!(k > 0)) return;
    layer.style.width = layer.style.height = 100 * scale + "%";
    layer.style.setProperty("--metres", String(1 / k));
    const h: Harvest | undefined = o.pack().pantry?.hunt, wide = GROUNDS.filter(g => g === picked || g.radius * 2 * k >= 60);
    const key = JSON.stringify([open, h, b, wide.map(g => g.name)]);
    if (key === drawn) return;
    drawn = key;
    layer.setAttribute("viewBox", `${b.x} ${b.z} ${b.width} ${b.depth}`);
    const mark = ({ x, z }: Spot, text: string, kind: string) => [
      ...["edge", "face"].map(part => shape("path", { d: `M${x} ${z}h0`, class: `hunt-${part} ${kind}` })),
      shape("text", { x, y: z, class: kind, ...(kind === "visitor" ? { dx: "-.85em", dy: ".35em" } : kind === "butcher" && open ? { dx: ".85em", dy: ".4em", "text-anchor": "start" } : { dy: "-.85em" }) }, text)];
    const areas = GROUNDS.flatMap(g => {
      const allowed = h?.step === "tag" && h.species === g.species;
      if (!open && !allowed) return [];
      const { name } = GAME[g.species], state = `${g.species}${allowed ? " allowed" : h ? " closed" : ""}`;
      return [shape("circle", { cx: g.x, cy: g.z, r: g.radius, class: state }),
        ...(wide.includes(g) ? [[g.name, "-.2em"], [`${name} · Unit ${g.unit}`, ".95em"]] : [[String(g.unit), ".35em"]]).map(([text, dy]) => shape("text", { x: g.x, y: g.z, dy, class: state }, text))];
    });
    layer.replaceChildren(...areas,
      ...(open ? [...mark(STOPS.cabin, "Bob’s", "cabin"), ...mark(o.hunting.visitor, "Tags", "visitor")] : []),
      ...(open || h?.step === "loaded" ? mark(o.hunting.butcher, "Butcher", "butcher") : []),
      ...(h?.step === "down" ? mark(h, `Your ${GAME[h.species].name.toLowerCase()}`, "down") : []));
  };
  const sync = () => { offer(); draw(); };
  sync();
  return { sync, get active() { return open; }, zoomed: (k: number) => { scale = k; draw(); } };
}
