import { FAST, type RecordRun } from "./logbook";

/** On the maps that were made longer, plain lap routes are the runs of the older, shorter course. */
export const LONG = " · long";
const LONGER = ["lake", "iceway", "canyon"], isLap = (route: string) => /^\d+ laps?$/.test(route);

export function currentNormalRoute(track: string, route: string) {
  const plain = route.replace(FAST, "").replace(LONG, "");
  return isLap(plain) && LONGER.includes(track) ? plain + LONG : plain;
}
export const lapRoute = (track: string, laps: number) => currentNormalRoute(track, laps + (laps === 1 ? " lap" : " laps"));
export const lapKey = (track: string) => track === "quay" ? "lap" : `lap-${track}${LONGER.includes(track) ? "-long" : ""}`;
export const isClassic = (track: string, route: string) => LONGER.includes(track) && isLap(route.replace(FAST, ""));
export const routeName = (track: string, route: string) => (isClassic(track, route) ? "Classic · " : "") + route.replace(LONG, "");

export function localRoutes(runs: RecordRun[], track: string, fast: boolean, laps: number) {
  const routes = [...new Set(runs.filter(r => r.track === track).map(r => r.route))].filter(r => r.endsWith(FAST) === fast);
  const classic = routes.filter(r => isClassic(track, r)), current = routes.filter(r => !isClassic(track, r));
  if (classic.length && !current.length) current.push(lapRoute(track, laps) + (fast ? FAST : ""));
  return [...current, ...classic];
}
