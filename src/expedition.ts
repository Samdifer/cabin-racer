import { type Ground, groundAt, GROUNDS } from "./grounds";
import type { Pack } from "./logbook";
import { dress, GAME, loadGame } from "./pantry";

export type TrailGoal = Ground | "cabin" | "visitor" | "butcher" | "harvest" | "sled";
type Place = { x: number; z: number };
export interface Stops { visitor: Place; butcher: Place }
interface Snowmobile extends Place { y: number; dead: number; parked: boolean; buried: boolean }
type Travel = { x: number; z: number; text: string; close: number };
const distance = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.z - q.z);
const available = (sled: Snowmobile) => sled.parked && sled.dead <= 0 && !sled.buried;
export const atButcher = (sled: Snowmobile, stops: Stops) => available(sled) && distance(sled, stops.butcher) <= 32;

export function fieldAction(pack: Pack, here: Place & {y: number}, own: Snowmobile, snowmobile: boolean) {
  const h = pack.pantry?.hunt;
  if (h?.step === "down" && distance(here, h) <= 4.8)
    return { text: "Field dress " + GAME[h.species].name.toLowerCase(), take: () => pack.pantry?.hunt === h && distance(here, h) <= 4.8 && dress(pack) };
  const canLoad = () => snowmobile && available(own) && distance(here, own) <= 5.5 && Math.abs(here.y - own.y) <= 3;
  if (h?.step === "dressed" && canLoad())
    return { text: "Load onto sled", take: () => pack.pantry?.hunt === h && canLoad() && loadGame(pack) };
}

export function nextStop(pack: Pack, here: Place): TrailGoal | undefined {
  const h = pack.pantry?.hunt;
  if (!h) return;
  if (h.step === "down") return "harvest";
  if (h.step === "dressed") return "sled";
  if (h.step === "loaded") return "butcher";
  if (!pack.rifle) return "cabin";
  return GROUNDS.filter(g => g.species === h.species).sort((a, b) => distance(a, here) - distance(b, here))[0];
}

export function travel(to: TrailGoal, stops: Stops, pack: Pack, sled: Place): Travel | undefined {
  const h = pack.pantry?.hunt;
  switch (to) {
    case "visitor": return { ...stops.visitor, text: "Park office · Tags", close: 3 };
    case "butcher": return { ...stops.butcher, text: "Wade’s Butcher Shop", close: 3 };
    case "cabin": return { x: 0, z: 0, text: pack.rifle ? "Bob’s cabin" : "Bob’s rifle rack", close: 20 };
    case "harvest": return h?.step === "down" ? { x: h.x, z: h.z, text: "Field dress", close: 3 } : undefined;
    case "sled": return { x: sled.x, z: sled.z, text: "Your sled", close: 3 };
    default: return { x: to.x, z: to.z, text: to.name + " · " + GAME[to.species].name, close: 28 };
  }
}

export function fieldNote(pack: Pack, at: Place, onFoot: boolean, armed: boolean, snowmobile: boolean) {
  const h = pack.pantry?.hunt;
  if (!h) return;
  const name = GAME[h.species].name;
  if (h.step === "down") return name + " · Field dress on foot";
  if (h.step === "dressed") return snowmobile ? name + " · Load your sled" : "Load in snowmobile mode";
  if (h.step === "loaded") return snowmobile ? name + " · Deliver to Wade" : "Deliver in snowmobile mode";
  if (!pack.rifle) return "Rifle upstairs at Bob’s";
  const g = groundAt(at);
  if (!g) return name + " tag · Map → Hunt";
  if (g.species !== h.species) return name + " tag · Wrong area";
  if (!onFoot) return name + " · Get off to hunt";
  if (!armed) return "Inventory → Take out rifle";
  return name + " · Unit " + g.unit;
}
