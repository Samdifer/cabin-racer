import { BADGES, TRACKS, type BadgeRow, type Track } from "../arcade/convex/contract";
import { coursesFor, Lost, latestOnly, needsPlayer, type Arcade, type Trouble } from "./arcade";
import { button, emptyBoard, heading, medals, own, ranking, scoring } from "./journal";
import { FAST, type Logbook } from "./logbook";
import { isClassic, lapRoute, routeName, currentNormalRoute } from "./laps";
import { mediaStatus } from "./load";
import { ROUTES } from "./real";
import { el, fastRace, riderName, type Settings } from "./ui";
import { levelOf, MAPS } from "./valley";

export interface Online {
  boards(redraw: (focus: string) => void): (body: HTMLElement) => void;
  notice(): HTMLElement;
  bought(seat: number, rod: number): void;
}

const later = ["The arcade is snowed in", "Ride on. Results are kept in this browser and go up later.", "Try again"] as const;
const SAY: Record<Trouble, readonly [title: string, text: string, action: string]> = {
  offline: ["The connection dropped", "Ride on. Results are kept in this browser and go up when it is back.", "Try again"],
  outage: later, rejected: later,
  busy: ["The arcade is busy", "Give it a moment, then try again.", "Try again"],
  expired: ["The arcade can’t recognize this browser", "Allow cookies for this site, then reload. If the cookie was cleared, you start with new riders and unsent results stay with the old ones.", "Reload"],
  changed: ["This browser has new riders", "Reload to ride with them. Unsent results stay with the old ones.", "Reload"],
};
const results = (n: number) => n === 1 ? "1 result" : `${n} results`;

export const arcadeNews = () => { for (const e of document.querySelectorAll("[data-arcade]")) e.dispatchEvent(new Event("arcade")); };

function badgeRanking(rows: BadgeRow[]) {
  const count = (r: BadgeRow) => `${r.badges.length} of ${BADGES.length}`;
  return [el("div", { class: "podium" }, ...rows.slice(0, 3).map((r, i) =>
    el("div", {}, el("i", {}, String(i + 1)), el("strong", {}, r.name), own(r.seat), el("b", {}, count(r))))),
  el("table", { class: "badges" }, el("thead", {}, el("tr", {}, ...["Rank", "Rider", "Earned"].map(s => el("th", {}, s)))),
    el("tbody", {}, ...rows.map((r, i) => el("tr", { class: r.seat === undefined ? "" : "mine" }, el("td", {}, String(i + 1)),
      el("th", { scope: "row" }, r.name, own(r.seat), el("small", {}, r.badges.join(" · "))), el("td", { class: "highlight" }, count(r))))))];
}

export function onlinePages(arcade: Arcade, set: Settings, book: Logbook): Online {
  mediaStatus.changed = arcadeNews;
  return {
    bought: (seat, rod) => arcade.upgrade(seat, rod),
    notice() {
      let shown = "";
      const draw = () => {
        const { trouble, pendingCount } = arcade, show = trouble && (needsPlayer(trouble) || pendingCount) ? SAY[trouble] : null;
        const reload = mediaStatus.reload, action = reload?.action ?? show?.[2];
        const message = reload?.text ?? (show ? `${show[0]}.` : "");
        const text = pendingCount && message ? `${message} ${results(pendingCount)} kept here.` : message;
        if (text === shown) return;
        shown = text;
        const focused = note.contains(document.activeElement);
        note.replaceChildren(...(action ? [el("span", {}, text), el("button", { id: "arcade-help", click: () => { if (reload || needsPlayer(trouble)) location.reload(); else void arcade.kick(); } }, action)] : []));
        if (focused) (note.querySelector("button") ?? note.parentElement?.querySelector("button"))?.focus();
      };
      const note = el("div", { class: "arcade-note", role: "status", "data-arcade": "", arcade: draw });
      draw();
      return note;
    },
    boards(redraw) {
      let global = true, view: "time" | "points" | "badges" = "time", track: Track = TRACKS.find(t => t === set.track) ?? "valley";
      let fast = fastRace(set, track), route = (track === "real" ? ROUTES[set.route] : lapRoute(track, set.laps)) + (fast ? FAST : "");
      const last = latestOnly();
      const pick = (text: string, on: boolean, id: string, go: () => void) => button(text, on, () => { go(); redraw(id); }, id);
      const group = (name: string, ...buttons: HTMLElement[]) => el("div", { class: "choices", role: "group", "aria-label": name }, ...buttons);
      function liveList(ask: () => Promise<HTMLElement[]>) {
        const list = el("div", { class: "records" }), note = el("p", { role: "status" });
        let act = () => {}, failed = false, updatedAt = "", before = arcade.pendingCount;
        const again = el("button", { id: "refresh", click: () => act() }, "Refresh");
        const say = (text: string) => { const n = arcade.pendingCount; note.textContent = text + (n ? ` ${results(n)} still to go up.` : ""); };
        const load = () => {
          list.setAttribute("aria-busy", "true"); say(updatedAt ? "Fetching the latest runs." : "Fetching the leaderboard.");
          void last(ask(), rows => {
            failed = false; updatedAt = new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" });
            list.replaceChildren(...rows); list.removeAttribute("aria-busy"); say(`Updated ${updatedAt}.`);
            again.textContent = "Refresh"; act = load;
          }, why => {
            const trouble = why instanceof Lost ? why.trouble : "outage", [title, text, action] = SAY[trouble];
            failed = true; list.removeAttribute("aria-busy");
            if (updatedAt) say(`${title}. This list is from ${updatedAt}.`); else { list.replaceChildren(emptyBoard(title, text)); say(""); }
            again.textContent = action;
            act = needsPlayer(trouble) ? () => location.reload() : () => { void arcade.kick(); load(); };
          });
        };
        act = load; load();
        const news = () => {
          const now = arcade.pendingCount, arrived = before > 0 && !now;
          before = now;
          if (arrived || (failed && !arcade.trouble)) load();
        };
        return [list, el("div", { class: "refresh", "data-arcade": "", arcade: news }, note, again)];
      }

      return body => {
        body.append(el("div", { class: "book-heading" }, el("h2", {}, "Leaderboards"),
          group("Whose records", pick("Global", global, "scope-global", () => { global = true; }), pick("This browser", !global, "scope-local", () => { global = false; })),
          group("Ranked by", pick("Fastest", view === "time", "time", () => { view = "time"; }), pick("Points", view === "points", "points", () => { view = "points"; }), pick("Achievements", view === "badges", "badges", () => { view = "badges"; }))),
        el("p", { class: "riding" }, "Riding here", ...set.riders.slice(0, set.players).map((r, i) => el("span", {}, el("b", {}, `P${i + 1}`), " " + riderName(r, i)))));
        if (view === "badges") {
          body.append(heading("Achievements", "All maps"));
          if (global) return body.append(...liveList(async () => {
            const { rows } = await arcade.ask({ op: "board", order: "achievements" });
            return rows.length ? badgeRanking(rows) : [emptyBoard("Earn the first badge", "Finish a race, find wildlife or land a fish.")];
          }));
          const badges = medals(book).filter(m => m.earned).map(m => m.title);
          return body.append(badges.length ? el("div", { class: "earned-total" }, el("strong", {}, `${badges.length} of ${BADGES.length} earned`), el("span", {}, "Shared by both riders")) : emptyBoard("Earn the first badge", "Finish a race, find wildlife or land a fish."),
            el("div", { class: "earned-list" }, ...badges.map(b => el("b", {}, b))));
        }
        const order = view, courses = coursesFor(track, order, fast), on = courses.find(r => r === route) ?? courses[0];
        route = on;
        const maps = group("Map", ...MAPS.flatMap(l => { const id = TRACKS.find(t => t === l.id); return id ? [pick(l.name, id === track, "record-" + id, () => { track = id; fast = fastRace(set, track); route = currentNormalRoute(track, route) + (fast ? FAST : ""); })] : []; }));
        maps.classList.add("boards");
        const kind = (name: string, v: boolean) => pick(name, fast === v, v ? "class-fast" : "class-normal", () => { fast = v; route = route.replace(FAST, "") + (v ? FAST : ""); });
        body.append(maps, group("Race class", kind("Normal", false), kind("500 mph", true)), group("Course", ...courses.map((r, i) => pick(routeName(track, r).replace(FAST, ""), r === on, "route-" + i, () => { route = r; }))), heading(levelOf(track).name, routeName(track, on)));
        const where = track, first = isClassic(track, on) ? "Nobody has a result here. This board keeps runs from before the course got longer." : order === "time" ? "Nobody has a time here yet. Finish this course to lead it." : "Nobody has points here yet. Ride it to lead.";
        if (global) body.append(...liveList(async () => {
          const { rows } = await arcade.ask({ op: "board", order, track: where, route: on });
          return rows.length ? ranking(rows.map(r => ({ ...r, time: r.timeMs / 1000 })), order) : [emptyBoard("Set the first record", first)];
        }));
        else {
          const rows = book.top(where, on, order);
          body.append(...(rows.length ? ranking(rows, order) : [emptyBoard("Set the first record", first)]));
        }
        body.append(el("details", { class: "scoring" }, el("summary", {}, "How points are scored"), scoring()));
      };
    },
  };
}
