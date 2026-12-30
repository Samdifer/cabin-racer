/** Who rides, what they wear and what they ride. Plain data, so it can be saved, checked and tested without drawing anything. */
export const STANDING = 0.52;
export const FIGURES = { classic: "Rider", kid: "Kid", robot: "Robot", bones: "Skeleton", bear: "Bear suit" } as const;
export const HATS = { helmet: "Helmet", beanie: "Beanie", cowboy: "Cowboy hat", trapper: "Trapper", cap: "Cap", short: "Short hair", long: "Long hair", bun: "Bun" } as const;
export const FACES = { smile: "Smile", goggles: "Goggles", shades: "Shades", moustache: "Moustache", beard: "Beard" } as const;
export const OUTFITS = { jacket: "Jacket", puffer: "Puffer vest", flannel: "Flannel", racer: "Race suit", waistcoat: "Waistcoat", overalls: "Overalls", snowsuit: "Snowsuit" } as const;
export const EXTRAS = { none: "Nothing", scarf: "Scarf", backpack: "Backpack", cape: "Cape" } as const;
/** The parts of a rider that take a colour. */
export const PARTS = { coat: "Top", legs: "Trousers", accent: "Details", hatColor: "Hat", hair: "Hair", skin: "Face" } as const;
export type Part = keyof typeof PARTS;
export interface Look extends Record<Part, number> { figure: keyof typeof FIGURES; hat: keyof typeof HATS; face: keyof typeof FACES; outfit: keyof typeof OUTFITS; extra: keyof typeof EXTRAS; /** Skinny, thin on top and wrinkled. Only Tom Collins, who is 82. */ old?: true }

/** How a ride handles, each number a multiple of the stock one. `launch` is acceleration, `grip` how fast a slide is caught, and `drift` how much boost and speed a held drift gives back. */
export interface Handling { top: number; launch: number; turn: number; grip: number; drift: number; powder: number; tough: number }
/** Each sled has its own way to win. A trait left out is stock. */
export const SLEDS = {
  Aspen: { name: "Aspen", note: "Light trail sled. Steers and pulls away best: brake late, turn in, get on the gas early.", top: 1, launch: 1.1, turn: 1.11, grip: 1, powder: 1, tough: 1 },
  Summit: { name: "Summit", note: "Heavy, with a baby moose on the back. Holds its line and shrugs off trees: keep the gas on over rough ground.", top: 0.99, launch: 1.02, turn: 1.01, grip: 1.17, powder: 1.02, tough: 1.8 },
  Comet: { name: "Comet", note: "Low race sled with a wing. Fastest on a long straight, but slow to pull away and easy to break: carry speed through the bends.", top: 1.02, launch: 0.93, turn: 0.99, grip: 0.975, powder: 0.92, tough: 0.75 },
  Drifter: { name: "Drifter", note: "Long track mountain sled. Hold a drift through the bends to refill the boost, and cut through deep snow.", top: 1, launch: 1.045, turn: 1.03, grip: 1.02, drift: 1.35, powder: 1.16, tough: 1.15 },
  Badger: { name: "Badger", note: "Short, wide plough with a roll hoop. Stays planted over bumps and takes a knock, but gives up top speed and deep snow.", top: 0.99, launch: 1, turn: 1.04, grip: 1.1, powder: 0.96, tough: 1.4 },
  Otter: { name: "Otter", note: "Low ice racer on two ski pods. Leaves the line hard, but slides wide and breaks easily: brake early and drive out straight.", top: 1.01, launch: 1.08, turn: 1.02, grip: 0.975, powder: 0.95, tough: 0.8 },
  Kestrel: { name: "Kestrel", note: "Light hill climber with one ski and a fan. Quick through bends and deep snow, but it cannot take a tree.", top: 1.005, launch: 1.03, turn: 1.04, grip: 1, powder: 1.08, tough: 0.8 },
} as const satisfies Record<string, { name: string; note: string } & Partial<Handling>>;
export type SledId = keyof typeof SLEDS;
const STOCK: Handling = { top: 1, launch: 1, turn: 1, grip: 1, drift: 1, powder: 1, tough: 1 };
const HORSE_HANDLING: Record<StockSled, Partial<Handling>> = {
  Aspen: { turn: 1.11 },
  Summit: { top: 0.99, turn: 0.97, tough: 1.8, powder: 1.02 },
  Comet: { top: 1.045, turn: 0.94, tough: 0.75, powder: 0.92 },
  Drifter: { top: 0.985, tough: 1.15, powder: 1.16 },
};
const whole = (from: Partial<Record<SledId, Partial<Handling>>>) => Object.fromEntries(Object.keys(SLEDS).map(id => [id, { ...STOCK, ...from[id as SledId] }])) as Record<SledId, Handling>;
const SLED_TABLE = whole(SLEDS), HORSE_TABLE = whole(HORSE_HANDLING);
export const handling = (id: SledId, horses = false) => (horses ? HORSE_TABLE : SLED_TABLE)[id];
export const LOANER: Handling = { ...STOCK, top: 0.985, powder: 1.16, tough: 1.15 };
export const STOCK_SLEDS = ["Aspen", "Summit", "Comet", "Drifter"] as const satisfies readonly SledId[];
/** Earned sleds. Locked wherever a list of open sleds is not given. */
export const PRIZE_SLEDS = ["Badger", "Otter", "Kestrel"] as const satisfies readonly SledId[];
export type StockSled = (typeof STOCK_SLEDS)[number];
export type PrizeSled = (typeof PRIZE_SLEDS)[number];
export const isPrize = (id: SledId): id is PrizeSled => PRIZE_SLEDS.some(p => p === id);
/** A starter for whoever may not ride an earned sled here: a locked one, on horses or in a fight. */
export const starter = (id: SledId): StockSled => (isPrize(id) ? "Aspen" : id);
/** The starters, when horses run in their place. */
export const HORSES: Record<StockSled, string> = { Aspen: "Light trail horse. Turns the tightest.", Summit: "Heavy horse. Shrugs off trees.", Comet: "Lean racer. Fastest, and the first to go up in dust.", Drifter: "Long legs. Runs fast and cool in deep snow." };
/** Whatever is said about sleds, said about horses. */
export const asHorse = (t: string) => ([[/the engine blows your sled to bricks/g, "your horse goes up in fairy dust"], [/the engine blows/g, "your horse goes up in fairy dust"], [/went to pieces/g, "went up in dust"], [/Rebuilding/g, "Gathering the dust"], [/Engines warm/g, "Horses ready"], [/engine/g, "horse"], [/machines/g, "horses"], [/Sled\b/g, "Horse"], [/sled\b/g, "horse"], [/sleds\b/g, "horses"]] as const).reduce((s, [from, to]) => s.replace(from, to), t);
export const TRAITS: Record<keyof Handling, string> = { top: "Top speed", launch: "Launch", turn: "Turning", grip: "Grip", drift: "Drift gain", powder: "Deep snow", tough: "Toughness" };
export const percent = (id: SledId, trait: keyof Handling, horses = false) => Math.round((handling(id, horses)[trait] - 1) * 1000) / 10;

export interface Rider { name: string; built: boolean; look: Look; sled: SledId; hull: number; trim: number }
export const SWATCHES: [string, number][] = [["Ember", 0xe34d22], ["Cherry", 0xb3202c], ["Sun", 0xf2a900], ["Pine", 0x2c7a3f], ["Lake", 0x027f91], ["Sky", 0x5aa9e6], ["Night", 0x2b3a55], ["Plum", 0x7c3f98], ["Rose", 0xe58aa8], ["Leather", 0x7a4b2c], ["Snow", 0xeef1f5], ["Coal", 0x23272f]];
export const SKINS: [string, number][] = [["Brick yellow", 0xf7bd42], ["Porcelain", 0xf3cfb3], ["Sand", 0xe0ac7e], ["Honey", 0xc68642], ["Chestnut", 0x8d5524], ["Espresso", 0x4f2f1d]];
export const swatches = (p: Part) => (p === "skin" ? SKINS : SWATCHES);
/** Robots and skeletons keep the face they were built with. */
export const faceless = (l: Look) => l.figure === "bones" || l.figure === "robot";
/** The parts you can actually see on this rider, with the hat and hair called what they are. */
export function parts(l: Look): [string, Part][] {
  const bear = l.figure === "bear", hair = l.hat === "short" || l.hat === "long" || l.hat === "bun", all: [Part, boolean][] = [["coat", true], ["legs", l.outfit !== "snowsuit" && (!faceless(l) || l.outfit === "overalls")], ["accent", true], ["hatColor", !bear && !hair], ["hair", (!bear && hair) || (!faceless(l) && (l.face === "moustache" || l.face === "beard"))], ["skin", !faceless(l)]];
  return all.filter(a => a[1]).map(([p]) => [PARTS[p], p]);
}
export const LONGEST_NAME = 14;
export const cleanName = (s: string) => [...s.replace(/\s+/g, " ").trim()].slice(0, LONGEST_NAME).join("").trim();
/** Puts a name where a line says `%`. */
export const named = (line: string, name: string) => line.replaceAll("%", () => name);

const base: Look = { figure: "classic", hat: "helmet", face: "smile", outfit: "jacket", extra: "none", skin: 0xf7bd42, hair: 0x7a4b2c, hatColor: 0xe34d22, coat: 0x027f91, legs: 0x2b3a55, accent: 0xeef1f5 };
const someone = (name: string, sled: SledId, hull: number, trim: number, look: Partial<Look>): Rider => ({ name, built: true, sled, hull, trim, look: { ...base, ...look } });
export const STARTERS: Rider[] = [
  { ...someone("", "Aspen", 0xe34d22, 0x2b3a55, {}), built: false },
  { ...someone("", "Aspen", 0x027f91, 0xf2a900, { hatColor: 0x027f91, coat: 0xf2a900 }), built: false },
];
/** An 82-year-old from South Carolina: skinny, white hair, and a snowsuit against the cold. */
export const TOM = someone("Tom Collins", "Comet", 0x2b3a55, 0xd9a93a, { old: true, hat: "short", face: "moustache", outfit: "snowsuit", skin: 0xf0c6a8, hair: 0xf4f6fa, coat: 0x2f4a7d, legs: 0x2f4a7d, accent: 0xf2a900 });
export const RIVALS: Rider[] = [
  someone("Marge", "Aspen", 0x5aa9e6, 0xeef1f5, { hat: "bun", face: "goggles", hair: 0xb9bec6, outfit: "flannel", coat: 0xb3202c, accent: 0x23272f, extra: "scarf" }),
  someone("Otis", "Summit", 0xf2a900, 0x23272f, { hat: "trapper", face: "beard", outfit: "overalls", hatColor: 0x7a4b2c, coat: 0xe34d22, legs: 0x2b3a55, accent: 0xd9a93a }),
  someone("Dot", "Comet", 0x7c3f98, 0xe58aa8, { figure: "kid", outfit: "racer", hatColor: 0x7c3f98, coat: 0x7c3f98, legs: 0x7c3f98, accent: 0xe58aa8 }),
  someone("Walt", "Drifter", 0x2c7a3f, 0xeef1f5, { hat: "beanie", face: "moustache", outfit: "puffer", hatColor: 0x2c7a3f, coat: 0xf2a900, accent: 0x2c7a3f }),
  someone("Juniper", "Aspen", 0x2b3a55, 0x5aa9e6, { hat: "long", face: "shades", outfit: "jacket", hair: 0x23272f, skin: 0x8d5524, coat: 0xeef1f5, accent: 0x5aa9e6 }),
  someone("Hank", "Drifter", 0xb3202c, 0xf2a900, { figure: "bear", outfit: "jacket", coat: 0x7a4b2c, legs: 0x7a4b2c, extra: "backpack", accent: 0xf2a900 }),
  someone("Pearl", "Comet", 0xeef1f5, 0x027f91, { hat: "helmet", face: "goggles", outfit: "racer", hatColor: 0xeef1f5, coat: 0x027f91, legs: 0x23272f }),
];
/** The neighbours on the porch. */
/** Who drives the groomer. */
export const DRIVER = someone("Kitty", "Aspen", 0, 0, { hat: "beanie", face: "smile", outfit: "puffer", hatColor: 0xf7bd42, coat: 0x23272f, accent: 0xc4161f, legs: 0x23272f }).look;
export const BOB = someone("Bob Kois", "Aspen", 0, 0, { hat: "cap", face: "beard", outfit: "flannel", hatColor: 0x2c7a3f, hair: 0xd5d9df, coat: 0xb3202c, accent: 0x23272f, legs: 0x2b3a55 }).look;
export const DODY = someone("Dody Kois", "Aspen", 0, 0, { hat: "bun", face: "smile", outfit: "jacket", hair: 0xd5d9df, coat: 0x7c3f98, accent: 0xe58aa8, extra: "scarf", legs: 0x2b3a55 }).look;

/** Eric Young: ice fisher, park ranger, and the one who looks after the cabins. */
export const ERIC = someone("Eric Young", "Aspen", 0, 0, { hat: "cowboy", face: "beard", outfit: "jacket", extra: "backpack", hatColor: 0xb59a6a, hair: 0x6b4a2f, coat: 0x2c5a34, accent: 0xd9a93a, legs: 0x5e4a34 }).look;
/** Runs the pumps at the Steamboat Lake Outpost. */
export const LORETTA = someone("Loretta", "Aspen", 0, 0, { hat: "long", face: "smile", outfit: "overalls", hair: 0x9a4326, skin: 0xf0c6a8, coat: 0xf2f4f7, accent: 0xd9a93a, legs: 0x1f6b4a }).look;
export const SANTA = someone("Santa", "Aspen", 0, 0, { hat: "beanie", face: "beard", outfit: "jacket", hatColor: 0xc4161f, hair: 0xf4f6fa, coat: 0xc4161f, accent: 0xf4f6fa, legs: 0xc4161f }).look;
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const pick = <T extends object>(from: T, v: unknown, other: keyof T): keyof T => (typeof v === "string" && Object.hasOwn(from, v) ? (v as keyof T) : other);
const paint = (v: unknown, other: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : other);
/** Whatever was in the browser's store becomes a whole rider. Saves from before riders existed hold only `model` and `color`. A sled that is not `open` goes back to the starter. */
export function tidy(raw: unknown, start: Rider, open: readonly SledId[] = STOCK_SLEDS): Rider {
  const r = isObject(raw) ? raw : {}, l = isObject(r.look) ? r.look : {}, d = start.look;
  return {
    name: typeof r.name === "string" ? cleanName(r.name) : "", built: r.built === true, sled: open.find(id => id === (r.sled ?? r.model)) ?? start.sled, hull: paint(r.hull ?? r.color, start.hull), trim: paint(r.trim, start.trim),
    look: { figure: pick(FIGURES, l.figure, d.figure), hat: pick(HATS, l.hat, d.hat), face: pick(FACES, l.face, d.face), outfit: pick(OUTFITS, l.outfit, d.outfit), extra: pick(EXTRAS, l.extra, d.extra), skin: paint(l.skin, d.skin), hair: paint(l.hair, d.hair), hatColor: paint(l.hatColor, d.hatColor), coat: paint(l.coat, d.coat), legs: paint(l.legs, d.legs), accent: paint(l.accent, d.accent) },
  };
}
/** Everything but the name, rolled again. */
export function surprise(r: Rider, rand: () => number = Math.random, open: readonly SledId[] = STOCK_SLEDS) {
  const any = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)], key = <T extends object>(o: T) => any(Object.keys(o) as (keyof T)[]), color = () => any(SWATCHES)[1];
  r.look = { figure: key(FIGURES), hat: key(HATS), face: key(FACES), outfit: key(OUTFITS), extra: key(EXTRAS), skin: any(SKINS)[1], hair: color(), hatColor: color(), coat: color(), legs: color(), accent: color() }; r.sled = any(open); r.hull = color(); do r.trim = color(); while (r.trim === r.hull);
}
