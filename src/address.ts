import type { Role } from "./neighbors";
import type { House } from "./world";

export type Building = "home" | "inn" | "hut" | "school" | "station" | "store" | "visitor" | "butcher" | "marina" | "stable" | "lookout" | "workshop" | "tent";
export interface Address { id: string; name: string; kind: Building; seed: number; role: Role }
export interface Door extends Address {
  x: number; z: number; yaw: number;
  open?: () => boolean;
}

export function address(h: House, i: number, real: boolean): Address {
  const seed = i + 1;
  const place = (id: string, name: string, kind: Building, role: Role): Address => ({ id, name, kind, role, seed });
  if (real) {
    if (h.name === "The Clark Store") return place("clark", "The Clark Store", "store", "clerk");
    if (h.name === "Tavern at the Glen") return place("glen", "Tavern at the Glen", "inn", "visitor");
    if (h.name === "North Routt Fire Station 1") return place("station", "North Routt Fire Station", "station", "rider");
    if (Math.hypot(h.x - 2668.4, h.z + 2365.7) < 2) return place("school", "Hahns Peak Schoolhouse", "school", "visitor");
    if (Math.hypot(h.x - 2721.1, h.z + 2295.4) < 2) return place("butcher", "Wade’s Butcher Shop", "butcher", "butcher");
  }
  if (h.home) {
    const id = "house-" + i;
    switch (h.home.kind) {
      case "garage": return place(id, "Sled Garage", "workshop", "rider");
      case "barn": return place(id, "Ranch Barn", "workshop", "rider");
      case "shed": return place(id, "Tool Shed", "hut", "rider");
      case "loft": return place(id, "Mountain Loft", "home", "neighbor");
      case "cross": return place(id, "Ranch House", "home", "neighbor");
      case "cabin": return place(id, "Log Cabin", "home", "neighbor");
    }
  }
  const hut = Math.min(h.w, h.d) < 6, kind = hut ? "hut" : Math.max(h.w, h.d) > 20 ? "inn" : "home";
  const name = h.name || (kind === "inn" ? "Mountain Lodge" : hut ? "Trail Hut" : "Snowbound Cabin");
  return place("house-" + i, name, kind, hut ? "rider" : kind === "inn" ? "visitor" : "neighbor");
}
