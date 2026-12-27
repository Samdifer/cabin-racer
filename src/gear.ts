import { KINDS } from "./birds";
import { FISH } from "./fishing";

export const equipmentNames = ["binoculars","saw","flashlight","skis","jig","lake","deep","snowball","logs","tree","points","boots","cocoa"] as const;
export type Gear = typeof equipmentNames[number] | "helmet" | "jacket";
export const mammals = ["Moose","Black bear","Pronghorn","Moose calf","Horse","Biscuit","Bison"];
/** The order of the pictures in album.webp. New ones go at the end, so the others stay where they are. */
export const plates: string[] = [...mammals,...KINDS.map(k=>k.name),...FISH,...equipmentNames.filter(n=>n!=="cocoa"),"Aspen","Gold ring","Lodge","cooler","rack","cocoa"];
export const columns = 7, rows = Math.ceil(plates.length / columns);
export function icon(name: string) {
  const i = plates.indexOf(name);
  if (i < 0) throw Error("Missing album picture for " + name);
  const art = document.createElement("span");
  art.className = "photo";
  art.style.backgroundSize = columns * 100 + "% " + rows * 100 + "%";
  art.style.backgroundPosition = (i % columns) * 100 / (columns - 1) + "% " + Math.floor(i / columns) * 100 / (rows - 1) + "%";
  art.setAttribute("aria-hidden","true");
  return art;
}
