/** How the rivals ride. A saved game keeps the `id`, so an id never changes; the menu follows the order here. */
export interface Tier {
  readonly id: number; readonly name: string;
  /** Share of a player's top speed, and how much of it they give up when far ahead of the players or find when far behind. */
  readonly skill: number; readonly ease: number; readonly chase: number;
  /** How keen they are to throw snowballs, 0 to 2; null never throws. */ readonly keen: number | null;
  readonly boosts: boolean; readonly headStart: number;
  readonly minAirPower: number;
}
const RACER = { ease: 0.055, chase: 0.055, boosts: true, headStart: 0, minAirPower: 0 };
const QUICK: Tier = { id: 1, name: "Quick", skill: 0.96, keen: 1, ...RACER };
export const TIERS: readonly Tier[] = [
  { id: 3, name: "Extra Easy", skill: 0.46, ease: 0.06, chase: 0, keen: null, boosts: false, headStart: 3.25, minAirPower: 0.5 },
  { id: 0, name: "Easy", skill: 0.88, keen: 0, ...RACER },
  QUICK,
  { id: 2, name: "Fierce", skill: 1.02, keen: 2, ...RACER },
];
export const tierOf = (id: number) => TIERS.find(t => t.id === id) ?? QUICK;
