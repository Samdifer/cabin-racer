import { KINDS } from "./birds";
import { FISH } from "./fishing";

export const equipmentNames = ["binoculars","saw","flashlight","skis","jig","lake","deep","snowball","logs","tree","points","boots","cocoa"] as const;
const steak = (meat: string, dark: string) => `<path d="M14 40C10 22 28 9 48 11c20 1 36 10 35 25-1 13-16 13-26 18-14 7-39 5-43-14z" fill="${dark}"/><path d="M14 35C10 17 28 5 48 7c20 1 36 10 35 24-1 13-16 13-26 18-14 7-39 5-43-14z" fill="#f7dcc8"/><path d="M20 34c-3-13 11-22 28-21 16 1 30 8 29 18-1 9-14 9-23 13-13 6-31 4-34-10z" fill="${meat}"/><path d="M52 20c8 0 16 4 17 9M44 39c6 0 9-3 14-5" fill="none" stroke="#f7dcc8" stroke-width="2.500" stroke-linecap="round"/><circle cx="36" cy="26" r="7" fill="#f7dcc8"/><circle cx="36" cy="26" r="3.500" fill="${dark}"/>`;
const char = (ember: string) => `<path d="M34 14c-5-4 4-6 0-11M50 13c-5-4 4-6 0-11M66 15c-5-4 4-6 0-11" fill="none" stroke="#aab4c2" stroke-width="3" stroke-linecap="round"/><path d="M14 47c-3-16 14-26 34-25 20 1 35 8 34 20-1 11-16 11-26 15-14 6-39 4-42-10z" fill="#17181c"/><path d="M19 42c-1-11 13-18 29-17 16 1 29 6 28 15-1 8-14 8-22 11-13 5-33 3-35-9z" fill="#3a3533"/><path d="M30 32l10 14M44 29l10 16M58 30l8 11" stroke="#17181c" stroke-width="4" stroke-linecap="round"/><path d="M24 40l5 4M40 34l3 4M64 34l5 2M50 47l5-1" stroke="${ember}" stroke-width="2.500" stroke-linecap="round"/>`;
const svgIcons = {
  hunt: '<g transform="rotate(-10 48 34)"><path d="M24 14h50a6 6 0 0 1 6 6v32a6 6 0 0 1-6 6H24L8 36z" fill="#b8661c"/><path d="M24 10h50a6 6 0 0 1 6 6v32a6 6 0 0 1-6 6H24L8 32z" fill="#ff9b3d"/><circle cx="21" cy="32" r="4.500" fill="#28313d"/><path d="M21 32C12 24 6 22 3 12" fill="none" stroke="#eef4fb" stroke-width="2.500" stroke-linecap="round"/><path d="M53 45V34m0 0c-9 0-13-6-13-16m13 16c9 0 13-6 13-16M42 27l-8-3m30 3l8-3M47 32l-1-10m13 10l1-10" fill="none" stroke="#5e3517" stroke-width="3.500" stroke-linecap="round"/><path d="M48 41h10l-2 9h-6z" fill="#5e3517"/></g>',
  cooking: '<path d="M36 15c-5-4 4-6 0-11M49 13c-5-4 4-6 0-11M62 15c-5-4 4-6 0-11" fill="none" stroke="#dfeaf5" stroke-width="3" stroke-linecap="round"/><path d="M8 32h13v7H8zM75 32h13v7H75z" fill="#3d4856"/><path d="M19 28h58v27a9 9 0 0 1-9 9H28a9 9 0 0 1-9-9z" fill="#c23a30"/><path d="M19 28h11v36h-2a9 9 0 0 1-9-9z" fill="#e2564a"/><path d="M16 23h64v7H16z" fill="#8494a6"/><path d="M16 23h64v3H16z" fill="#c9d6e4"/><path d="M42 18h12v5H42z" fill="#28313d"/>',
  snack: '<path d="M10 24l6-4v36l-6-4 4-4-4-4 4-4-4-4 4-4-4-4z" fill="#2f8f6b"/><path d="M15 20h42l-5 6 6 6-6 6 6 6-6 6 5 6H15z" fill="#3fb488"/><path d="M15 48h38l4 8H15z" fill="#2f8f6b"/><path d="M52 24h30l5 5v18l-5 5H52l6-8-6-6 6-6z" fill="#8a5228"/><path d="M52 24h30l5 5v7H56l2-4z" fill="#b87a3e"/><circle cx="66" cy="31" r="3" fill="#ffe0a3"/><circle cx="78" cy="40" r="3" fill="#ffe0a3"/><circle cx="66" cy="45" r="2.500" fill="#e2413b"/><circle cx="77" cy="30" r="2" fill="#5e3517"/><path d="M22 42l9-13 6 8 3-4 7 9z" fill="#eef4fb"/>',
  "raw-elk": steak("#d2453f", "#8f2a2c"), "raw-bear": steak("#a5303c", "#611c2a"), "raw-antelope": steak("#e8705c", "#aa4438"),
  "cooked-elk": '<path d="M36 13c-5-4 4-6 0-11M50 12c-5-4 4-6 0-11M64 13c-5-4 4-6 0-11" fill="none" stroke="#dfeaf5" stroke-width="3" stroke-linecap="round"/><path d="M10 29h76c0 20-13 33-28 35H38C23 62 10 49 10 29z" fill="#3f78b8"/><path d="M12 40h72c-1 3-2 6-3 8H15c-1-2-2-5-3-8z" fill="#eef4fb"/><ellipse cx="48" cy="29" rx="38" ry="12" fill="#6ba3dd"/><ellipse cx="48" cy="29" rx="33" ry="9" fill="#8f4a20"/><path d="M27 26h11v7H27zM51 30h12v6H51z" fill="#5e2d14"/><path d="M42 23h9v6h-9zM66 25h8v5h-8z" fill="#ff9b3d"/><circle cx="44" cy="34" r="2.500" fill="#7ccf5f"/><circle cx="60" cy="25" r="2.500" fill="#7ccf5f"/><circle cx="23" cy="30" r="2" fill="#7ccf5f"/>',
  "cooked-bear": '<path d="M7 34h12v8H7zM77 34h12v8H77z" fill="#28313d"/><path d="M15 27h66l-5 31a7 7 0 0 1-7 6H27a7 7 0 0 1-7-6z" fill="#3d4856"/><path d="M15 27h10l5 37h-3a7 7 0 0 1-7-6z" fill="#5b6878"/><ellipse cx="48" cy="27" rx="34" ry="12" fill="#5b6878"/><ellipse cx="48" cy="27" rx="29" ry="9" fill="#b5301f"/><path d="M29 25l6-3 4 4-6 3zM56 31l6-3 4 4-6 3z" fill="#6b1a12"/><path d="M44 31l5-2 3 3-5 2zM63 23l5-1 1 4-5 1z" fill="#ffd65c"/><path d="M42 21c4-4 12-3 13 1 0 4-12 5-13-1z" fill="#fff"/><path d="M47 20l4-7 4 5z" fill="#62b84c"/>',
  "cooked-antelope": '<path d="M62 35l28-15 4 7-27 16z" fill="#28313d"/><path d="M88 21l3-2 4 7-3 2z" fill="#5b6878"/><ellipse cx="38" cy="42" rx="35" ry="20" fill="#28313d"/><ellipse cx="38" cy="38" rx="35" ry="19" fill="#4a5665"/><ellipse cx="38" cy="38" rx="29" ry="14" fill="#28313d"/><path d="M17 37c2-8 14-10 21-6 6 3 3 10-4 12-8 2-18 1-17-6z" fill="#a8622c"/><path d="M22 34l12 6M29 31l9 5" stroke="#6b3a17" stroke-width="2.500" stroke-linecap="round"/><path d="M46 30h9v6h-9z" fill="#ffd65c"/><path d="M52 39l9-1-1 6-8 1z" fill="#ffd65c"/><circle cx="45" cy="44" r="3.500" fill="#e2413b"/><path d="M36 25c4-3 7-2 9 1-4 2-7 2-9-1z" fill="#62b84c"/>',
  "burnt-elk": char("#ff7a33"), "burnt-bear": char("#e2413b"), "burnt-antelope": char("#ffb347"),
  rifle: '<g transform="rotate(-24 48 34)"><path d="M4 33l22-4h12l3 8H28L8 47z" fill="#8a5228"/><path d="M6 43l21-8h13l1 2H28L8 47z" fill="#5e3517"/><path d="M38 29h30v7H40z" fill="#a8693a"/><path d="M34 27h26v4H34z" fill="#3d4856"/><path d="M60 28h32v3H60z" fill="#5b6878"/><path d="M88 24h2v4h-2z" fill="#3d4856"/><path d="M36 19h24v5H36zM33 18h5v7h-5zM58 17h6v9h-6zM42 24h3v3h-3zM53 24h3v3h-3z" fill="#28313d"/><path d="M62 19h2v5h-2z" fill="#8fdcff"/><path d="M39 37h8v5h-7" fill="none" stroke="#3d4856" stroke-width="2"/></g>',
  mounts: '<path d="M14 50h58l12-9 3 3-13 11H14z" fill="#c9d6e4"/><path d="M26 38h34l8 12H20z" fill="#3d4856"/><path d="M30 41h28l3 5H27z" fill="#5b6878"/><path d="M22 21h28v13H22z" fill="#ff8a3c"/><path d="M22 29h28v5H22z" fill="#c65a17"/><path d="M32 34h8v5h-8z" fill="#28313d"/><path d="M50 22h30v4H50zM50 29h30v4H50z" fill="#8494a6"/><path d="M78 21h5v6h-5zM78 28h5v6h-5z" fill="#28313d"/><path d="M26 9h38v7H26z" fill="#eef4fb"/><path d="M64 9l11 3.500L64 16z" fill="#e2413b"/><path d="M18 5h8l5 4v7l-5 4h-8l4-7.500z" fill="#e2413b"/><path d="M36 16h4v5h-4z" fill="#28313d"/>',
};
const drawn = (name: string): name is keyof typeof svgIcons => Object.hasOwn(svgIcons, name);
export type Gear = typeof equipmentNames[number] | keyof typeof svgIcons | "helmet" | "jacket";
export const mammals = ["Moose","Black bear","Pronghorn","Moose calf","Horse","Biscuit","Bison"];
/** The order of the pictures in album.webp. New ones go at the end, so the others stay where they are. */
export const plates: string[] = [...mammals,...KINDS.map(k=>k.name),...FISH,...equipmentNames.filter(n=>n!=="cocoa"),"Aspen","Gold ring","Lodge","cooler","rack","cocoa"];
export const columns = 7, rows = Math.ceil(plates.length / columns);
export function icon(name: string) {
  const art = document.createElement("span");
  art.className = "photo";
  art.setAttribute("aria-hidden","true");
  if (drawn(name)) {
    art.style.background = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 68">${svgIcons[name]}</svg>`)}") center/contain no-repeat`;
    return art;
  }
  const i = plates.indexOf(name);
  if (i < 0) throw Error("Missing album picture for " + name);
  art.style.backgroundSize = columns * 100 + "% " + rows * 100 + "%";
  art.style.backgroundPosition = (i % columns) * 100 / (columns - 1) + "% " + Math.floor(i / columns) * 100 / (rows - 1) + "%";
  return art;
}
