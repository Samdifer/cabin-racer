import data from "./trails.json";
import type { Place } from "./levels";

export type TrailKind = "winter" | "restricted" | "forest" | "path";
export interface Trail { name: string; ref?: string; kind: TrailKind; line: Place[] }
export const trails = data as Trail[];

export const TRAIL_KINDS: Record<TrailKind, { label: string; short: string; color: string; width: number; dash: number[]; edge?: string }> = {
  winter: { label: "Winter route", short: "Winter", color: "#2d6bffaa", width: 8, dash: [] },
  restricted: { label: "Restricted, reference only", short: "Restricted", color: "#566070aa", width: 1.4, dash: [1.5, 3.5] },
  forest: { label: "Forest road", short: "Forest road", color: "#7b4214", width: 2.4, dash: [], edge: "#fff3d6" },
  path: { label: "Trail or path", short: "Path", color: "#b3063f", width: 2.3, dash: [5, 3], edge: "#ffffff" },
};
export const KINDS = Object.keys(TRAIL_KINDS) as TrailKind[];

export const MAP_LABEL_UNITS = 850, SIGN_BASE = -6;
export const trailLabels: [text: string, at: Place, base?: number][] = [
  ["FR 480", [-6522, -1461]], ["480.1A", [-5830, -1910], 14], ["480.1B", [-7470, -2140]],
  ["1175", [-5830, -2980]], ["FR 42", [-7261, -204]], ["FR 481", [-3898, 152]],
  ["Prospector Trail", [-5181, 5987]], ["Hahns Peak Lake", [-1292, 5829]], ["FR 410", [2145, 5914]], ["FR 409", [5240, 3744]], ["FR 417", [5111, 5625]],
];

export function signed(ref: string) {
  const n = ref.replace(/\.1$/, "");
  return /^\d/.test(n) ? `${parseFloat(n) >= 1000 ? "Trail" : "FR"} ${n}` : n;
}
export function describe({ name, ref, kind }: Trail, winter = false) {
  const type = kind === "restricted" ? "Restricted" : winter || kind === "winter" ? "Winter route" : name && ref ? "" : TRAIL_KINDS[kind].short;
  const sign = ref && signed(ref);
  return [name, name.endsWith("Trail") ? sign?.replace(/^Trail /, "") : sign, type].filter(Boolean).join(" · ");
}

function off(line: Place[], east: number, north: number) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, long = dx * dx + dy * dy;
    const t = long ? Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / long)) : 0;
    const x = ax + dx * t - east, y = ay + dy * t - north;
    best = Math.min(best, x * x + y * y);
  }
  return Math.sqrt(best);
}
export interface Hit { trail: Trail; winter: boolean }
export function trailAt(east: number, north: number, reach: number, among = trails): Hit | null {
  const near = among.map(trail => ({ trail, far: off(trail.line, east, north) })).filter(t => t.far <= reach).sort((a, b) => a.far - b.far);
  if (!near.length) return null;
  const { trail: first, far } = near[0];
  const shared = near.filter(t => t.far <= far + 15 && first.name && t.trail.name === first.name).map(t => t.trail);
  const trail = first.kind === "winter" ? shared.find(t => t.kind === "forest" || t.kind === "path") ?? first : first;
  return { trail, winter: trail.kind !== "winter" && trail.kind !== "restricted" && shared.some(t => t.kind === "winter") };
}
export function signAt(east: number, north: number, unit: number): Hit | null {
  const sign = trailLabels.find(([text, [e, n], base = SIGN_BASE]) =>
    Math.abs(east - e) <= (text.length * 2.5 + 1.5) * unit && Math.abs(north - n + (base - 3.5) * unit) <= 5 * unit);
  if (!sign) return null;
  const [text, [e, n]] = sign;
  return trailAt(e, n, Infinity, trails.filter(t => t.name.startsWith(text) || (t.ref && signed(t.ref).endsWith(text))));
}
