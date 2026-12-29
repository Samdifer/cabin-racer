import type { Species } from "./pantry";

export interface Ground { name: string; unit: number; species: Species; x: number; z: number; radius: number }

// Fictional play areas within Colorado Parks and Wildlife unit outlines. See README for the map sources.
export const GROUNDS: readonly Ground[] = [
  { name: "Spruce Bench", unit: 14, species: "elk", x: 1234, z: -4248, radius: 245 },
  { name: "West Fork", unit: 214, species: "elk", x: -6002, z: -612, radius: 245 },
  { name: "Divide Glade", unit: 5, species: "elk", x: -7262, z: -5700, radius: 300 },
  { name: "North Timber", unit: 14, species: "bear", x: 5386, z: -3084, radius: 250 },
  { name: "Sand Mountain West", unit: 441, species: "bear", x: -7106, z: 3312, radius: 330 },
  { name: "Willow Creek", unit: 214, species: "bear", x: -3086, z: -2568, radius: 280 },
  { name: "South Meadow", unit: 214, species: "antelope", x: -1106, z: 924, radius: 265 },
  { name: "Open Range", unit: 214, species: "antelope", x: -854, z: 6564, radius: 300 },
];

export const insideGround = (g: Ground, at: { x: number; z: number }) => (at.x - g.x) ** 2 + (at.z - g.z) ** 2 <= g.radius ** 2;
export const groundAt = (at: { x: number; z: number }) => GROUNDS.find(g => insideGround(g, at));
