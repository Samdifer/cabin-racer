/** How two players share one screen. */
export type Split = "rows" | "columns" | "stagger";
export const SPLITS: Record<Split, string> = { rows: "Top and bottom", columns: "Side by side", stagger: "Staggered" };
/** The two places a rider can have in each split, first one first. */
export const PLACES: Record<Split, [string, string]> = { rows: ["Top", "Bottom"], columns: ["Left", "Right"], stagger: ["Top left", "Bottom right"] };
/** Left, bottom, width and height as parts of the screen, measured from the bottom left. */
export type Pane = [number, number, number, number];
const PANES: Record<Split, [Pane, Pane]> = { rows: [[0, 0.5, 1, 0.5], [0, 0, 1, 0.5]], columns: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]], stagger: [[0, 0.5, 0.78, 0.5], [0.22, 0, 0.78, 0.5]] };
/** The picture of each player, player 1 first. `swap` gives player 1 the second place. */
export const panes = (players: number, split: Split, swap: boolean): Pane[] => (players < 2 ? [[0, 0, 1, 1]] : swap ? [PANES[split][1], PANES[split][0]] : PANES[split]);
