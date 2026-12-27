const LAPS = ["1 lap", "2 laps", "3 laps", "5 laps"] as const;
export const RING = "Ring race", FREE = "Free ride", PARK = "Rabbit Ears Park";
/** The lake, iceway and canyon courses got longer. Their plain lap routes keep the results of the older courses. */
export const LONG = " · long";
const LONG_LAPS = LAPS.map((r): `${typeof r}${typeof LONG}` => `${r}${LONG}`);
const REAL = ["Park circuit", "SLO by road", "SLO single-track"] as const;
export const FAST = " · 500 mph";
const fast = <T extends string>(routes: readonly T[]) => routes.map((r): `${T}${typeof FAST}` => `${r}${FAST}`);
export const ROUTES = [...LAPS, ...REAL, PARK, RING, FREE, ...fast([...LAPS, ...REAL, RING]), ...LONG_LAPS, ...fast(LONG_LAPS)] as const;
export type Route = typeof ROUTES[number];
export const COURSES = {
  quay: [...LAPS, FREE, ...fast(LAPS)],
  creek: [...LAPS, FREE, ...fast(LAPS)],
  timber: [...LAPS, FREE, ...fast(LAPS)],
  sand: [...LAPS, FREE, ...fast(LAPS)],
  park: [...LAPS, FREE, ...fast(LAPS)],
  valley: [...LAPS, RING, FREE, ...fast([...LAPS, RING])],
  real: [...REAL, PARK, RING, FREE, ...fast([...REAL, RING])],
  lake: [...LONG_LAPS, ...LAPS, ...fast([...LONG_LAPS, ...LAPS])],
  iceway: [...LONG_LAPS, ...LAPS, ...fast([...LONG_LAPS, ...LAPS])],
  canyon: [...LONG_LAPS, ...LAPS, ...fast([...LONG_LAPS, ...LAPS])],
} as const satisfies Record<string, readonly Route[]>;
export type Track = keyof typeof COURSES;
export const TRACKS = Object.keys(COURSES) as Track[];

export const FISH = ["Rainbow trout", "Cutthroat trout", "Brook trout", "Lake trout"] as const;
export const MAMMALS = ["Moose", "Black bear", "Pronghorn", "Moose calf", "Horse", "Biscuit", "Bison"] as const;
export const BIRDS = [
  "Bald eagle in flight", "Bald eagle on her nest", "Red-tailed hawk", "Great horned owl", "Common raven",
  "Black-billed magpie", "Steller's jay", "Mountain chickadee", "Pine grosbeak", "Dusky grouse",
] as const;
export const SPECIES = [...FISH, ...MAMMALS, ...BIRDS] as const;
export type Species = typeof SPECIES[number];
export const BADGES = [
  "First tracks", "Through the clouds", "High score", "Trail scout", "Sharp eyes",
  "Wild neighbors", "First catch", "Tackle box", "Lake expert", "Park rider",
] as const;
export type Badge = typeof BADGES[number];

export type Seat = 0 | 1;
export type RunOrder = "time" | "points";
export interface Run { timeMs: number; points: number }
export type ArcadeEvent =
  | { kind: "name"; editedAt: number }
  | { kind: "finish"; track: Track; route: Route; timeMs: number; points: number }
  | { kind: "discover"; track: Track; species: Species }
  | { kind: "upgrade"; rod: 1 | 2 };
export type ArcadeRequest =
  | { op: "me" }
  | { op: "post"; seat: Seat; name: string; event: ArcadeEvent }
  | { op: "board"; order: RunOrder; track: Track; route: Route }
  | { op: "board"; order: "achievements" };

export interface Profile { name: string; editedAt: number; badges: Badge[] }
export interface MeReply { riders: [Profile | null, Profile | null] }
export interface PostReply { ok: true }
/** `seat` is there only on the viewer's own rows. */
export interface RunRow extends Run { name: string; seat?: Seat }
export interface BoardReply { rows: RunRow[] }
export interface BadgeRow { name: string; badges: Badge[]; seat?: Seat }
export interface AchievementsReply { rows: BadgeRow[] }
export type ReplyTo<R extends ArcadeRequest> =
  R extends { op: "me" } ? MeReply : R extends { op: "post" } ? PostReply : R extends { order: "achievements" } ? AchievementsReply : BoardReply;

export const BOARD_SIZE = 10;
export const LONGEST_NAME = 14;
export const MIN_TIME_MS = 5_000;
export const MAX_TIME_MS = 86_400_000;
export const MAX_POINTS = 10_000_000;
export const MAX_CLOCK_AHEAD_MS = 86_400_000;
const LONGEST_RAW_NAME = 256;

export function cleanName(s: string) {
  const text = s.replace(/[\s\p{Cc}\p{Cs}\p{Bidi_Control}\u00ad\u200b\u2060]+/gu, " ").trim();
  const name = [...text].slice(0, LONGEST_NAME).join("").trim();
  return /[^\p{Default_Ignorable_Code_Point}\s]/u.test(name) ? name : "";
}

const oneOf = <T extends string>(names: readonly T[], value: unknown): value is T => names.some(n => n === value);
const exact = <K extends string>(value: unknown, keys: readonly K[]): value is Record<K, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
/** JSON can carry -0, which Convex stores and sorts apart from 0. Adding 0 makes it 0. */
const whole = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max ? value + 0 : null;
const course = (track: unknown, route: unknown) =>
  oneOf(TRACKS, track) && oneOf<Route>(COURSES[track], route) ? { track, route } : null;

function parseEvent(raw: unknown, now: number): ArcadeEvent | null {
  if (exact(raw, ["kind", "editedAt"])) {
    const editedAt = whole(raw.editedAt, 1, now + MAX_CLOCK_AHEAD_MS);
    return raw.kind === "name" && editedAt !== null ? { kind: "name", editedAt } : null;
  }
  if (exact(raw, ["kind", "track", "route", "timeMs", "points"])) {
    const on = course(raw.track, raw.route), points = whole(raw.points, -MAX_POINTS, MAX_POINTS);
    const timeMs = on?.route === FREE ? whole(raw.timeMs, 0, 0) : whole(raw.timeMs, MIN_TIME_MS, MAX_TIME_MS);
    return raw.kind === "finish" && on && points !== null && timeMs !== null ? { kind: "finish", ...on, timeMs, points } : null;
  }
  if (exact(raw, ["kind", "track", "species"]))
    return raw.kind === "discover" && oneOf(TRACKS, raw.track) && oneOf(SPECIES, raw.species) ? { kind: "discover", track: raw.track, species: raw.species } : null;
  if (exact(raw, ["kind", "rod"]))
    return raw.kind === "upgrade" && (raw.rod === 1 || raw.rod === 2) ? { kind: "upgrade", rod: raw.rod } : null;
  return null;
}

/** Null for anything but a whole, valid request. `now` is Unix milliseconds. */
export function parseRequest(raw: unknown, now: number): ArcadeRequest | null {
  if (exact(raw, ["op"])) return raw.op === "me" ? { op: "me" } : null;
  if (exact(raw, ["op", "seat", "name", "event"])) {
    const seat = whole(raw.seat, 0, 1), event = parseEvent(raw.event, now);
    if (raw.op !== "post" || seat === null || !event || typeof raw.name !== "string" || raw.name.length > LONGEST_RAW_NAME) return null;
    return { op: "post", seat: seat ? 1 : 0, name: cleanName(raw.name) || `Player ${seat + 1}`, event };
  }
  if (exact(raw, ["op", "order"])) return raw.op === "board" && raw.order === "achievements" ? { op: "board", order: "achievements" } : null;
  if (exact(raw, ["op", "order", "track", "route"])) {
    const on = course(raw.track, raw.route);
    if (raw.op !== "board" || !on || !oneOf(["time", "points"], raw.order)) return null;
    return ordersFor(on.route).includes(raw.order) ? { op: "board", order: raw.order, ...on } : null;
  }
  return null;
}
export function parseCall(raw: unknown, now: number): { owner: string; request: ArcadeRequest } | null {
  if (!exact(raw, ["owner", "request"]) || typeof raw.owner !== "string" || !/^[0-9a-f]{64}$/.test(raw.owner)) return null;
  const request = parseRequest(raw.request, now);
  return request && { owner: raw.owner, request };
}

export const ordersFor = (route: Route): readonly RunOrder[] => route === FREE ? ["points"] : ["time", "points"];
const BOARD_VERSION = "v1";
export const boardKey = (order: RunOrder, track: Track, route: Route) => `${BOARD_VERSION}/${order}/${track}/${route}`;
/** False for the same run again, so a retry changes nothing. */
export const beats = (order: RunOrder, run: Run, old: Run) => order === "time"
  ? run.timeMs < old.timeMs || (run.timeMs === old.timeMs && run.points > old.points)
  : run.points > old.points || (run.points === old.points && run.timeMs < old.timeMs);

export interface RiderState extends Profile { finds: { track: Track; species: Species }[]; rod: 0 | 1 | 2 }

function badgesAfter({ badges, finds, rod }: RiderState, event: ArcadeEvent) {
  const seen = new Set<string>(finds.map(f => f.species));
  const found = (names: readonly string[]) => names.filter(n => seen.has(n)).length;
  const route = event.kind === "finish" ? event.route : null;
  const won: Record<Badge, boolean> = {
    "First tracks": route !== null && route !== FREE && route !== PARK,
    "Through the clouds": route === RING || route === `${RING}${FAST}`,
    "High score": event.kind === "finish" && event.points >= 2500,
    "Trail scout": new Set(finds.map(f => f.track)).size >= 3,
    "Sharp eyes": found(BIRDS) === BIRDS.length,
    "Wild neighbors": found(MAMMALS) >= 3,
    "First catch": found(FISH) > 0,
    "Tackle box": rod > 0,
    "Lake expert": found(FISH) === FISH.length,
    "Park rider": route === PARK,
  };
  return BADGES.filter(b => won[b] || badges.includes(b));
}

/** The rider after an event. Returns `before` itself when nothing changed, so the caller can skip the write. */
export function advance(before: RiderState | null, name: string, event: ArcadeEvent): RiderState {
  let next: RiderState = before ?? { name, editedAt: 0, badges: [], finds: [], rod: 0 };
  if (event.kind === "name" && event.editedAt > next.editedAt) next = { ...next, name, editedAt: event.editedAt };
  if (event.kind === "discover" && !next.finds.some(f => f.track === event.track && f.species === event.species))
    next = { ...next, finds: [...next.finds, { track: event.track, species: event.species }] };
  if (event.kind === "upgrade" && event.rod > next.rod) next = { ...next, rod: event.rod };
  const badges = badgesAfter(next, event);
  return badges.length > next.badges.length ? { ...next, badges } : next;
}
