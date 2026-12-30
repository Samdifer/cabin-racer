import { KINDS } from "./birds";
import { FISH, RODS } from "./fishing";
import { icon, mammals, type Gear } from "./gear";
import type { Online } from "./boards";
import { jobBoard, jobRiders, type JobShelf } from "./jobsheet";
import { BREEDS, HORSE_NAMES } from "./herds";
import { breedCount, buy, DRINK, equip, FAST, type Logbook, type Pack, type Sighting } from "./logbook";
import { localRoutes, routeName, currentNormalRoute } from "./laps";
import type { Portrait } from "./portraits";
import { cooking, eat, GAME, type Harvest, pantry, SNACK, SPECIES, type Species } from "./pantry";
import { HATS, OUTFITS } from "./rider";
import { el, fastRace, riderName, type Map2, type Settings } from "./ui";
import { clock } from "./util";
import { levelOf, MAPS } from "./valley";

const tabs = ["Inventory", "Wildlife", "Leaderboards", "Achievements", "Cabin jobs"];
const birdNames = KINDS.map(b => b.name);
const groups = [
  { title: "Mammals", color: "#ffbc83", names: mammals },
  { title: "Birds", color: "#ffe78e", names: birdNames },
  { title: "Fish", color: "#71eddf", names: FISH },
];
const clues = [
  ["Look for antlers by the trail.", "Watch the edge of the forest for a bear.", "Look for a herd crossing open ground.",
    "Follow the gold dots to the lost calves.", "Ride one near the cabin, or find a wild herd in open country.", "Pet the dog at an ice-fishing camp.", "Reach the bison by the Hahns Peak lookout."],
  ["Scan the sky near the lake.", "Look in the tall trees near water.", "Follow broad circles over open ground.",
    "Search the tops of the tall pines.", "Check the trees around the high ground.", "Check the trees beside houses.",
    "Search the evergreens.", "Watch for small birds tucked in the branches.", "Look for a red breast among the trees.", "Check woodland branches low on the hill."],
  ["Fish with the starting jig.", "Try the ice holes with your jig.", "Use a Lake rod or better.", "Use the Deepwater rod."],
];
const rodArt: Gear[] = ["jig", "lake", "deep"];
const number = (n: number) => n.toLocaleString("en-US");
const label = (text: string) => el("div", { class: "book-label" }, text);
export const heading = (title: string, info: string) => el("div", { class: "section-head" }, el("h3", {}, title), el("span", {}, info));
export const button = (text: string, active: boolean, click: () => void, id: string) =>
  el("button", { id, "aria-pressed": String(active), click }, text);
const progress = (value: number, max: number, name: string) => el("progress", { max, value, "aria-label": name });
export const medals = (book: Logbook) => book.achievements(birdNames, FISH, mammals);
export const own = (seat?: number) => seat === undefined ? null : el("b", { class: "own" }, "You · P" + (seat + 1));
const findsOf = (book: Logbook, name: string) => book.finds.filter(f => f.name === name);
const foundIn = (book: Logbook, names: readonly string[]) => names.filter(name => findsOf(book, name).length).length + " / " + names.length + " found";
const animalCard = (book: Logbook, name: string, tone: number, active: boolean, id: string, click: () => void) => {
  const have = findsOf(book, name).length > 0;
  return el("button", { class: "animal tone-" + tone % 4 + (have ? " logged" : ""), id, "aria-pressed": String(active), click },
    el("div", { class: "landscape" }, icon(name)), el("span", {}, name), el("small", {}, have ? "✓ Found" : "Not seen"));
};
const catches = (list: Sighting[]) => {
  const largest = Math.max(0, ...list.map(f => f.inches ?? 0));
  return [largest ? el("strong", {}, "Best catch · " + largest + " in") : null, ...list.map(f => el("p", {}, levelOf(f.track).name + (f.inches ? " · " + f.inches + " in" : "")))];
};
const wildBreeds = (p: Pack) => {
  const seen = p.breeds ?? {}, count = breedCount(p);
  return [heading("Wild breeds", count + " of " + BREEDS.length), progress(count, BREEDS.length, "Wild breeds"),
    el("ul", {}, ...BREEDS.map(b => { const f = seen[b]; return el("li", { class: f ? "done" : "" }, (f ? "✓ " : "– ") + HORSE_NAMES[b], el("small", {}, f ? levelOf(f.track).name : "Not marked")); })),
    el("p", {}, count === BREEDS.length ? "All four breeds marked." : "In Free Ride, get off near a wild herd and take out the binoculars. Center a horse and press Use to mark its breed.")];
};
export interface GuideShelf { player: number; group: number; species: number; idPrefix: string }
export function wildlife(book: Logbook, shelf: GuideShelf, body: HTMLElement, redraw: (id: string) => void) {
  const { group, species, idPrefix } = shelf, { title, names } = groups[group], list = findsOf(book, names[species]);
  const families = groups.map((g, i) => {
    const id = idPrefix + "family-" + i;
    return button(g.title, group === i, () => { if (shelf.group !== i) Object.assign(shelf, { group: i, species: 0 }); redraw(id); }, id);
  });
  const note = el("div", { class: "wild-note", id: idPrefix + "animal-note" }, label(list.length ? "Found" : "How to find it"), el("h3", {}, names[species]), el("p", {}, clues[group][species]),
    ...catches(list), names[species] === "Horse" ? el("div", { class: "breeds" }, ...wildBreeds(book.packs[shelf.player])) : null);
  const cards = names.flatMap((name, i) => {
    const id = idPrefix + "animal-" + i, card = animalCard(book, name, i, species === i, id, () => { shelf.species = i; redraw(id); });
    return species === i ? [card, note] : [card];
  });
  body.append(el("div", { class: "choices families", role: "group", "aria-label": "Wildlife" }, ...families), heading(title, foundIn(book, names)), el("div", { class: "species" }, ...cards));
}
interface Ranked { name: string; time: number; points: number; seat?: number }
export function ranking(rows: Ranked[], order: "time" | "points") {
  const value = (r: Ranked) => order === "time" ? clock(r.time) : number(r.points) + " pts";
  return [el("div", { class: "podium" }, ...rows.slice(0, 3).map((r, i) =>
    el("div", {}, el("i", {}, String(i + 1)), el("strong", {}, r.name), own(r.seat), el("b", {}, value(r))))),
  el("table", {}, el("thead", {}, el("tr", {}, ...["Rank", "Rider", "Time", "Points"].map(s => el("th", {}, s)))),
    el("tbody", {}, ...rows.map((r, i) => el("tr", { class: r.seat === undefined ? "" : "mine" }, el("td", {}, String(i + 1)), el("th", { scope: "row" }, r.name, own(r.seat)),
      el("td", { class: order === "time" ? "highlight" : "" }, r.time ? clock(r.time) : "—"), el("td", { class: order === "points" ? "highlight" : "" }, number(r.points))))))];
}
export const emptyBoard = (title: string, text: string) => el("div", { class: "empty-record" }, icon("points"), el("div", {}, el("h3", {}, title), el("p", {}, text)));
export const scoring = () => el("div",{class:"rule-grid"},
  ...[["Checkpoint or ring","+100"],["Sled or flight trick","+250 × combo"],["Snowball hit","+250"],["Takedown","+500"],["Snowball received","−100"],["Crash","−250"],["Rescue","−150"]].map(([what,n]) =>
    el("div",{},what,el("b",{class:n.startsWith("−")?"minus":""},n))));
export interface Loadout { balls: number; logs: number; tree: boolean; skis: boolean; changeSkis?: () => void; drink: number; sip?: () => void; wait?: string; rifleOut?: boolean; mountsOn?: boolean; /** Only while this rider may change it now. */ toggleRifle?: () => void; toggleMounts?: () => void; /** This rider's running boost, live. In Free Ride only. */ meal?: { seconds: number } }
const GROUNDS = "Open Map → Hunt in Whole Valley Realistic";
function hunting(hunt?: Harvest): Pick<Item, "name" | "status" | "hint" | "badge"> {
  if (!hunt) return { name: "Hunting tag", status: "No tag", hint: "Get one tag at the Steamboat Lake State Park visitor center in Free Ride. " + GROUNDS + " to plan the trip." };
  const { name, portions } = GAME[hunt.species];
  switch (hunt.step) {
    case "tag": return { name: name + " tag", status: "One tag", badge: "Tag", hint: GROUNDS + " to find the right ground. Until the harvest you can swap or return the tag at the visitor center." };
    case "down": return { name, status: "Down", badge: "Down", hint: "Walk up to it and use Field dress. Lost the place? " + GROUNDS + "." };
    case "dressed": return { name, status: "Field dressed", badge: "Dressed", hint: "Go to your own parked sled and use Load." };
    case "loaded": return { name, status: "On your sled", badge: "Loaded", hint: "Take it to the butcher in Hahns Peak Village for " + portions + " portions." };
  }
}
interface Item { kind: Gear; name: string; status: string; hint: string; quantity?: number; badge?: string; action?: string; use?: () => void; locked?: boolean }

export interface Bag { book: Logbook; set: Settings; photo: Portrait; carried: (i: number) => Loadout | null; online?: Online | null }
export interface Shelf { player: number; selection: Gear; idPrefix: string; viewOnly?: boolean }
export const cupStatus = (left: number) => "2x speed · " + left + " s left";
/** Changes when the inventory has to be drawn again. The seconds of a drink or a meal are not in it. */
export function stock({ book, carried }: Bag, player: number) {
  const load = carried(player);
  return JSON.stringify([book.packs[player], load && { ...load, changeSkis: !!load.changeSkis, sip: !!load.sip, meal: load.meal && load.meal.seconds > 0, toggleRifle: !!load.toggleRifle, toggleMounts: !!load.toggleMounts, drink: load.drink > 0 }]);
}
export function inventory({ book, set, photo, carried, online }: Bag, shelf: Shelf, body: HTMLElement, redraw: (id: string) => void, riders: HTMLElement[] = []) {
  const { player, idPrefix, viewOnly } = shelf;
  const p = book.packs[player], rider = set.riders[player], load = carried(player), owned = p.owned ?? p.rod;
  const who = riderName(rider, player), change = !viewOnly && load?.changeSkis ? () => carried(player)?.changeSkis?.() : undefined;
  const live = () => !viewOnly && player < set.players ? carried(player) : null;
  const toggle = (owned: "rifle" | "mounts", act: "toggleRifle" | "toggleMounts") =>
    live()?.[act] ? () => { if (book.packs[player][owned]) live()?.[act]?.(); } : undefined;
  const wear: Item[] = [
    { kind: "helmet", name: HATS[rider.look.hat], status: "Head", hint: "Change headwear in the rider builder on the main menu." },
    { kind: "jacket", name: OUTFITS[rider.look.outfit], status: "Body", hint: "Customize this outfit in the rider builder." },
    { kind: load?.skis ? "skis" : "boots", name: load?.skis ? "Skis" : "Snow boots", status: "Feet", hint: "Equip skis in open snow on foot.", action: load?.skis ? "Take off skis" : "Put on skis", use: change },
    { kind: rodArt[p.rod], name: RODS[p.rod].name, status: "Fishing", hint: "Cast at an ice hole. Hook at the bite, then hold and release to follow the fish." },
  ];
  const pack: Item[] = [
    { kind: "binoculars", name: "Binoculars", status: "Optics", hint: "Pack your rifle away. On foot, press Look to mark birds or wild horses, or photograph the Yeti and Bigfoot for Cabin jobs." },
    { kind: "saw", name: "Hand saw", status: "Tool", hint: "Get close to a tree on foot. Press Use six times to cut it down. Ask Santa first for a Christmas tree." },
    { kind: "flashlight", name: "Flashlight", status: p.light ? "On" : "Off", badge: p.light ? "On" : undefined, hint: "Light the way on foot. Turn to aim the beam.", action: p.light ? "Turn off" : "Turn on", use: viewOnly ? undefined : () => { p.light = !p.light; book.save(); } },
  ];
  if (p.rifle) pack.push({ kind:"rifle", name:"Rifle", status:load?.rifleOut ? "In hand" : "Packed", badge:load?.rifleOut ? "Out" : undefined, hint:"Take it out in Free Ride. It comes up on foot in open snow. Pack it away to use binoculars.", action:load?.rifleOut ? "Pack away" : "Take out", use:toggle("rifle","toggleRifle") });
  if (p.mounts) pack.push({ kind:"mounts", name:"Vehicle weapons", status:load?.mountsOn ? "On" : "Off", badge:load?.mountsOn ? "On" : undefined, hint:"Fire practice shots from your own sled on the snow or in flight. Other riders and wildlife are safe.", action:load?.mountsOn ? "Turn off" : "Turn on", use:toggle("mounts","toggleMounts") });
  if (!load?.skis) pack.push({ kind:"skis", name:"Skis", status:"Snow gear", hint:"Use Throw on foot in open snow to change into skis.", action:"Put on skis", use:change });
  const left = Math.ceil(load?.drink ?? 0);
  if (p.cocoa || left) pack.push({ kind:"cocoa", name:"Hot chocolate", status:left ? cupStatus(left) : "One cup", quantity:p.cocoa ? 1 : undefined, action:"Drink", use:p.cocoa && !left && !viewOnly && load?.sip ? () => carried(player)?.sip?.() : undefined, locked:p.cocoa,
    hint:left ? (p.cocoa ? "One drink at a time. Save this cup until the time runs out." : "The time runs while you ride or walk, and stops in menus.")
      : load?.wait ?? "Drink it for "+DRINK+" seconds of 2x speed on your own snowmobile. The time also runs while you walk. For Free Ride only." });
  if (load) {
    pack.push({ kind:"snowball", name:"Snowballs", status:"On this ride", quantity:load.balls, hint:"Throw from your sled. Ride through fresh snow to pack more." });
    if (load.logs) pack.push({ kind:"logs", name:"Logs", status:"On this ride", quantity:load.logs, hint:"Timber you cut on this outing." });
    if (load.tree) pack.push({ kind:"tree", name:"Christmas tree", status:"On this ride", hint:"Bring the tree home to Bob and Dody." });
  }
  const { hunt, meat, snacks, xp } = pantry({ ...p }), { level, next } = cooking(xp), full = !!load?.meal && load.meal.seconds > 0;
  const meal = (s: Species | "snack", seconds: number): Pick<Item, "hint" | "action" | "use" | "locked"> => ({
    action: "Eat", locked: true,
    hint: full ? "One meal at a time. Wait until the running boost ends." : "Eat it in Free Ride to run faster on foot for " + seconds + " seconds.",
    use: !full && live()?.meal && (s === "snack" ? snacks : meat[s].cooked) ? () => {
      const now = live()?.meal, pack = book.packs[player];
      if (!now || !eat(pack, s, now)) return;
      book.save();
      if (s !== "snack" && !pantry(pack).meat[s].cooked) shelf.selection = "cooking";
    } : undefined,
  });
  const food: Item[] = [
    { kind: "hunt", ...hunting(hunt) },
    { kind: "cooking", name: "Cooking", status: "Level " + level, badge: "Lv " + level, hint: number(xp) + " XP. " + (next === null ? "This is the top level." : "Level " + (level + 1) + " starts at " + number(next) + " XP.") + " Cook raw meat on a range, such as the one at Bob's. Higher levels burn less." },
    { kind: "snack", name: "Snacks", status: full ? "Boost running" : snacks + " of " + SNACK.most, quantity: snacks, ...meal("snack", SNACK.seconds) },
    ...SPECIES.flatMap((s): Item[] => {
      const { name, dish, seconds, xp: gain } = GAME[s], { raw, cooked, burnt } = meat[s], animal = name.toLowerCase();
      return [
        ...(raw ? [{ kind: `raw-${s}` as const, name: "Raw " + animal, status: "Raw meat", quantity: raw, hint: "Cook it on a range, such as the one at Bob's, for " + dish + " and " + gain + " XP a portion." }] : []),
        ...(cooked ? [{ kind: `cooked-${s}` as const, name: dish, status: full ? "Boost running" : "Meal", quantity: cooked, ...meal(s, seconds) }] : []),
        ...(burnt ? [{ kind: `burnt-${s}` as const, name: "Burnt " + animal, status: "Burnt", quantity: burnt, hint: "Too burnt to eat. Higher cooking levels burn less." }] : []),
      ];
    }),
  ];
  const all = [...wear,...pack,...food], item = all.find(i => i.kind === shelf.selection) ?? pack[0];
  shelf.selection = item.kind;
  const picture = (key: Gear) => {
    if (key !== "helmet" && key !== "jacket") return icon(key);
    return el("span",{class:"photo crop-"+key},photo(who,rider.look));
  };
  const slot = (a: Item) => {
    const id = idPrefix + "gear-" + a.kind;
    return el("button", { class:"slot", id, "aria-pressed": String(a === item), click: () => { shelf.selection = a.kind; redraw(id); } },
      picture(a.kind), el("span", {}, a.name), a.quantity !== undefined ? el("b", {}, "×" + a.quantity) : a.badge ? el("b", {}, a.badge) : null);
  };
  const selected = el("div", {class:"item-detail"}, picture(item.kind), el("div", {}, el("div", { class: "book-label", id: idPrefix + "item-status" }, item.status), el("h3", {}, item.name), el("p", {}, item.hint)),
    item.use || item.locked ? el("button", { class:"book-action", id: idPrefix + "use-item", disabled: !item.use, click: () => { item.use?.(); redraw(idPrefix + "gear-" + shelf.selection); } }, item.action!) : null);
  body.append(el("div", {class:"book-heading"}, el("h2", {}, "Inventory"), el("div",{class:"choices"},...riders), viewOnly ? el("span",{class:"look-only"},"Look only during a duel") : null,
    el("strong", {class:"wallet"},icon("points"), number(p.balance) + " pts")),
    el("div", {class:"bag-layout"},
      el("div", {class:"outfit"}, heading("Equipped",who), el("div",{class:"paper-doll"}, photo(who,rider.look), ...wear.map(slot))),
      el("div", {class:"backpack"}, heading("Backpack", pack.length + " items"), el("div", {class:"slots"}, ...pack.map(slot)),
        heading("Hunt and food", "Cooking level " + level), el("div", {class:"slots"}, ...food.map(slot)), selected,
        viewOnly || p.rifle ? null : el("p", {id:idPrefix + "find-rifle"}, "Find the rifle upstairs inside Bob's cabin in Free Ride."),
        viewOnly || p.mounts ? null : el("p", {id:idPrefix + "find-mounts"}, "Unlock sled weapons at the garage workbench below Bob's cabin."))),
    heading("Rod shop", (owned+1) + " of " + RODS.length + " owned"));
  const rods = RODS.map((rod,i) => {
    const using = p.rod === i, have = i <= owned, canBuy = p.balance >= rod.cost;
    const act = () => {
      if (!viewOnly && (have ? equip(p,i) : buy(p,i))) {
        if (!have) online?.bought(player,i);
        book.save(); shelf.selection = rodArt[i]; redraw(idPrefix + "gear-" + shelf.selection);
      }
    };
    return el("div",{class:"rod"}, icon(rodArt[i]), el("div",{},el("strong",{},rod.name),
      el("p",{},(have?"Owned · ":"") + (i === 0 ? "Two trout species" : "Adds " + FISH[rod.reach-1]))),
      el("button",{id:idPrefix+"rod-"+i, disabled:viewOnly || using || (!have && !canBuy), click:act}, using?"Equipped":have?"Equip":(canBuy?"Buy · ":"")+number(rod.cost)+" pts"));
  });
  body.append(el("div",{class:"rod-rack"},...rods));
}

export function logButtons(book: Logbook, set: Settings, map: Pick<Map2, "chart">, photo: Portrait, carried: (i: number) => Loadout | null, online?: Online | null) {
  const open = (tab: number, prior: EventTarget | null) => {
    const ui = document.getElementById("ui")!;
    const panel = el("section", { class: "sheet logbook", role: "dialog", "aria-label": "Rider logbook", "aria-modal": "true" });
    const close = () => { panel.remove(); if (prior instanceof HTMLElement) prior.focus({ preventScroll: true }); };
    let track = set.track, fast = fastRace(set), route = "", order: "time" | "points" = "time";
    let group = 0, species = 0, watcher = 0, filter = "All";
    const shelf: Shelf = { player: 0, selection: "binoculars", idPrefix: "" }, work: JobShelf = { player: 0, idPrefix: "" };
    const redraw = (id: string, reset = false) => {
      const offset = reset ? 0 : panel.querySelector(".book-body")?.scrollTop ?? 0;
      const body = el("div", { class: "book-body" });
      const nav = tabs.map((t, i) => button(t, tab === i, () => { tab = i; redraw("tab-" + tab, true); }, "tab-" + i));
      panel.replaceChildren(el("div", { class: "book-nav" }, ...nav, el("button", { class: "back", click: close }, "Back")), body);
      [bag, guide, boards, achievements, jobs][tab](body);
      body.scrollTop = offset;
      const focus = panel.querySelector<HTMLButtonElement>("#" + id) ?? nav[tab];
      focus.focus({ preventScroll: true });
      if (body.contains(focus)) focus.scrollIntoView({ block: "nearest" });
    };
    const shared = online?.boards(redraw);
    function bag(body: HTMLElement) {
      const riders = set.riders.slice(0,set.players).map((r,i) => button("P" + (i+1) + " · " + riderName(r,i),shelf.player === i,() => {shelf.player = i; redraw("bag-" + i);},"bag-" + i));
      inventory({ book, set, photo, carried, online }, shelf, body, redraw, riders);
    }
    function guide(body: HTMLElement) {
      const section = groups[group], current = section.names[species];
      const list = findsOf(book, current), here = list.find(f => f.track === set.track);
      const total = groups.reduce((sum,g) => sum + g.names.length,0);
      const logged = new Set(book.finds.map(f => f.name)).size;
      const choices = groups.map((g,i) => button(g.title,group === i,() => { group = i; species = 0; redraw("family-" + i,true); },"family-" + i));
      const card = (n: string, i: number) => animalCard(book, n, i, species === i, "animal-" + i, () => { species=i; redraw("animal-" + i); });
      const mapPins = book.finds.filter(f => f.track === set.track).map(f => {
        const g = groups.find(g => g.names.includes(f.name));
        return { x:f.x,z:f.z,color:f.name===current?"#ff4058":g?.color ?? "#fff",r:f.name === current?10:4 };
      }).sort((a,b) => a.r-b.r);
      const seen = book.packs[watcher].breeds ?? {}, horses = current === "Horse";
      if (horses) for (const b of BREEDS) { const f = seen[b]; if (f?.track === set.track) mapPins.push({ x:f.x,z:f.z,color:"#ffc233",r:6 }); }
      const checklist = horses ? el("div",{class:"breeds"},
        set.players > 1 ? el("div",{class:"choices"},...set.riders.slice(0,set.players).map((r,i) => button("P"+(i+1)+" · "+riderName(r,i),watcher === i,() => { watcher=i; redraw("breeds-"+i); },"breeds-"+i))) : null,
        ...wildBreeds(book.packs[watcher])) : null;
      body.append(el("div",{class:"book-heading"},el("h2",{},"Wildlife"),el("div",{class:"choices"},...choices),
        el("b",{},logged+" / "+total+" discovered")),
        el("div",{class:"guide-layout"},
          el("section",{},heading(section.title,foundIn(book,section.names)),el("div",{class:"species"},...section.names.map(card))),
          el("aside",{class:"sighting"},label(here ? "Red pin · "+levelOf(set.track).name : list.length ? "Seen on another map" : "How to find it"),
            el("h3",{},current),el("p",{},clues[group][species]),checklist,
            map.chart(mapPins), ...catches(list), el("small",{},"Map pins show your finds on "+levelOf(set.track).name+"."+(horses ? " Yellow pins are breeds." : "")))));
    }
    function boards(body: HTMLElement) {
      if (shared) return shared(body);
      const matches = book.runs.filter(r => r.track === track), routes = localRoutes(book.runs, track, fast, set.laps);
      if (!routes.includes(route)) route = routes[0] ?? "";
      const timed = matches.some(r => r.route === route && r.time > 0);
      if (!timed) order = "points";
      const rows = book.top(track,route,order);
      const filterMap = MAPS.map(l => button(l.name,l.id === track,() => { track=l.id; fast=fastRace(set, track); route=currentNormalRoute(track,route)+(fast?FAST:""); order="time"; redraw("record-"+l.id); },"record-"+l.id));
      const filterRoute = routes.map((r,i) => button(routeName(track,r).replace(FAST,""),route === r,() => {route=r; order="time"; redraw("route-"+i);},"route-"+i));
      const kind = (name: string, v: boolean) => button(name,fast === v,() => {fast=v; route=route.replace(FAST,"")+(v?FAST:""); order="time"; redraw(v?"class-fast":"class-normal");},v?"class-fast":"class-normal");
      const orderBy = (key: typeof order) => button(key==="time"?"Fastest times":"Most points", key === order, () => {order=key;redraw(key);},key);
      body.append(el("div",{class:"book-heading"},el("h2",{},"Leaderboards"),el("div",{class:"choices"}, timed ? orderBy("time"):null,orderBy("points"))),
        el("div",{class:"choices boards"},...filterMap),el("div",{class:"choices",role:"group","aria-label":"Race class"},kind("Normal",false),kind("500 mph",true)),routes.length?el("div",{class:"choices"},...filterRoute):el("div"),
        heading(levelOf(track).name,routeName(track,route)||(fast?"500 mph races":"Local records")));
      body.append(...(rows.length ? ranking(rows,order) : [emptyBoard("Set the first record","Finish a race or return to the menu with points from a free ride. Your best ten times and scores stay on this device.")]),
        heading("Scoring","Per rider"),scoring());
    }
    function achievements(body: HTMLElement) {
      const all = medals(book), done = all.filter(a => a.earned).length;
      const art = ["Aspen","Gold ring","Horse","Lodge",birdNames[0],"Moose",FISH[0],"cooler","rack","skis"];
      const choices = ["All","Earned","In progress"].map((t,i) => button(t,t===filter,()=>{filter=t;redraw("filter-"+i,true);},"filter-"+i));
      body.append(el("div",{class:"book-heading"},el("h2",{},"Achievements"),el("div",{class:"choices"},...choices)),
        el("div",{class:"earned-total"},el("strong",{},done+" of "+all.length+" earned"),progress(done,all.length,"Overall"),el("span",{},"Shared by both riders")));
      const list = el("div",{class:"milestones"});
      all.forEach((a,i) => {
        if (filter!=="All" && (filter==="Earned")!==a.earned) return;
        const counter = a.earned?"Earned":number(a.value)+" / "+number(a.target);
        list.append(el("article",{class:"achievement tone-"+i%4+(a.earned?" earned":"")},
          el("div",{class:"badge landscape"},icon(art[i])), el("div",{},label(counter),el("h3",{},a.title),
            el("p",{},a.goal),progress(a.value,a.target,a.title))));
      });
      body.append(list.childElementCount?list:el("p",{},done?"Every achievement earned.":"Finish a race, discover wildlife or land a fish to earn your first badge."));
    }
    function jobs(body: HTMLElement) { jobBoard(book, work, body, redraw, jobRiders(set, work, redraw)); }
    ui.append(panel); redraw("tab-"+tab);
  };
  return el("div",{class:"row journal"},...tabs.map((t,i) => el("button",{ id:"book-"+i,click:e=>open(i, e.currentTarget) },t,i === 1 ? el("small", {}, "Birds · Fish · Mammals") : null)));
}
