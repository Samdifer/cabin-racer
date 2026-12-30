import { Previews } from "./previews";
import { atButcher, fieldAction, fieldNote, nextStop, type TrailGoal, travel } from "./expedition";
import { cargo, GameAnimals } from "./gameAnimals";
import { GAME, type Species } from "./pantry";
import { Town } from "./town";
import { huntMap, type Hunting } from "./huntMap";
import { type Service, visitPanel } from "./visitPanel";
import { breedCount, drinkCocoa, FAST, Logbook, type RecordRun, type Sighting } from "./logbook";
import { lapKey, lapRoute } from "./laps";
import { credit, type Fact, pictured, skiStreak, wantsPhoto } from "./jobs";
import { jobSheet } from "./jobsheet";
import { type Loadout, logButtons } from "./journal";
import { destinations, mapKeys, mapPaper, type Page as MapPage, type RiderPanel, riderPanel, trailKeys } from "./panel";
import { keepPhoto, shootLegend, snapshot } from "./photos";
import { connect } from "./arcade";
import { arcadeNews, onlinePages } from "./boards";
import { armSled, armWalker, Tracers } from "./arms";
import { RideArms } from "./rideArms";
import { beside, type Fighter, HP, KILLS, Match, obstacles, openers, type Pair, point, Practice, type Shot, type ShotEvent, type Zone } from "./pvp";
import { connectTouchpad } from "./touchpad";
import { FISH } from "./fishing";
import type { Line as FishingLine } from "./icefishers";
import * as THREE from "three";
import { Birds, callOf, KINDS, type Bird, turnRate } from "./birds";
import { buffalo, PEAK } from "./buffalo";
import { portraits } from "./portraits";
import { eric as ericsHut, SantasTrees } from "./folk";
import { type Breed, BREEDS, Herds, HORSE_NAMES } from "./herds"; import { claim, optics, type Target } from "./optics";
import { Horses } from "./horse";
import { angler, type Line, pick, verdict, VOICES } from "./lines";
import { GROVES, outing } from "./outing";
import { around, clearTrees, foeMark, mark } from "./spots";
import { CORNER, type Goal, TreeHunt, type Who } from "./tree";
import { anyGold } from "./helmet";
import { Audio3, type Cue, type EngineState, type Rank } from "./audio";
import { Build } from "./build";
import { Cabin } from "./cabin";
import { campSolids, oneInFive, placeCamps } from "./camps";
import { dress } from "./dress";
import { coach, CROSSINGS, locate } from "./canyon";
import { isStunt } from "./stunts";
import { Calves, Crowd } from "./extras";
import { type Flight, type FlightCue, Triple } from "./flight";
import { Fx } from "./fx";
import { Gates } from "./gates";
import { dismount, underCover } from "./garage";
import { Gaze } from "./gaze";
import { Groomer } from "./groomer";
import { Controls, type Hands, type Scheme, xbox } from "./input";
import { Kit } from "./kit";
import { Mishaps } from "./mishaps";
import { levelOf } from "./valley";
import { type Destination, freeStart, MILL_GAS, realistic, type RealStart, type Route, ROUTES, STARTS, STOPS } from "./real";
import { lamps, plastic } from "./light";
import { loaded, loading, preloadHosted, unpack } from "./load";
import { person } from "./figure";
import { type GasNews, LOW, Outpost, signposts, Tank } from "./outpost";
import { park } from "./park";
import { layRings, middle } from "./course";
import { Rings } from "./rings";
import { BOARD, CHAIRS, Porch, PORCH_Z } from "./porch";
import { trail, village } from "./props";
import { accept, setup, type Setup } from "./setup";
import { arrival, beatenBy, courseOf, cupOf, cupPage, cupResults, isOn, type Leg, legOf, newRun, nextUp, Prix, PRIX_RULES, type Run, suggest } from "./prix";
import { Chase, frame, mount, Rig, shape, shine, Sky, unload } from "./rig";
import { glow, sparkle } from "./steed";
import { asHorse, cleanName, type Look, named, type Rider, RIVALS, type SledId } from "./rider";
import { tierOf } from "./difficulty";
import { BOUND, type Bound, boundFor, detached, QUICK, quickTip, type RacePreset } from "./quick";
import { keyNames, Lesson, STEPS } from "./school";
import { counterPanel } from "./counter";
import { shopSheet } from "./shop";
import { best, called } from "./goals";
import { AWAY, DT, idle, makeSled, MPH, Sim, type SimEvent, type Sled, speedOf, strain } from "./sim";
import { Slide } from "./slide";
import { panes } from "./split";
import { Stage } from "./stage";
import { PICKED, Powerups } from "./powerups";
import { Tuner } from "./tune";
import { dropFor, HEAVE, HEAVE_ROPED, Tom } from "./tom";
import { type Offer, Touch } from "./touch";
import { gateHalf, STEP } from "./track";
import { ACTION_GAP, awardTable, board, builder, duelSheet, el, fastRace, type Garage, Hud, load, Map2, menu, type Mode, nowPlaying, nth, type Page, pauseSheet, type Pinned, radioMoved, results, rich, riderName, riderRenamed, save, type Settings, startsAt, type Tab, tomCard } from "./ui";
import { bearing, clamp, clock as lapTime, damp, smooth, wrapAngle } from "./util";
import { Fleet, type Vehicle } from "./vehicles";
import { Walker } from "./walk";
import { Chairlifts } from "./chairlift";
import { ParkRun, dropIn } from "./downhill";
import { blast, birdsMuted, gale, Outline, soak, spray } from "./weather";
import { type Mover, Wildlife } from "./wildlife";
import { Legends, LEGENDS, WHO, type Who as Legend } from "./legends";
import { Lanterns } from "./lanterns";
import { BASE, type Phase, Rangers } from "./rangers";
import { Craters } from "./crater";
import { type Job, jobPanel, Shifts } from "./shifts";
import { buildWorld, edge, height, ICE, kindAt, PLATE } from "./world";

declare const HOSTED: boolean;
interface Player extends Pinned {
  arms?: RideArms;
  trip?: TrailGoal;
  load?: THREE.Object3D;
  warmUntil?: number;
  service?: { kind: Service["kind"]; fridge?: string };
  /** When the goal of Quick Play was won or missed, in race seconds. */ judged?: number;
  borrowed?: { v: Vehicle; sled: Sled; rig: Rig };
  chair?: ReturnType<Chairlifts["board"]> & {lift:number};
  descent?: ParkRun;
  destination?: Destination;
  byPump?: boolean;
  skiStreak?: number; shot?: { bird: string } | { legend: Legend };
  walking: { x: number; z: number }; hitUntil: number; missile?: THREE.Object3D;
  thrown?: number; banked: number; goalBest: number; goalBanked: boolean; recordedRun: RecordRun | null; runBeforePageHide?: RecordRun; combo: number; trickAt: number; logs: number; saw: { tree: number; pulls: number }; line: { line: FishingLine; centered: boolean; x: number; z: number } | null; /** Three quick presses, the camera up there, until when the prompt explains flying, and whether they flew in the last frame. */ triple: Triple; sky: Sky; air: number; aloft: boolean; swift: boolean; /** Has been told that the air no longer carries them. */ stalled: boolean; nextStep: number; /** The throw button was down in the last frame. */ held: boolean; /** Has been told that this is the edge of the map. */ over: boolean; /** Until when the prompt explains how to ski. */ learn: number; /** In the air on skis. */ up: boolean; jumping: boolean; charged: boolean; braking: boolean; sled: Sled; rig: Rig; chase: Chase; gaze: Gaze; walker: Walker; hud: Hud; flash: number; lesson: Lesson | null; /** Seconds spent going the wrong way. */ astray: number; /** Tom Collins makes no more remarks before this moment. */ hush: number; /** The porch or fishing camp this rider is passing, and their place in the race a moment ago. */ by: Stand | null; was: number; /** How far the camera has swung out to watch a rescue, 0 to 1. */ swing: number; /** Has called Tom, but is still in the air. */ sos: boolean; /** Snow on this rider's screen, 0 to 1. */ visor: number; /** The binoculars were taken out with a button, that button was down in the last frame, how far they are up (0 to 1), where they point and the bird or wild horse in the middle. */ spy: boolean; looked: boolean; zoom: number; aim: { yaw: number; pitch: number }; seen: Target | null; /** The bird Eric spoke of, and until when the star shows it. */ hint: Bird | null; hintEnd: number; tank: Tank; /** Loretta has said hello, and does not again until you have been away. */ guest: boolean; /** Until when the camera stays on the tree. */ admire: number; shaken: number; served?: boolean }
/** People beside the trail who have something to say when a sled comes by. */
interface Stand { x: number; z: number; r: number; who: string[]; rolledAt?: number }
const any = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const canvas = document.getElementById("view") as HTMLCanvasElement, ui = document.getElementById("ui") as HTMLElement;

const prix = new Prix(), saved = load(i => prix.open(i)); let set = saved.settings, preset: RacePreset | null = null, bound: Bound | Leg | null = null;
set.track = levelOf(location.hash.slice(1) || set.track).id;
const controls = new Controls(), logbook = Logbook.load(), postcards = new Previews(set.track);
const arcade = HOSTED ? connect({
  name: i => riderName(set.riders[i], i), changed: arcadeNews,
  renamed: (i, name) => { set.riders[i].name = saved.settings.riders[i].name = name; save(saved); riderRenamed(); },
}) : null;
const online = HOSTED && arcade ? onlinePages(arcade, set, logbook) : null;
const discover = (i: number, find: Sighting) => { arcade?.discover(i, find.track, find.name); logbook.discover(find); };
let graphics: THREE.WebGLRenderer | undefined;
const getRenderer = () => graphics ??= new THREE.WebGLRenderer({ canvas, powerPreference:"high-performance", antialias:false });
const photo = portraits(getRenderer);
let mode: Mode | "menu" | "build" = "menu", players: Player[] = [], rivals: Rig[] = [], paused = false, acc = 0, clock = 0, last = performance.now(), slow = 1, slowFor = 0, over = 0, counted = 4, smoke = 0, steam = 0, intro = 0, sheet: HTMLElement | null = null, offer: Offer | null = null, /** Seconds of weather since the start, and whether Tom has spoken of it. */ blow = 0, luck = 0, stormy = false, /** Everybody's controls in the last frame. */ using: Scheme[] = [];
const kinds = () => controls.plan(players.length || set.players);
const audio = new Audio3(song => { station(song); if (!song || (players.length && !paused)) announce(); });
audio.tune(set.radio);
controls.want = set.controls;
let atlas: HTMLElement | null = null;
const riderPanels: (RiderPanel | null)[] = [null, null];
let town: Town | undefined, animals: GameAnimals | undefined;
let duo: Setup | null = null;
window.addEventListener("keydown", wake, { once: true, capture: true });
ui.addEventListener("focusin", e => {
  if ((mode === "menu" || mode === "build") && e.target instanceof HTMLElement && e.target.matches(":focus-visible")) audio.cue("focus", .38);
});
/** A controller on the name box: put up the keyboard. */
ui.addEventListener("padtype", e => { if (e.target instanceof HTMLInputElement && !document.getElementById("board")) { const b = board(e.target, () => audio.cue("click")); ui.append(b); audio.cue("click"); b.querySelector<HTMLElement>("button")?.focus(); } });
ui.addEventListener("click", e => {
  if (e.target instanceof HTMLElement && e.target.closest("summary")) audio.cue("click", .65);
});
window.addEventListener("pointerup", wake, { once: true });
controls.onMap = openMap;
if (!HOSTED) connectTouchpad({ controls, split: live, open: openMap, hint: () => players.forEach((_, i) => say(i, "Hold L3 and click your touchpad once to link it")) });
controls.onPause = pause; document.addEventListener("visibilitychange", () => { if (document.hidden && !paused && players.length) pause(); audio.suspend(document.hidden); });
type Intent = Mode | "quick" | "prix" | "rider0" | "rider1";
const url = new URL(location.href);
const scene = !HOSTED && url.searchParams.get("scene") === "1";
const request = performance.getEntriesByType("navigation").some(e => (e as PerformanceNavigationTiming).type === "reload") ? null : url.searchParams.get("enter");
let run: Run | null = null, nextLeg: Leg | null = arrival(url.searchParams, (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ?? "", Date.now()), visiting: { seat: number; initial?: SledId } | null = null;
const terms = (): Settings => run ? { ...set, ...PRIX_RULES } : set;
const startScreen = document.getElementById("load")!;
const tuner = new Tuner();
let trackTimer = 0;
function rules(p: RacePreset | null) { preset = p; set = p ? detached(saved.settings, p) : saved.settings; }
function rememberTrack() {
  clearTimeout(trackTimer);
  if (location.hash !== "#" + set.track) history.replaceState(null, "", "#" + set.track);
  save(saved);
}
function selectTrack(id: string) {
  const chosen = id==="real" ? realistic(set.route) : levelOf(id);
  set.track = chosen.id;
  postcards.select(chosen);
  clearTimeout(trackTimer);
  trackTimer = window.setTimeout(rememberTrack, 220);
}
window.addEventListener("hashchange", () => {
  const id = levelOf(location.hash.slice(1)).id;
  const home = ui.querySelector<HTMLElement>(".home");
  if (!home) { if (id !== saved.settings.track) location.reload(); return; }
  if (atlas) chart();
  if (home.dataset.page !== "play" && home.dataset.page !== "course") home.querySelector<HTMLElement>("#lobby-play")?.click();
  selectTrack(id);
  home.dispatchEvent(new Event("refresh"));
});
function showMenu(enter: (intent: Intent) => void, page?: Page) {
  const click = () => { wake(); audio.cue("click"); };
  selectTrack(set.track);
  const choose = (intent: Intent) => {
    click();
    const at = startsAt(intent, set.track); if (intent !== "pvp" && at !== set.track) selectTrack(at);
    rememberTrack();
    enter(intent);
  };
  audio.music("menu", .5); audio.ambience("flakes",false);
  ui.append(postcards.backdrop, menu(set,{
    journals, chart, map:postcards.whole,
    radio: id => { click(); station(id); }, volume: () => { wake(); save(saved); },
    track: selectTrack,
    play: choose, rider: i => choose(i === 0 ? "rider0" : "rider1"),
    click: () => { wake(); audio.cue("brick", .5); }, kinds, device: () => controls.device(), changed: () => save(saved),
    prix: {
      label: () => nextLeg ? `${cupOf(nextLeg).name} · ${courseOf(nextLeg).name}` : nextUp(prix, set.players), leave: () => selectTrack(set.track),
      open: () => { prix.sync(); nextLeg ??= suggest(prix.medals(set.players)).leg; postcards.select(courseOf(nextLeg)); },
      page: draw => {
        const at = nextLeg ??= suggest(prix.medals(set.players)).leg;
        return cupPage(prix, {
          leg: at, names: set.riders.slice(0, set.players).map(riderName), sleds: set.riders.map((r, i) => prix.ride(i, r.sled)), level: set.level, fast: track => fastRace({ ...set, ...PRIX_RULES }, track),
          pick: to => { click(); nextLeg = to; postcards.select(courseOf(to)); draw(); }, tier: id => { click(); set.level = id; save(saved); draw(); },
          start: () => choose("prix"), garage: (seat, initial) => { visiting = { seat, initial }; choose(seat ? "rider1" : "rider0"); },
        });
      },
    },
  }, page));
}
async function firstPlay(): Promise<Intent | null> {
  const allowed: Intent[] = ["quick","pvp","race","ride","school","rings","cabin","ski","rider0","rider1"];
  const intent = nextLeg ? "prix" : allowed.find(k=>k===request);
  if (intent) {
    if (intent === "school") {
      const then = url.searchParams.get("then");
      bound = then === "prix" ? legOf(url.searchParams.get("leg")) : boundFor(then);
    }
    else if (intent !== "pvp" && intent !== "prix") set.track = startsAt(intent, set.track);
    set.route = (Object.keys(ROUTES) as Route[]).find(r => r === url.searchParams.get("route")) ?? set.route;
    if (intent === "ride" && set.track === "real" && url.searchParams.has("start"))
      set.realStart = STARTS.find(k => k === url.searchParams.get("start")) ?? "cabin";
    for (const k of ["enter","from","route","start","then","leg"]) url.searchParams.delete(k);
    if (location.protocol !== "file:") history.replaceState(null,"",url);
    wake();
    return intent;
  }
  if (scene) return null;
  await postcards.ready;
  startScreen.remove();
  return new Promise(resolve => {
    let frame = 0, before = performance.now();
    const poll = (t: number) => {
      frame=requestAnimationFrame(poll);
      tuner.observe(t-before);
      controls.pollStart(); controls.menus(Math.min(.1,(t-before)/1000)); before=t;
    };
    showMenu(intent => {
      cancelAnimationFrame(frame);
      controls.clear(); ui.replaceChildren();
      document.body.append(startScreen);
      resolve(intent);
    });
    frame=requestAnimationFrame(poll);
  });
}
const ground = (intent: Intent | null) => intent === "pvp" ? "quay" : intent === "school" ? startsAt(intent, set.track) : set.track;
const first = await firstPlay(); if (first === "quick") rules(QUICK);
const at = ground(first), level = first === "prix" && nextLeg ? courseOf(nextLeg) : at==="real" ? realistic(set.route) : levelOf(at);
await preloadHosted([level.survey, "kit"]); await loading(0.55, "Raising the hills"); const world = buildWorld(await unpack(level.survey), level), places = outing(world);
for (const p of Object.values(places)) clearTrees(world, p);
if (level.route) for (const grove of GROVES.slice(1)) clearTrees(world, grove);
const signs = level.outpost ? signposts(world.track) : []; for (const p of signs) for (const d of [0, 9]) clearTrees(world, { x: p.x - p.tx * d, z: p.z - p.tz * d, r: 6.5 }); await loading(0.66, "Sorting the bricks"); const kit = new Kit(await unpack("kit"));
const lifts = level.route ? new Chairlifts(world) : null;
await loading(0.72, "Letting it snow"); const stage = new Stage(getRenderer(), world); await loading(0.86, "Building Bob's cabin"); const cabin = new Cabin(kit, world.cabinY); await loading(0.92, "Waking the moose");
const sim = new Sim(world), fx = new Fx(world), map = new Map2(world), loop = trail(world), gates = new Gates(world), touch = new Touch(), crowd = new Crowd(world), porch = new Porch(); cabin.group.add(porch.group);
const camps = placeCamps(world), scenery = dress(world), calves = new Calves(world, camps[1] ?? camps[0]);
const wild = new Wildlife(world, (s, x, z, color) => { fx.bricks(x, height(world, x, z) + 1, z, s.vx * 0.6, 8, s.vz * 0.6, 16, [color, 0x27313f, 0xf7bd42, 0x2a55c8], 9); sim.events.push({ name: "smash", sled: s, x, y: s.y, z, power: 0.6, tree: -1 }); if (s.human >= 0) say(s.human, "Sorry!"); chat("skier.hit", { x, z }); }); sim.hazards = wild.hazards; sim.steerAssist = set.steerAssist;
const legends = new Legends(world, fx, () => sim.solids);
const lanterns = new Lanterns(world, () => sim.solids); stage.scene.add(lanterns.group);
if (lifts) stage.scene.add(lifts.group);
const site = park(world); controls.touch = touch; document.body.append(touch.root); if (scenery) stage.scene.add(scenery.group); stage.scene.add(gates.group, site.group, wild.group, legends.group, cabin.group, loop.group, village(world), buffalo(world), fx.group, crowd.group, calves.group, ...camps.map(c => c.camp.group)); stage.scale = Math.min(devicePixelRatio, 1.5);
const ice = campSolids(camps, (s, x, z, colors, kind) => { const big = kind === "hut"; fx.bricks(x, height(world, x, z) + 1, z, s.vx * 0.6, 8, s.vz * 0.6, big ? 46 : 16, colors, big ? 13 : 9); sim.events.push({ name: "smash", sled: s, x, y: s.y, z, power: big ? 1.4 : 0.6, tree: -1 }); s.charge = Math.min(1, s.charge + (big ? 0.2 : 0.06)); if (s.human >= 0 && kind !== "prop") say(s.human, big ? "Knock knock" : "Sorry!"); if (big) chat(`${any(ANGLERS)}.smash`, { x, z }); });
const fleet = new Fleet(sim, camps, site.boats);
const PORCH = ["bob", "dody"], ANGLERS = ["fisher", "fisher2"], stands: Stand[] = [{ x: 0, z: 0, r: 60, who: PORCH }, ...camps.map(c => ({ x: c.x, z: c.z, r: 40, who: ANGLERS }))];

/** Only in the free ride: Eric Young, Santa and his trees, the horses, the birds, and a Christmas tree to fetch. */
const eric = ericsHut(world, places.eric), santa = new SantasTrees(world, places.santa), herd = new Horses(world, places.horses), birds = new Birds(world), hunt = new TreeHunt(world, santa.samples, santa, places.tree, world.cabinY), herds = new Herds(world, [...Object.values(places), ...camps.map(({ x, z }) => ({ x, z, r: 30 })), ...site.solids, ...(lifts?.solids ?? [])]), out = new THREE.Group(), blocks = [...eric.solids, ...santa.solids, ...herd.solids, ...hunt.solids]; out.add(eric.group, santa.group, herd.group, birds.group, herds.group, hunt.group); out.visible = false; stage.scene.add(out);
/** Loretta's pumps and the signs that lead there. */
const outpost = level.outpost ? new Outpost(world, signs) : null, needsGas = () => mode === "ride" && !!outpost && !set.horses; if (outpost) stage.scene.add(outpost.root);
/** The ring race: the same race, flown. Only the whole valley has room for it. */
const rings = level.outpost ? new Rings(layRings(world)) : null; if (rings) stage.scene.add(rings.group);
const powerups = new Powerups(world); stage.scene.add(powerups.group);
/** Holes from exploding snowballs, never under anything that stands. */
const foundations=world.level.route ? world.houses.map(h=>({x:h.x,z:h.z,r:Math.hypot(h.w,h.d)/2})) : [];
const craters = new Craters(world, runs => stage.land.redraw(runs), () => [...loop.feet, ...foundations, ...sim.solids, ...calves.spots.map(({ x, z }) => ({ x, z, r: 1 })), ...sim.sleds.filter(s => s.parked).map(({ x, z }) => ({ x, z, r: 3 }))]); sim.crater = (x, z, r) => craters.dig(x, z, r);
/** Snowballs explode where that is switched on, out riding and in races, never in ride school or behind the menu. */
const arm = () => { sim.boom = (mode === "race" || mode === "ride") && set.boom.includes(level.id) && !isStunt(level.id); };
/** What Eric has been asked so far, when the star to Santa goes out, and what is still to be said. */
let gossip = 0, asked = 0, greeted = false, starred = 0, soon: { at: number; run: () => void }[] = [];
const tom = new Tom(world, kit, sim); stage.scene.add(tom.group); const rangers = new Rangers(world, kit, fx, () => sim.solids); stage.scene.add(rangers.group);
const slide = level.slide ? new Slide(world, level.slide, runs => stage.land.redraw(runs)) : null; if (slide) stage.scene.add(slide.group); const kitty = new Groomer(world, slide?.at ?? null); stage.scene.add(kitty.group); const ropes = new Outline(world); stage.scene.add(ropes.mesh);
const shifts = level.route ? new Shifts(world, craters) : null; if (shifts) { stage.scene.add(shifts.group); blocks.push(...shifts.solids); }
const orbit = { yaw: 3.7, pitch: 0.24, far: 44, drag: false, x: 0, y: 0, seat: 0 };

const say = (i: number, text: string, kind = "") => players[i]?.hud.toast(text, clock, kind);
const lookout = (p: Player, i: number): Mover[] => {
  const s = p.sled, w = p.walker;
  if (mode !== "ride" && (mode !== "race" || sim.phase !== "run" || sim.course) || p.chair || p.line || p.thrown !== undefined || kitty.driver === i || tom.helping(s) || rangers.helping(i) || wings(p)) return [];
  if (!w.onFoot) return s.dead > 0 || s.buried || s.parked || s.done ? [] : [s];
  return w.indoors || w.down > 0 ? [] : [{ x: w.x, z: w.z, vx: w.skis ? w.vx : Math.sin(w.yaw) * w.speed, vz: w.skis ? w.vz : -Math.cos(w.yaw) * w.speed, human: i }];
};
/** Puts a line in one player's box. `%` becomes their name. */
const show = (i: number, l: Line) => { const p = players[i]; p?.hud.tell(named(l.text, p.sled.name), clock, false, VOICES[l.who]); };
/** A line from lines.json, by whoever says it, in the box and out loud. `key` is a whole id, or the front of one to have the game choose. */
const speak = (i: number, key: string, rank: Rank = 1) => {
  if (mode === "pvp") return;
  const l = pick(key);
  // Both recordings say ten. The two full valleys have different herds.
  if ((l.id === "tom.moose.1" || l.id === "eric.work.4") && calves.spots.length !== 10) {
    return show(i, { ...l, text: l.text.replace(/\bten\b/i, String(calves.spots.length)) });
  }
  show(i, l);
  audio.voice([l.id], rank, 1, pan(i));
};
/** The same line for everybody, or for those it concerns. */
const both = (key: string, rank: Rank = 1, whom: (p: Player) => boolean = () => true) => { const l = pick(key); players.forEach((p, i) => { if (whom(p)) show(i, l); }); if (players.some(whom)) audio.voice([l.id], rank); };
const later = (s: number, run: () => void) => soon.push({ at: clock + s, run });
/** What a rider really did, for the jobs on the cabin board. The pay goes into the wallet and never into the score. True when it moved a job on. */
const tally = (i: number, fact: Fact) => payday(i, credit(logbook.packs[i], fact));
function payday(i: number, paid: ReturnType<typeof credit>) {
  if (!paid) return false;
  logbook.save();
  if (paid.length) later(1.6, () => { say(i, `${paid.length > 1 ? `${paid.length} cabin jobs` : `Job for ${paid[0].who}`} done  +${paid.reduce((sum, q) => sum + q.pay, 0).toLocaleString("en-US")}`, "warm"); audio.cue("complete", 0.7, pan(i)); });
  return true;
}
/** One line after another, each when the one before it is out and at least `gap` seconds after it began. */
const relay = (gap: number, say: (() => void)[]): void => { const next = () => { if (audio.speaking) return later(0.2, next); say.shift()?.(); if (say.length) later(gap, next); }; later(gap, next); };
/** The current part of the lesson, for as long as it takes. A new part is also said out loud. */
const teach = (i: number, l: Lesson, first = "") => { const p = players[i]; p.hud.tell(l.over ? "Ride along until your friend is done." : l.text, clock, true); if (!l.over) audio.voice([...(first ? [pick(first).id] : []), l.line.id], 2, 1, pan(i)); };
/** Only a remark: never in the middle of a lesson, and none after it for `gap` seconds. */
const remark = (i: number, key: string, gap = 12) => { const p = players[i]; if (!p || mode === "pvp" || p.lesson || tom.helping(p.sled) || clock < p.hush) return false; p.hush = clock + gap; speak(i, key); return true; };
const mishaps = [new Mishaps(), new Mishaps()];
const comfort = (i: number, key: string) => { if (mode === "pvp") return false; if (players[i].lesson) { speak(i, key); return true; } if (!mishaps[i].due) return false; mishaps[i].spoke(); speak(i, key); return true; };
/** Riders, the porch, the anglers: only into a silence, now and then, and only from close by. */
const chat = (key: string, at: { x: number; z: number }) => { const v = loud(at); if (mode === "pvp" || v < 0.4 || clock < gossip || sheet || audio.speaking || players.some(p => p.lesson || p.hud.talking(clock))) return; gossip = clock + 6; const l = pick(key); players.forEach((_, i) => show(i, l)); audio.voice([l.id], 0, 0.4 + 0.6 * v); };
/** The rival on this sled, as the script calls them; "" for anybody else. */
const rival = (s: Sled | undefined) => { const n = s?.name.toLowerCase() ?? ""; return s && s.human < 0 && n in VOICES ? n : ""; };
tom.onBring = s => { audio.cue("hook", 0.7, pan(s.human)); speak(s.human, "tom.here"); };
tom.onHook = s => { audio.cue("hook", 0.8, pan(s.human)); };
tom.onFree = s => { const p = players[s.human]; if (!p) return; p.chase.reset(); p.flash = 0.35; audio.cue("whoosh", 0.7, pan(s.human)); p.swing = 0; if (!p.lesson) { comfort(s.human, "tom.off"); return; } p.lesson.towed(); teach(s.human, p.lesson); };
/** One press of the action button on a buried sled. */
function heave(i: number) { const p = players[i], s = p.sled, a = () => (Math.random() - 0.5) * 9; sim.dig(s, tom.roped(s) ? HEAVE_ROPED : HEAVE); audio.cue("dig", 0.8, pan(i)); p.chase.hit(0.12); for (let k = 0; k < 9; k++) fx.puff(s.x, s.y + 0.8, s.z, a(), 3 + Math.random() * 5, a(), 0.8, 0.7, 0, 0.6); fx.bricks(s.x, s.y + 1, s.z, 0, 5, 0, 2, [0xf4f8ff, 0xdce7f7], 5); }
function tow(i: number) { const p = players[i]; if (p.borrowed?.v.kind === "iceboat") return dock(p, i, p.borrowed.v); if (p.walker.onFoot || sim.phase === "grid" || !tom.call({ sled: p.sled, rig: p.rig })) return; if (!p.lesson && !p.sled.done) p.sled.score -= 150; helped(p); if (!p.lesson) mishaps[i].tow(clock); if (!comfort(i, p.sled.buried ? "tom.dig" : "tom.rescue")) say(i, "Tom Collins is on his way", "warm"); audio.cue("whoosh", 0.4, pan(i)); }
const helped = (p: Player) => { if (!p.lesson && !sim.settled(p.sled)) called(p.sled); };
function dock(p: Player, i: number, v: Vehicle) {
  const s = v.sled; if (s.dead > 0) return;
  s.score -= 150; fleet.berth(v); p.rig.keep(); p.chase.reset(); p.flash = 0.35; say(i, "Back at the dock  −150", "warm"); audio.cue("reset", 0.7, pan(i));
}
function borrow(p: Player, i: number, v: Vehicle) {
  if (!fleet.board(v, i, p.sled)) return; const who = set.riders[i];
  if (v.rig) scrap(v.rig); v.rig = rig(v.sled, who.look, v.trim, false); v.rig.keep();
  p.borrowed = { v, sled: p.sled, rig: p.rig }; v.sled.run = p.sled.run; p.sled = v.sled; p.rig = v.rig; p.borrowed.rig.rider.visible = false;
  p.walker.leave(); p.spy = p.sos = false; p.zoom = 0; p.gaze.clear(); p.chase.high = v.kind === "iceboat" ? 0.6 : 0; p.chase.reset(); p.hud.word = String;
  say(i, v.kind === "iceboat" ? "Iceboat. Stay on the ice!" : "Camp snowmobile", "warm"); audio.cue("mount", 0.65, pan(i)); audio.cue("start", 0.55, pan(i));
}
function giveBack(p: Player) {
  const b = p.borrowed; if (!b) return; if (b.v.driver !== null) fleet.release(b.v, b.sled);
  p.rig.keep(); p.rig.rider.visible = false; p.sled = b.sled; p.rig = b.rig; p.borrowed = undefined; p.sos = false; p.chase.high = set.horses ? 0.9 : 0; if (set.horses) p.hud.word = asHorse;
}
function alight(p: Player, i: number, v: Vehicle, own: Sled) {
  const { yaw, y } = v.sled, others = [...crowded(v.sled), ...players.filter(q => q !== p && q.walker.onFoot).map(q => ({ x: q.walker.x, z: q.walker.z, r: 1 }))], at = fleet.leave(v, own, (x, z) => roomy(x, z, others));
  if (!at) return say(i, "No room to get off here. Move to open snow or ice."); giveBack(p); p.walker.put(at.x, at.z, yaw, y); audio.cue("stop", 0.65, pan(i)); audio.cue("dismount", 0.4, pan(i));
}
const crowded = (but: Sled, at: { x: number; z: number } = but) => [...world.nearbyHouses(at.x, at.z).map(h => ({ x: h.x, z: h.z, r: Math.hypot(h.w, h.d) / 2 })), ...ice.huts, ...sim.solids.filter(c => !c.soft && c.r > 0), ...sim.sleds.filter(s => s !== but && s.dead <= 0).map(s => ({ x: s.x, z: s.z, r: 1.4 }))];
const roomy = (x: number, z: number, obstacles: { x: number; z: number; r: number }[]) => edge(world, x, z).past <= 0 && !obstacles.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 1) && !around(world, x, z, 2).some(k => world.trees.gone[k] <= world.trees.now);
/** This player in the air, on a sled or a horse. */
const wings = (p: Player): Flight | null => (p.walker.onFoot ? p.walker.flight : p.sled.flight);
const MOBILE_FOLLOW_METRES = 3.048;
const noSky = (p: Player, i: number) => mode !== "ride" || hunt.carries(i) || !!p.borrowed;
const covered = (p: Player) => underCover(p.walker.onFoot ? p.walker : p.sled, cabin.y);
function flightCue(p: Player, i: number): FlightCue {
  const w = p.walker, f = wings(p);
  if (noSky(p, i) || p.zoom > 0 || p.chair || p.line || p.service || w.sheltered || kitty.driver === i || rangers.helping(i) || wild.bout(i)) return null;
  if (f) return f.falling ? null : f.landing ? "fly" : "land";
  return (w.onFoot ? w.canFly : sim.canFly(p.sled)) && !covered(p) ? "fly" : null;
}
/** What this player's buttons are called. */
const names = (i: number) => {
  const box = xbox(controls.padOf(i)), n = keyNames(controls.half(i), controls.kinds[i], box);
  if (controls.kinds[i] !== "pad") return n;
  const p = players[i];
  const keys = p?.arms?.active ? { ...n, call: box ? "[X]" : "[Square]" } : n;
  return p?.walker.onFoot && !p.walker.flight ? { ...keys, boost: n.drift, drift: n.boost } : keys;
};
/** On foot in free ride: Tom brings the sled to where you are. */
const strayed = (p: Player) => !p.chair && !rangers.helping(p.sled.human) && mode === "ride" && p.walker.onFoot && !p.walker.indoors && !p.walker.mount && !tom.helping(p.sled) && Math.hypot(p.walker.x - p.sled.x, p.walker.z - p.sled.z) > 9;
function bring(i: number) {
  const p = players[i], s = p.sled; if (!strayed(p)) return; const x = s.x, y = s.y, z = s.z; if (!tom.call({ sled: s, rig: p.rig, to: dropFor(world, p.walker.x, p.walker.z) })) return;
  for (let k = 0; k < 16; k++) fx.puff(x + (Math.random() - 0.5) * 5, y + Math.random() * 3, z + (Math.random() - 0.5) * 5, 0, 3, 0, 1.4, 1, 0, 0.6); speak(i, "tom.bring"); audio.cue("whoosh", 0.4, pan(i));
}
/** Back to the trail without asking. Tom does it; if he is busy with the other rider, there is no waiting for him. */
function fetch(i: number) {
  const p = players[i], s = p.sled; if (tom.helping(s)) return; if (!tom.busy || p.borrowed?.v.kind === "iceboat") return tow(i);
  const puff = () => { for (let k = 0; k < 20; k++) fx.puff(s.x + (Math.random() - 0.5) * 5, s.y + Math.random() * 3, s.z + (Math.random() - 0.5) * 5, 0, 3, 0, 1.5, 1, 0, 0.6); }; puff(); if (!p.lesson && !s.done) s.score -= 150; helped(p); sim.toTrail(s); s.safe = 3; p.rig.keep(); p.chase.reset(); p.flash = 0.35; puff(); audio.cue("reset", 0.7, pan(i)); if (!p.lesson) mishaps[i].tow(clock); comfort(i, "tom.off");
}
function beginRangerRescue(p: Player, i: number) {
  const s = p.sled, w = p.walker; if (rangers.helping(i)) return; if (!p.lesson && !s.done) s.score -= 150; helped(p);
  w.put(w.x, w.z, w.yaw); p.descent?.reset(); p.gaze.clear(); p.spy = p.sos = false; p.zoom = 0; p.seen = null; w.focus = null; if (!i) offer = null;
  rangers.begin(i, w, [...sim.sleds.map(q => ({ x: q.x, z: q.z, r: 2 })), ...players.filter(q => q !== p && q.walker.onFoot).map(q => ({ x: q.walker.x, z: q.walker.z, r: 1 }))]);
  p.hud.dig(null); p.hud.glass(null, ""); p.hud.next(null, ""); p.flash = 0.2; say(i, "You are hurt. Park Rangers are on their way  −150", "warm"); audio.cue("horn", 0.35, pan(i));
}
const CARE: Record<Phase, [state: string, prompt: string]> = { approaching: ["Rangers here in", "Stay still. Park Rangers are coming to help you"], loading: ["Leaving in", "The medic is lifting you onto the toboggan"], evacuating: ["Bob's cabin in", "Park Rangers are taking you back to Bob's cabin"] };
function showRescueStatus(p: Player, i: number, r: NonNullable<ReturnType<Rangers["helping"]>>) {
  const [state, prompt] = CARE[r.phase]; p.hud.set("lap", "Park Ranger rescue"); p.hud.set("time", `${state} ${Math.ceil(r.left)}`); p.hud.prompt(prompt, true); if (!i) offer = null;
}
function returnSledToCabin(p: Player, i: number) { const s = p.sled, { x, z, yaw } = BASE[i].sled; sim.put(s, x, z, yaw); s.parked = true; s.throttle = 0; p.rig.keep(); }
function care(dt: number) {
  for (const { human: i, now } of rangers.update(dt, clock)) {
    const p = players[i]; if (!p) continue;
    if (now === "loading") audio.cue("stop", 0.4, pan(i)); else if (now === "evacuating") { audio.cue("hook", 0.5, pan(i)); audio.cue("start", 0.4, pan(i)); } else if (now === "home") { returnSledToCabin(p, i); p.flash = 0.35; audio.cue("whoosh", 0.4, pan(i)); }
    else { returnSledToCabin(p, i); p.walker.put(BASE[i].foot.x, BASE[i].foot.z, p.sled.yaw); p.chase.reset(); p.gaze.clear(); p.shaken = clock + SETTLE; p.flash = 0.35; p.hud.set("time", ""); p.hud.prompt(""); say(i, "Back at Bob's cabin. Your sled is right beside you", "warm"); audio.cue("reset", 0.7, pan(i)); }
  }
}
const SETTLE = 0.9;
type Beast = NonNullable<ReturnType<Wildlife["near"]>>;
function climb(p: Player, i: number, beast: Beast) { p.walker.saddle(beast); p.shaken = clock + SETTLE; audio.cue(beast.kind === "bear" ? "roar" : "snort", 0.7, pan(i)); audio.cue("mount", 0.5, pan(i)); }
function grapple(p: Player, i: number, beast: Beast) {
  const w = p.walker, x = (w.x + beast.x) / 2, z = (w.z + beast.z) / 2, y = height(world, x, z), a = () => (Math.random() - 0.5) * 9, won = wild.grapple(beast, i); p.spy = false; audio.cue("bump", 0.55, pan(i)); audio.cue("dig", 0.4, pan(i));
  for (let k = 0; k < 8; k++) fx.puff(x, y + 0.6, z, a(), 2 + Math.random() * 4, a(), 0.8, 0.7, 0, 0.6);
  if (won) { climb(p, i, beast); say(i, `You beat ${beast.name}. Now ride!`, "warm"); audio.cue("complete", 0.7, pan(i)); }
}
/** Seconds until somebody who has left the trail is fetched; Infinity while they are fine. In free ride you may go anywhere. */
const fetched = (s: Sled) => (mode === "race" ? sim.phase === "run" && !s.done && s.away > 0 : mode === "school" && s.lost && s.away > 0) && s.dead <= 0 && !s.parked ? Math.max(0, AWAY - s.away) / sim.haste(s) : Infinity;
let nextMinimap = 0;
const seam = el("div", { class: "seam" }), rects = () => duo ? panes(2, innerHeight >= innerWidth ? "rows" : "columns", set.swap) : panes(players.length, set.split, set.swap);
/** Put each player's readouts over their picture, and the seam between them. Also in the middle of a ride. */
function layout() {
  nextMinimap = 0;
  const two = players.length === 2, R = rects(); ui.classList.toggle("two", two && set.split !== "columns"); ui.classList.toggle("half", two && set.split === "columns");
  players.forEach((p, i) => { const [x, y, w, h] = R[i], cam = stage.views[i].cam; Object.assign(p.hud.root.style, { left: `${x * 100}%`, top: `${(1 - y - h) * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }); cam.aspect = (innerWidth * w) / (innerHeight * h); cam.updateProjectionMatrix(); });
  seam.hidden = !two; if (seam.parentElement !== ui) ui.append(seam);
}

function cup(p: Player, i: number) {
  const own = p.borrowed?.sled ?? p.sled, wait = mode !== "ride" ? "Save it for Free Ride. It does nothing here." : set.horses ? "It only works on a snowmobile. Save it for one." : p.borrowed ? "It only works on your own snowmobile. Get off this one first." : undefined;
  return { drink: own.drink, wait, sip: wait ? undefined : () => { if (drinkCocoa(logbook.packs[i], own)) { logbook.save(); say(i, "Hot chocolate! 2x speed for 90 seconds", "warm"); } } };
}
function carried(i: number): Loadout | null {
  const p = players[i];
  if (!p || mode === "menu") return null;
  const w = p.walker, tree = hunt.carries(i) || (hunt.step === "haul" && hunt.who === i);
  const ready = mode !== "pvp" && !p.chair && w.onFoot && w.open && !w.flying && !w.flight && !tree && !p.line && kitty.driver !== i && p.zoom < .4 && w.down <= 0 && !rangers.helping(i) && !wild.bout(i);
  return {
    balls: Math.floor(p.sled.balls), logs: p.logs, tree, skis: w.skis,
    meal: mode === "ride" ? w.meal : undefined,
    rifleOut: p.arms?.equipped("rifle"), mountsOn: p.arms?.equipped("mounts"),
    toggleRifle: p.arms && (() => p.arms?.toggle("rifle")),
    toggleMounts: p.arms && !set.horses ? () => p.arms?.toggle("mounts") : undefined,
    changeSkis: ready ? () => { w.ski(!w.skis); p.learn = clock + 8; } : undefined,
    ...cup(p, i),
  };
}
function journals() {
  const row = logButtons(logbook, set, mode === "menu" ? postcards : map, photo, carried, online);
  if (online) row.append(online.notice());
  return row;
}

const bestKey = () => (sim.course ? (level.route ? "rings-real" : "rings") : level.route ? "route-"+level.route : lapKey(level.id)) + (sim.fast ? "-500" : "");
const goalKey = (g: Sled["run"]["goal"]) => bestKey() + (g.kind === "points" ? "" : `-${sim.laps}`);
let bestBefore = 1e9;
function bankScores(end = false) {
  if (mode !== "ride" && mode !== "race") return;
  for (const [i, p] of players.entries()) {
    const s = p.sled, pack = logbook.packs[i];
    if (s.score !== p.banked) {
      pack.balance = Math.max(0, pack.balance + s.score - p.banked);
      p.banked = s.score;
      logbook.save();
    }
    const { goal } = s.run;
    if (mode === "race" && goal.closed && !p.goalBanked) {
      p.goalBanked = true;
      if (goal.value > p.goalBest) { (pack.goals ??= {})[goalKey(goal)] = goal.value; logbook.save(); }
    }
    tally(i, { kind: "tricks", streak: s.run.bestTrickStreak });
    if (!p.recordedRun && (s.done || (mode === "ride" && end && s.score !== 0))) {
      const route = mode === "ride" ? "Free ride" : (sim.course ? "Ring race" : level.route ? ROUTES[level.route] : lapRoute(level.id, sim.laps)) + (sim.fast ? FAST : "");
      if (p.runBeforePageHide) logbook.runs = logbook.runs.filter(r => r !== p.runBeforePageHide);
      p.recordedRun = { track: level.id, route, name: s.name, points: s.score, time: s.done };
      if (mode === "race" && s.done) tally(i, { kind: "finish", rescued: s.run.rescued, cleanCanyon: s.run.cleanCanyon });
      logbook.record(p.recordedRun); arcade?.finish(i, p.recordedRun);
      if (run && !run.over && mode === "race" && !sim.course && isOn(level, run.leg)) run.got[i] ??= prix.award(i, run.leg, beatenBy(s, sim.sleds));
      const key = bestKey(), mine = sim.course ? s.done : s.best;
      if (mode === "race" && mine && mine < (saved.best[key] ?? 1e9)) { saved.best[key] = mine; save(saved); }
    }
  }
}
function wallets() {
  if (mode !== "ride" && mode !== "race") return;
  players.forEach((p, i) => p.hud.wallet(logbook.packs[i].balance, mode === "race" ? nth(p.sled.place) : kitty.driver === i ? "Kitty" : ""));
}
window.addEventListener("pagehide", () => bankScores(true));
// The back/forward cache can resume a ride already recorded on pagehide.
window.addEventListener("pageshow", e => { if (e.persisted && mode === "ride") for (const p of players) if (p.recordedRun) { p.runBeforePageHide = p.recordedRun; p.recordedRun = null; } });

function rideLift(p:Player, i:number, skip:boolean) {
  const trip = p.chair!, w = p.walker;
  const name = lifts!.loading[trip.lift].text;
  if (clock >= trip.end || skip) {
    const {x,z,yaw} = lifts!.exit(trip.lift);
    p.chair = undefined;
    w.put(x + (i ? 2 : 0),z,yaw);
    w.ski(true);
    w.step(idle(),1/120);
    p.gaze.clear(); p.learn = clock + 7;
    p.hud.prompt(""); p.hud.set("time","");
    if (!i) offer = null;
    say(i,trip.lift === 0 ? "Bowl Run · Change here for the summit" : "Lookout Chutes", "warm");
    audio.cue("dismount",.5,pan(i));
    return;
  }
  const waiting = clock < trip.start;
  if (!waiting) {
    const side = players.length === 2 ? (i ? 1 : -1) : 0;
    const at = lifts!.seat(trip.lift,trip.chair,clock,side);
    w.sit(at.x,at.y,at.z,at.yaw);
  }
  p.hud.set("lap",name);
  p.hud.set("time",(waiting ? "Chair in " : "Arrive in ") + lapTime((waiting ? trip.start : trip.end) - clock));
  p.hud.prompt(names(i).use+"  Skip to top");
  if (!i) offer = {text:"Skip lift",does:"use"};
}

function driveKitty(p: Player, i: number, h: Hands, dt: number) {
  const w = p.walker, { at } = kitty;
  const obstacles = [...world.nearbyHouses(kitty.at.x,kitty.at.z).map(h=>({x:h.x,z:h.z,r:Math.hypot(h.w,h.d)/2})),...ice.huts.map(({x,z,r}) => ({x,z,r})), ...sim.solids.filter(c => !c.soft && c.r > 0 && !kitty.solids.includes(c)),
    ...sim.sleds.filter(s => !s.flight && s.dead <= 0).map(s => ({x:s.x,z:s.z,r:1.4})),
    ...players.filter(q => q !== p && q.walker.onFoot).map(q => ({x:q.walker.x,z:q.walker.z,r:1}))];
  if (shifts) kitty.speedFactor = shifts.speedFactor(kitty);
  kitty.drive(dt, h, obstacles, fx); shifts?.work(dt, kitty, i);
  w.x = at.x; w.z = at.z; w.y = at.y + 3; w.face(kitty.yaw);
  const stopped = Math.abs(kitty.speed) < .45, n = keyNames(controls.half(i), controls.kinds[i], xbox(controls.padOf(i)));
  const mode = kitty.bladeDown ? kitty.tillerDown ? "Push + groom" : "Push" : kitty.tillerDown ? "Groom" : "Travel";
  const ready = shifts?.ready(kitty) ?? null, again = !!shifts?.nextJob(kitty, i, !ready && stopped && h.use), use = ready ? "Sign off" : again ? "Next job" : "Get out";
  const job = shifts?.job?.pending ? shifts.job : null, sec = Math.floor(job?.time ?? 0), tip = shifts?.tip(kitty, controls.kinds[i] === "touch" ? { toss: "Blade:", drift: "Tiller:", use: "yellow button:" } : n);
  p.hud.gas(null, false, false);
  p.hud.set("lap", (job ? `${job.site.name} · ${shifts!.share(job)}%\n` : "") + mode + " · " + Math.round(Math.abs(kitty.speed) * 2.237) + " mph" + (kitty.speed < -.1 ? " reverse" : ""));
  p.hud.set("time", `Blade ${kitty.bladeDown ? "down" : "up"} · Tiller ${kitty.tillerDown ? "down" : "up"}${job ? ` · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : ""}`);
  p.hud.prompt(`${tip ? tip + "\n" : ""}${n.toss} Blade    ${n.drift} Tiller    ${stopped ? `${n.use} ${use}` : "Stop to get out"}`);
  if (!i) offer = stopped ? { text: use, does: "use" } : null;
  if (ready === "gate" || (ready && stopped && h.use)) return signOff(i);
  if (!h.use || !stopped) return;
  if (again) return openJobs(i, null);
  for (const s of [-1, 1]) {
    const x = at.x + s * 4.8 * Math.cos(kitty.yaw), z = at.z + s * 4.8 * Math.sin(kitty.yaw);
    if (!roomy(x, z, obstacles)) continue;
    kitty.exit(); w.put(x,z,kitty.yaw); p.gaze.clear(); p.hud.set("time", ""); audio.cue("dismount", .6, pan(i)); return;
  }
  say(i, "Both doors are blocked. Move to open snow.");
}

function outdoors(p: Player, i: number) {
  const w = p.walker;
  if (!w.open || w.skis) return null;
  for (const c of camps) {
    const [x, z] = c.toLocal(w.x, w.z), hit = c.camp.near(x, z);
    if (hit === null) continue;
    if (hit === "dog") return { text: "Pet Biscuit", act: () => {
      c.camp.pet(x, z); discover(i, { track: level.id, name: "Biscuit", x: w.x, z: w.z });
      say(i, "You pet Biscuit. Full-speed tail.");
    } };
    return { text: "Fish", act: () => {
      const line = c.camp.cast(hit, logbook.packs[i].rod);
      if (!line) return say(i, "All lines are out. Try again in a moment.");
      const h = c.camp.holes[hit], [a, b] = c.toWorld(h.x, h.z);
      p.spy = false; p.zoom = 0; p.hud.glass(null, "");
      p.line = { line, x: a, z: b, centered: false }; w.face(Math.atan2(a - w.x, w.z - b));
      const voice = angler("Line is in. When the bobber dances, press again.");
      if (voice) audio.voice([voice.id], 1, 1, pan(i));
    } };
  }
  const trees = world.trees;
  const distance = (t: number) => Math.hypot(trees.x[t] - w.x, trees.z[t] - w.z);
  const tree = around(world, w.x, w.z, 3.8)
    .filter(t => trees.gone[t] <= trees.now && trees.size[t] > 0 && !birds.holds(t))
    .sort((a,b) => distance(a) - distance(b))[0];
  if (tree === undefined) return null;
  const pulls = p.saw.tree === tree ? p.saw.pulls : 0;
  return { text: `Saw tree · ${pulls}/6`, act: () => {
    if (trees.gone[tree] > trees.now) return;
    const x = trees.x[tree], z = trees.z[tree];
    w.face(Math.atan2(x - w.x, w.z - z));
    p.saw = { tree, pulls: pulls + 1 };
    audio.cue("branch", .36, pan(i));
    fx.bricks(x, trees.y[tree] + 1, z, 0, 3, 0, 4, [0xc3986b, 0x805331], 3);
    if (p.saw.pulls === 6) {
      trees.gone[tree] = Infinity; p.logs++;
      audio.cue("branch", .7, pan(i)); say(i, "Log added to inventory", "warm");
      fx.bricks(x, trees.y[tree] + 3, z, 0, 6, 0, 20, [0x3c693d, 0x805331, 0xf3f8ff], 7);
    }
  } };
}

function reel(p: Player, i: number, h: Hands, dt: number) {
  if (!p.line) return;
  if (Math.abs(h.steer) < .25) p.line.centered = true;
  const { line, x, z } = p.line, g = line.game, cancel = h.reset || h.drift || (p.line.centered && Math.abs(h.steer) > .6);
  if (cancel) line.cancel();
  const result = cancel ? "Line pulled in" : line.reel(dt, h.use, h.reeling);
  if (result) {
    if (line.caught) {
      const points = g.inches * 10;
      p.sled.score += points;
      discover(i, { track: level.id, name: FISH[g.species], inches: g.inches, x, z });
      tally(i, { kind: "fish", name: FISH[g.species], inches: g.inches });
    }
    say(i, result, "warm"); const voice = angler(result);
    if (voice) audio.voice([voice.id], 1, 1, pan(i));
    p.line = null;
  }
  p.hud.fishing(p.line?.line.game ?? null, names(i).use);
  if (!i) offer = p.line ? { text: g.phase === "fight" ? "Reel" : "Hook", does: "use" } : null;
}

function signOff(i: number) {
  const done = shifts?.sign(kitty, i, logbook.packs.slice(0, players.length)); if (!done) return; logbook.save();
  players.forEach((_, s) => { const mine = done.pays.find(q => q.seat === s); if (mine || s === i) say(s, `${done.site.name} groomed · ${lapTime(done.time)}${mine?.points ? ` · +${mine.points.toLocaleString("en-US")} pts` : mine?.best ? " · new best" : ""}`, "warm"); });
}
function aboard(p: Player, i: number) { const w = p.walker; w.vx = w.vz = 0; p.spy = false; p.zoom = 0; kitty.dress(set.riders[i].look); p.gaze.clear(); audio.cue("mount", .7, pan(i)); }
function openJobs(i: number, picked: Job | null) {
  if (!shifts || riderPanels[i]) return;
  const p = players[i], w = p.walker, s = p.sled, kind = controls.kinds[i]; audio.cue("click"); if (!i) offer = null;
  riderPanels[i] = jobPanel({
    seat: i, color: `#${s.color.toString(16).padStart(6, "0")}`, shifts, pack: () => logbook.packs[i], picked, kind,
    hint: deskKeys(i),
    bind: pane => controls.pane(i, pane), closed: () => { riderPanels[i] = null; },
    go: j => {
      if (kitty.driver !== i && (!w.onFoot || !w.open || w.down > 0 || w.flight || w.flying || w.skis || w.mount || p.chair || p.line)) return "Stand on the snow first.";
      const no = shifts.begin(j, kitty, i, players.filter(q => q !== p).map(q => q.walker.onFoot ? q.walker : q.sled), [...sim.sleds, ...fleet.all.map(v => v.sled)]); if (no) return no;
      if (!kitty.board(i, kitty.at.x, kitty.at.z)) return "Kitty is taken."; w.put(kitty.at.x, kitty.at.z, kitty.yaw); aboard(p, i); return null;
    },
    leave: kitty.driver === i && s.parked && s.dead <= 0 ? () => { kitty.exit(); w.put(s.x + Math.cos(s.yaw) * 2.6, s.z + Math.sin(s.yaw) * 2.6, s.yaw, s.y); p.gaze.clear(); p.hud.set("time", ""); audio.cue("dismount", .6, pan(i)); } : null,
  }, p.hud.root);
}
function clear() {
  shut();
  town?.clear();
  if (animals) animals.group.visible = false;
  duo?.close(); duo = null; for (const v of stage.views) v.cam.clearViewOffset();
  atlas = null;
  bankScores(true); for (const p of players) { p.line?.line.cancel(); giveBack(p); }
  audio.clear();
  for (const r of [...players.map(p => p.rig), ...rivals, ...fleet.all.flatMap(v => v.rig ?? [])]) scrap(r);
  for (const p of players) stage.scene.remove(p.walker.mesh); out.visible = false; soon = []; cabin.tree = null; players = map.pins = []; rivals = []; for (const m of mishaps) m.leave(); if (match) crowd.group.visible = true; match = null; practice = null; fighters = null; tracers.mesh.count = 0; controls.combat = false; for (const b of booths) { b.group.visible = false; unload(b.turn); b.turn.clear(); } for (const v of stage.views) { v.splash = v.sonic = 0; v.snow = 1; } sim.events.length = 0; sheet = null; ui.replaceChildren(); controls.clear(); paused = false; over = 0; slow = 1; slowFor = 0; acc = 0; audio.pause(false);
  tom.saddle(terms().horses); audio.horses = terms().horses; sim.resetSolids(); sim.solids[0] = { x: 0, z: 0, r: 18, soft: s => cabin.block(s) }; sim.solids.push(...ice.solids, ...wild.solids, ...site.solids, ...fleet.solids, ...(lifts?.solids ?? []), ...kitty.solids, ...(outpost?.solids ?? []), ...(outpost?.lodge?.solids ?? []), tom.spot); kitty.reset(false); tom.reset(false); blow = 0; luck = Math.floor(Math.random() * 1e6); stormy = false; stage.weather(0); sim.boom = false; craters.reset(); shifts?.reset(null); if (slide) { slide.reset(); ropes.seat(); } for (const c of camps) c.camp.reset(); fleet.reset(); ice.sync(); wild.reset(); legends.reset(); rangers.reset();
  lanterns.reset();
  if (cabin.apart || cabin.step <= cabin.steps) { cabin.explode(0); cabin.apart = 0; cabin.step = cabin.steps + 1; }
}
const horsey = () => terms().horses && mode !== "pvp" && !isStunt(level.id);
function scrap(r: Rig) { stage.scene.remove(r.group, r.tracks.mesh); if (r.shock) stage.wake.remove(r.shock.group); r.dispose(); }
function rig(s: Sled, look: Look, trim: number, horse = horsey()) { const r = new Rig(s, kit, world, look, trim, horse, stage.post.depth); stage.scene.add(r.group, r.tracks.mesh); if (r.shock) stage.wake.add(r.shock.group); return r; }
function cast(humans: number, others: number) {
  prix.sync();
  const mine = set.riders.slice(0, humans).map((r, i) => makeSled(i, { name: riderName(r, i), human: i, color: r.hull, model: prix.ride(i, r.sled, horsey() || mode === "pvp") }));
  const ai = RIVALS.slice(0, others).map((r, i) => makeSled(humans + i, { name: r.name, color: r.hull, model: r.sled, lane: ((i * 5) % 7) - 3, skill: sim.tier.skill }));
  rivals = ai.map((s, i) => rig(s, RIVALS[i].look, RIVALS[i].trim)); return { mine, ai };
}
/** Before the first ride everybody builds a rider, and Tom introduces himself once. */
function go(to: Mode) {
  const crew = to === "cabin" ? [] : set.riders.slice(0, to === "pvp" ? 2 : set.players);
  if (crew.some(r => !r.built)) return crew.length === 2 ? pair(to, () => go(to), terms().horses && to !== "pvp" && !isStunt(set.track)) : build(0, () => go(to));
  if (to === "cabin" || to === "school" || to === "pvp" || set.met) { if (to === "school") set.met = true; return start(to); }
  if (mode !== "menu") { const r = run; lobby(); run = r; if (r) postcards.select(level); } ui.querySelector(".menu")?.remove();
  if (!postcards.backdrop.isConnected) { postcards.select(level); ui.append(postcards.backdrop); }
  const l = pick("tom.hello"), who = set.riders.slice(0, set.players).map(riderName).join(" and "), said = named(l.text, who); audio.voice([l.id], 2); const met = () => { set.met = true; save(saved); audio.cue("click"); };
  sheet = tomCard(`Good to meet you, ${who}`, said, [["Show me how", () => { met(); bound = run?.leg ?? boundFor(to); dispatch("school"); }], ["I know how to ride", () => { met(); start(to); }], ["Back", home]]); ui.append(sheet); sheet.querySelector<HTMLElement>("#yes")?.focus();
}
const matt = plastic();
const booths = [0, 1].map(() => {
  const plate = new THREE.Mesh(shape("plate", () => { const b = new Build().round(0, 0, 0, 4.6, 4.6, 0.5, 28, 0x3d74b8).round(0, -3, 0, 4.2, 4.2, 3, 28, 0x2b3a55); for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (Math.hypot(x, z) < 5.4) b.stud(x * 0.8, 0.5, z * 0.8, 0x3d74b8); return b.geometry(); }), matt), group = new THREE.Group(), turn = new THREE.Group();
  plate.receiveShadow = plate.castShadow = true; group.add(plate, turn); group.visible = false; stage.scene.add(group);
  return { group, turn, tab: "rider" as Tab, face: 0, stale: false, zoom: 0, horse: false, show: () => {} };
}), booth = booths[0];
function display(b: typeof booth, i: number, r: Rider, horses: boolean, initial?: SledId) {
  let peek: SledId | null = null; const open = prix.open(i, horses), garage: Garage = { initial, lock: s => prix.lock(i, s), preview: s => { peek = s; b.stale = true; } };
  b.group.position.set(PLATE.x, height(world, PLATE.x, PLATE.z) + 0.2, PLATE.z); b.group.visible = true; b.tab = "rider"; b.face = 2.6; b.stale = true; b.zoom = 0; b.horse = horses;
  b.show = () => { const { all, rider } = mount(kit, peek ?? prix.ride(i, r.sled, horses), r.hull, r.trim, r.look, horses), riding = b.tab === "sled"; rider.visible = riding; const sled = new THREE.Group(); sled.add(...all); sled.position.set(riding ? 0 : 1.3, 0.66, riding ? 0 : 0.6); unload(b.turn); b.turn.clear(); b.turn.add(sled); if (!riding) { const m = new THREE.Mesh(shape(`stand ${JSON.stringify(r.look)}`, () => person(r.look, "stand")), matt); m.castShadow = true; m.position.set(-1.5, 0.66, -0.9); b.turn.add(m); } };
  return { open, garage, changed: () => { b.stale = true; }, tab: (t: Tab) => { b.tab = t; if (t === "rider") b.face = 2.6; b.stale = true; }, turn: (by: number) => { b.face += by; } };
}
function workshop() { clear(); mode = "build"; controls.playing = false; sim.startRide([]); calves.group.visible = false; stage.time(0); audio.music("menu", 0.4); }
const brick = () => { wake(); audio.cue("brick", 0.5); };
function build(i: number, done: () => void, back: () => void = run ? toCup : home, horses = terms().horses, initial?: SledId) {
  workshop();
  const r = structuredClone(set.riders[i]), before = cleanName(r.name), was = JSON.stringify(r);
  r.name = set.typed[i] ?? r.name;
  const { changed, tab, garage, open } = display(booth, i, r, horses, initial);
  ui.append(builder(r, i, set.players === 2 || i > 0, { press: xbox(controls.pads()[0]) ? "[A]" : "[Cross]", changed, tab, garage, click: brick, done: () => { if (initial && JSON.stringify(r) === was) return back(); const edited = accept(set.riders, i, r, before); set.typed[i] = null; save(saved); if (edited) arcade?.rename(i); done(); }, back }, horses, "", open)); ui.querySelector<HTMLElement>(initial ? `#sled-${initial}` : "#name")?.focus();
}
function pair(to: Mode | null, done: () => void, horses: boolean, leave: () => void = run ? toCup : backToPlay, visit: typeof visiting = null) {
  workshop(); controls.seat(2); document.body.classList.remove("padded");
  duo = setup({
    to, homeLabel: visit ? "Done · Grand Prix" : undefined, riders: set.riders, typed: set.typed, swap: set.swap, horses, model: (i, r) => display(booths[i], i, r, horses, visit?.seat === i ? visit.initial : undefined), click: brick, done, leave,
    save: () => save(saved), publish: arcade && (i => arcade.rename(i)),
    kind: i => controls.kinds[i], xbox: i => xbox(controls.padOf(i)), missing: i => controls.missing(i), half: i => controls.half(i), bind: (i, pane) => controls.pane(i, pane),
  }, ui);
}
const RIDE_HINT_SECONDS = 7;
let parkStart = false;
function start(to: Mode, startAt: RealStart | "local" = (level.route && set.realStart) || "cabin") {
  const where = to === "ride" && level.outpost ? startAt : "local", away = where === "sand" || where === "slo";
  sim.steerAssist = set.steerAssist; parkStart = to === "ski" && !!lifts;
  if (to === "ski") to = "ride";
  if (to !== "race") run = null;
  const flown = to === "rings", duel = to === "pvp", humans = duel ? 2 : set.players; clear(); if (run) run = newRun(run.leg); mode = flown ? "race" : to; arm(); if (duel) controls.combat = true; if (duel || isStunt(level.id)) { tom.saddle(false); audio.horses = false; } if (rings) rings.group.visible = flown; kitty.reset((to === "race" && !level.route && !isStunt(level.id)) || to === "ride", to === "ride"); stage.time(set.night ? 1 : 0); save(saved); sim.tier = tierOf(set.level); controls.plan(to === "cabin" ? 1 : humans);
  if (to === "cabin") { sim.startRide([]); visit(); audio.music("cabin", 0.3); return; }
  crowd.group.visible = !duel && where !== "cabin" && (!level.route || mode === "race");
  const race = mode === "race", school = to === "school"; sim.horses = horsey(); sim.wheelies = !school && !sim.horses; sim.fast = race && fastRace(terms(), level.id); const { mine, ai } = cast(humans, race ? terms().rivals : school || duel ? 0 : 3); if (race) sim.startRace([...ai, ...mine], flown ? 1 : terms().laps, flown ? rings?.course : null), bestBefore = saved.best[bestKey()] ?? 1e9;
  else if (school) { sim.startRide([tom.sled, ...mine]); tom.reset(true); mine.forEach((s, i) => sim.place(s, 2, mine.length === 1 ? 0 : i ? 4 : -4)); sim.place(tom.sled, 14, 0); if (mine.length === 1) sim.place(mine[0], 2, -3.5); }
  else if (duel) sim.startRide(mine);
  else { sim.startRide([...ai, ...mine]); ai.forEach((s, i) => sim.place(s, Math.round((i + 1) * Math.min(world.track.n * 0.27, 900)), s.lane)); mine.forEach((s, i) => {
      const { x, z, yaw } = freeStart(where, i, mine.length > 1);
      sim.put(s, x, z, yaw);
    });
    if (!set.horses) mine.forEach((s, i) => { s.tuned = !!logbook.packs[i].tuned?.includes(s.model); }); calves.reset(); herd.reset(); hunt.reset(); birds.reset(Math.floor(Math.random() * 1e6)); herds.reset(Math.floor(Math.random() * 1e6)); out.visible = true; sim.solids.push(...blocks); shifts?.reset(logbook.packs.slice(0, humans)); asked = 0; greeted = false; starred = 0;
    if (!parkStart && !away) {
      if (outpost) later(humans === 2 ? RIDE_HINT_SECONDS + 1 : 4, () => both("tom.valley"));
      later(outpost ? 24 : 14, () => { if (hunt.step === "ask") { starred = clock + 100; both("tom.tree"); } });
    }
  }
  calves.group.visible = to === "ride"; tom.flag = race ? "up" : "down"; counted = 4;
  players = mine.map((s, i) => { const v = stage.views[i], who = set.riders[i], r = rig(s, who.look, who.trim), walker = new Walker(world, cabin, [...ice.huts, ...wild.hard, ...site.solids, ...fleet.solids, ...(lifts?.solids ?? []), ...kitty.solids, ...(outpost?.solids ?? []), tom.spot, ...(to === "ride" ? blocks : [])], who.look, duel ? "rifle" : "stand", outpost?.lodge), hud = new Hud(s.name, () => openMap(i), mine.length > 1 ? (i ? 2 : 1) : undefined); hud.kind = controls.kinds[i]; if (horsey()) hud.word = asHorse; if (sim.fast) hud.tag = "500 mph race"; stage.scene.add(walker.mesh); ui.append(hud.root); return { walking: { x: 0, z: 0 }, hitUntil: 0, banked: 0, goalBest: logbook.packs[i].goals?.[goalKey(s.run.goal)] ?? 0, goalBanked: false, recordedRun: null, combo: 0, trickAt: -10, logs: 0, saw: { tree: -1, pulls: 0 }, line: null, triple: new Triple(), sky: new Sky(v.cam, world), air: 0, aloft: false, swift: false, stalled: false, nextStep: 0, held: false, over: false, learn: 0, up: false, jumping: false, charged: false, braking: false, sled: s, rig: r, chase: new Chase(v.cam, world), gaze: new Gaze(), walker, hud, flash: 0, lesson: school ? new Lesson(names(i), s.name) : null, astray: 0, hush: 0, swing: 0, sos: false, visor: 0, spy: false, looked: false, zoom: 0, aim: { yaw: 0, pitch: 0 }, seen: null, hint: null, hintEnd: 0, tank: new Tank(), guest: false, admire: 0, shaken: 0, by: stands[0], was: 0 }; });
  map.pins = players;
  if (to === "ride") {
    if (!town) {
      town = new Town(world, cabin, camps, places, lifts, outpost);
      stage.scene.add(town.group);
    }
    town.start();
    if (town.stops) {
      if (!animals) {
        animals = new GameAnimals(world, logbook.packs, tagged);
        stage.scene.add(animals.group);
      }
      animals.reset(players.length);
      animals.group.visible = true;
    }
    practice = new Practice(blocked, animals);
    const entrances = town.doors.entrances;
    players.forEach((p, i) => {
      const pack = logbook.packs[i];
      p.walker.entrances = entrances;
      if (where === "cabin") { p.gaze.yaw = bearing(p.sled, { x: Cabin.STAIRS.x, z: Cabin.STAIRS.door }); p.gaze.pitch = 0.15; }
      p.arms = new RideArms(pack, p.rig, p.walker, set.riders[i].look, cabin.y);
      if (town?.stops) p.trip = nextStop(pack, p.sled);
      if (pack.pantry?.hunt?.step === "loaded" && !p.rig.horse) {
        p.load = cargo(p.rig);
        p.load.visible = true;
      }
    });
  }
  if (lifts && to === "ride") players.forEach((p, i) => {
    p.descent = new ParkRun();
    if (away) say(i, where === "slo" ? "SLO Outpost · Get off and walk inside" : "Sand Mountain · Follow the trail downhill", "warm");
    if (!parkStart) return;
    const { x, z, yaw } = dropIn, side = players.length === 1 ? 0 : i ? 2 : -2;
    sim.put(p.sled,x+side*2,z-8,yaw); p.sled.parked = true;
    p.walker.put(x + side, z, yaw); p.walker.ski(true); p.learn = clock + 10;
    say(i,"Rabbit Ears Park", "warm");
  });
  const boom = players.length === 1 && controls.device().coarse ? MOBILE_FOLLOW_METRES : 0;
  for (const r of rivals) r.keep(); for (const p of players) { p.rig.keep(); p.chase.high = duel ? 1.2 : horsey() ? 0.9 : 0; p.chase.steep = !duel; p.chase.boom = p.sky.boom = p.walker.boom = boom; } layout(); if (duel) square();
  if (set.radio) announce(); controls.playing = true; (document.activeElement as HTMLElement | null)?.blur(); if (race || school) audio.cue("start", 0.62);
  gossip = clock + 8; players.forEach((p, i) => { if (p.lesson) teach(i, p.lesson); }); if (race) both("tom.ready");
}
function dispatch(intent: Intent) {
  run = null;
  if (intent === "quick" && !preset) rules(QUICK);
  const away = intent === "prix" ? !nextLeg || !isOn(level, nextLeg) : ground(intent) !== level.id || (level.route && set.route !== level.route);
  if (away && intent !== "rider0" && intent !== "rider1") {
    const next = new URL(location.href);
    next.searchParams.set("enter",intent);
    next.searchParams.set("from",String(Date.now()));
    next.searchParams.delete("leg");
    if (intent === "prix" && nextLeg) next.searchParams.set("leg", nextLeg.track);
    if (set.track === "real") next.searchParams.set("route",set.route);
    if (set.track === "real" && intent === "ride") next.searchParams.set("start",set.realStart ?? "cabin");
    else next.searchParams.delete("start");
    next.searchParams.delete("then");
    if (intent === "school" && bound) {
      next.searchParams.set("then", typeof bound === "string" ? bound : "prix");
      if (typeof bound !== "string") next.searchParams.set("leg", bound.track);
    }
    location.replace(next);
    return;
  }
  if (intent === "prix") { if (nextLeg) { run = newRun(nextLeg); go("race"); } }
  else if (visiting) { const v = visiting; visiting = null; if (v.initial && prix.open(v.seat).includes(v.initial)) { set.riders[v.seat].sled = v.initial; save(saved); } if (set.players === 2) pair(null, toCup, false, toCup, v); else build(v.seat, toCup, toCup, false, v.initial); }
  else if (intent === "rider0" || intent === "rider1") { if (set.players === 2) pair(null, backToPlay, set.horses && !isStunt(set.track)); else build(intent === "rider1" ? 1 : 0, home); }
  else if (intent === "quick") start("race");
  else go(intent);
}
function lobby(page?: Page) {
  rules(null); bound = null; run = visiting = null; clear(); mode = "menu"; if (rings) rings.group.visible = false;
  controls.playing = false; calves.group.visible = false;
  sim.startRide([]);
  showMenu(dispatch, page);
}
function home() { controls.leave(); lobby(); }
function toMenu(page: Page, focus: string) {
  const pads = controls.kinds.includes("pad"); controls.leave(); lobby(page);
  document.body.classList.toggle("padded", pads); ui.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
}
function backToPlay() { toMenu("play", "#go-race"); }
function toCup() { toMenu("prix", "#prix-start"); }
/** Puts a song on, or the score for "", and remembers it. */
function station(id: string) { set.radio = id; save(saved); audio.tune(id); radioMoved(); }
/** The song's name, for a few seconds. */
function announce() { ui.querySelector(".tune")?.remove(); const e = nowPlaying(set.radio); ui.append(e); setTimeout(() => e.remove(), 5000); }
function wake() { audio.volume(set.sound, set.music); audio.start(); }
function deskKeys(i: number) {
  const kind = controls.kinds[i];
  if (kind === "touch") return "";
  if (kind === "pad") return xbox(controls.padOf(i)) ? "[A] Select [B] Close" : "[Cross] Select [Circle] Close";
  return controls.half(i) ? "[Arrows] Move [Period (.)] Select [Slash (/)] Close" : "[WASD] Move [E] Select [Space] Close";
}
function huntingFor(p: Player): Hunting | undefined {
  if (mode !== "ride" || !town?.stops) return;
  return { ...town.stops, sled: () => p.borrowed?.sled ?? p.sled, guide: to => guideTrip(p, to) };
}

function guideTrip(p: Player, to: TrailGoal) {
  p.destination = undefined;
  p.trip = to;
}

function tagged(i: number, species: Species) {
  const p = players[i];
  logbook.save();
  if (!p) return;
  guideTrip(p, "harvest");
  p.hitUntil = clock + .25;
  audio.cue("pickup", .65, pan(i));
  say(i, `${GAME[species].name} tagged · ${p.zoom > .4 ? "Lower the scope and follow the marker" : "Walk over to field dress"}`, "warm");
}

function fieldWork(p: Player, i: number) {
  if (!town?.stops || p.borrowed || tom.helping(p.sled)) return;
  const pack = logbook.packs[i], work = fieldAction(pack, p.walker, p.sled, !p.rig.horse);
  if (!work) return;
  return { text: work.text, act: () => {
    if (!work.take()) return;
    const loaded = pack.pantry?.hunt?.step === "loaded";
    if (loaded) {
      p.load ??= cargo(p.rig);
      p.load.visible = true;
    }
    logbook.save();
    guideTrip(p, loaded ? "butcher" : "sled");
    audio.cue("pickup", .65, pan(i));
    say(i, loaded ? "Loaded · Park outside Wade’s in Hahns Peak Village" :
      p.rig.horse ? "Dressed · Switch to a snowmobile to haul it" : "Dressed · Take it to your own snowmobile", "warm");
  } };
}

function openVisit(i: number, service: Service, here: () => boolean, fridge?: string) {
  const p = players[i], w = p.walker;
  if (sheet || riderPanels[i] || !here()) return;
  const pack = logbook.packs[i];
  let previous = pack.pantry?.hunt;
  const present = () => players[i] === p && mode === "ride" && w.onFoot && here();
  const delivery = () => !!town?.stops && !p.borrowed && !p.rig.horse && !tom.helping(p.sled) && atButcher(p.sled, town.stops);
  const stove = service.kind === "fire" && w.upstairs ? {
    lit: () => cabin.stove,
    toggle: () => { cabin.stove = !cabin.stove; audio.cue(cabin.stove ? "ignite" : "damp"); },
  } : undefined;
  if (i === 0) offer = null;
  p.service = { kind: service.kind, fridge };
  audio.cue("click");
  riderPanels[i] = visitPanel({
    seat: i, name: p.sled.name, color: `#${p.sled.color.toString(16).padStart(6, "0")}`,
    service, realistic: !!town?.stops, pack, meal: w.meal, stove, present, delivery,
    kind: () => controls.kinds[i], hint: () => deskKeys(i), bind: pane => controls.pane(i, pane),
    guide: to => guideTrip(p, to),
    changed: () => {
      const current = pack.pantry?.hunt;
      if (previous !== current) {
        if (previous?.step === "loaded" && !current) {
          if (p.load) p.load.visible = false;
          guideTrip(p, "cabin");
        } else {
          p.destination = undefined;
          p.trip = nextStop(pack, w);
        }
        previous = current;
      }
      logbook.save();
      audio.cue("pickup", .45, pan(i));
    },
    warm: () => {
      p.visor = 0;
      p.warmUntil = clock + 90;
      audio.cue("ignite", .5, pan(i));
      say(i, "Warmed up · Clear visor for 90 seconds", "warm");
    },
    closed: () => { p.service = undefined; riderPanels[i] = null; },
  }, p.hud.root);
}

function openCounter(i: number, counter: "store" | "diner") {
  if (sheet || riderPanels[i]) return;
  const p = players[i];
  bankScores();
  audio.cue("click");
  if (i === 0) offer = null;
  riderPanels[i] = counterPanel({
    seat: i, name: p.sled.name, color: `#${p.sled.color.toString(16).padStart(6, "0")}`,
    counter, pack: logbook.packs[i], meal: p.walker.meal,
    kind: () => controls.kinds[i], hint: () => deskKeys(i),
    bind: pane => controls.pane(i, pane), closed: () => { riderPanels[i] = null; },
    sold: rod => {
      logbook.save();
      if (rod !== undefined) online?.bought(i, rod);
      audio.cue("pickup", .5, pan(i));
    },
  }, p.hud.root);
}
function shop(p: Player, i: number) {
  if (sheet || !outpost) return; bankScores(); const own = p.borrowed?.sled ?? p.sled, pack = logbook.packs[i];
  const no = set.horses ? "The mechanic works on snowmobiles, not on horses." : own.dead > 0 || own.buried || tom.helping(own) || outpost.counter(own) > 14 ? "Bring your own snowmobile to the workshop for this." : "";
  shut(); audio.cue("click"); ui.querySelector(".tune")?.remove(); p.served = true; paused = true; controls.playing = false; controls.clear(); audio.pause(true);
  sheet = shopSheet({ who: own.name, pack, model: own.model, no, sold: () => { own.tuned = !set.horses && !!pack.tuned?.includes(own.model); logbook.save(); }, close: resume });
  ui.append(sheet); sheet.querySelector<HTMLElement>("button:enabled")?.focus();
}
function resume() { sheet?.remove(); sheet = null; paused = false; audio.pause(false); audio.cue("resume", .55); controls.clear(); controls.playing = true; (document.activeElement as HTMLElement | null)?.blur(); }
function readBoard(i: number) {
  if (live()) return openMap(i, "jobs"); if (sheet) return; bankScores(); shut(); audio.cue("click"); ui.querySelector(".tune")?.remove(); paused = true; controls.playing = false; controls.clear(); audio.pause(true);
  sheet = jobSheet(logbook, set, resume); ui.append(sheet); sheet.querySelector<HTMLElement>("button:enabled")?.focus();
}
function live() { return players.length === 2 && controls.playing; }
function shut() { for (const p of riderPanels) p?.close(); }
function openMap(i?: number, first?: MapPage) {
  if (!live() && riderPanels[0]) return riderPanels[0].close();
  if (i === undefined || !live()) return chart();
  const p = players[i], at = document.activeElement; audio.cue("click");
  if (at instanceof HTMLElement && p.hud.root.contains(at)) at.blur();
  if (riderPanels[i]) return riderPanels[i].close();
  riderPanels[i] = riderPanel({
    seat: i, name: p.sled.name, color: `#${p.sled.color.toString(16).padStart(6, "0")}`, map, viewOnly: mode === "pvp", first,
    real: !!level.route, guide: mode === "ride" ? p : undefined,
    hunting: huntingFor(p),
    bag: { book: logbook, set, photo, carried, online }, at: () => p.walker.onFoot ? p.walker : p.sled,
    kind: () => controls.kinds[i], bind: pane => controls.pane(i, pane), closed: () => { riderPanels[i] = null; },
    hint: page => {
      if (controls.kinds[i] === "touch") return "";
      if (controls.kinds[i] === "pad") {
        const box = xbox(controls.padOf(i)), [select, turn, close] = box ? ["[A]", "[X]", "[B]"] : ["[Cross]", "[Square]", "[Circle]"];
        return page === "map" ? `${mapKeys(box, mode === "ride")} ${select} Select ${turn} Inventory ${close} Close` : `${select} Select ${turn} Map [R] Scroll ${close} Close`;
      }
      return controls.half(i) ? "[Arrows] Move [Period (.)] Select [Slash (/)] Close" : "[WASD] Move [E] Select [Space] Close";
    },
  }, p.hud.root);
}
/** Unfold the big map over the ride, or fold it up again. */
function chart(trigger?: HTMLElement) {
  if (atlas) { atlas.querySelector<HTMLElement>(".back")?.click(); return; }
  ui.querySelector<HTMLElement>(".logbook .back")?.click();
  if (duo || ui.querySelector("#board") || (mode === "menu" && !ui.querySelector(".home") && !sheet)) return;
  const back = trigger ?? document.activeElement, riding = controls.playing, wasPaused = paused;
  const origin = document.createComment("map");
  const whole = mode === "menu" ? postcards.whole : map.whole;
  if (mode!=="menu") map.full(players.length ? undefined : [], undefined, undefined, []);
  whole.replaceWith(origin);
  const close = () => {
    ui.querySelector<HTMLElement>(".logbook .back")?.click();
    dispose();
    whole.style.removeProperty("width"); whole.style.removeProperty("height");
    origin.replaceWith(whole);
    atlas?.remove(); atlas = null;
    paused = wasPaused; controls.playing = riding; controls.clear();
    if (riding) audio.pause(false);
    else if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    if (sheet && players.length) map.full();
    sheet?.dispatchEvent(new Event("refresh"));
    audio.cue("click");
  };
  const exit = el("button", { class: "back main", id: "close-map", click: close }, "Close map");
  function drawer(id: string, label: string, body: HTMLElement) {
    const back = el("button", { class: "back", click: () => {
      shade.remove();
      button.focus({ preventScroll: true });
    } }, "Back to map");
    const card = el("section", { class: "sheet map-drawer", role: "dialog", "aria-label": label, "aria-modal": "true" },
      el("div", { class: "map-heading" }, back, el("strong", {}, label)), body);
    const shade = el("div", { class: "map-shade", click: e => { if (e.target === shade) back.click(); } }, card);
    const button = el("button", { id, "aria-haspopup": "dialog", click: () => {
      atlas?.append(shade);
      (body.querySelector("button") ?? back).focus();
    } }, label);
    return button;
  }
  const tabs = journals();
  tabs.querySelectorAll("button").forEach(b => b.id = "map-" + b.id);
  tabs.id = "map-journal-list";
  const books = drawer("map-journals", "Journals", tabs);
  const preview = mode === "menu";
  const course = preview ? (ui.querySelector('.home[data-page="prix"]') && nextLeg ? courseOf(nextLeg) : set.track === "real" ? realistic(set.route) : levelOf(set.track)) : level;
  const real = !!course.route;
  let areas: ReturnType<typeof huntMap> | undefined;
  const onMap = mode === "ride" && players.length === 1 ? players[0] : undefined;
  const at = () => players[0].walker.onFoot ? players[0].walker : players[0].sled;
  const { paper, frame, ruler, larger, smaller, fit, find, pinTools, zoom, show, pad, dispose } = mapPaper(whole,
    () => preview ? postcards.bounds : map.bounds, "map-", {
      trails: real, riders: mode === "ride" ? players : [], from: !preview && players.length === 1 ? at : undefined,
      zoomed: k => areas?.zoomed(k),
    });
  const stops = real ? destinations("map-", show, onMap, onMap ? at : undefined) : undefined;
  const hunting = onMap && huntingFor(onMap);
  if (stops && hunting) areas = huntMap({
    id: "map-", hunting, group: stops.group, pack: () => logbook.packs[0], at, whole,
    bounds: () => map.bounds, chart: { paper, zoom, show },
    layer: active => map.full(undefined, undefined, undefined, [], active),
  });
  const region = (name: string, x: number, z: number, k: number) => el("button", { click: () => {
    atlas?.querySelector<HTMLElement>(".map-drawer .back")?.click();
    show(x, z, k);
  } }, name);
  const key = course.route ? drawer("map-key", "Map key", el("div", { class: "map-key-card" },
    el("div", {}, el("i", { class: "course-key" }), ROUTES[course.route]),
    el("div", {}, el("i", { class: "trail-key" }), "Game trail"),
    el("div", {}, el("i", { class: "road-key" }), "Road"),
    el("div", {}, el("i", { class: "lift-key" }), "Chairlift"),
    ...trailKeys("label"),
    region("Lake & cabin", 1200, -1380, 3.5), region("Hahns Peak", 3600, -4810, 4),
    el("small", {}, "Resort and summit trails added for play."))) : null;
  atlas = el("div", { id: "map-screen", class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": "Map" },
    el("div", { class: "map-tools" }, exit, el("span", { class: "map-course" }, course.name), el("span", { class: "map-north", "aria-label": "North is up" }, "↑ N"), ruler, key, books),
    frame,
    el("div", { class: "map-nav" },
      el("div", { class: "map-zoom", role: "group", "aria-label": "Map view" }, smaller, fit, larger, find), pinTools),
    stops?.group ?? null,
    ...[false, true].map(box => el("span", { class: `map-pad ${box ? "xb" : "ps"}` }, ...rich("pad", mapKeys(box, !!pinTools)))));
  paused = true; controls.playing = false; controls.clear(); controls.chartOpen({ root: atlas, ...pad }); if (riding) audio.pause(true);
  ui.append(atlas);
  if (onMap && real && find) find.click();
  else zoom(1);
  exit.focus({ preventScroll: true }); audio.cue("click");
}
function pause() {
  const top = ui.querySelector<HTMLElement>("#board .back, .logbook .back");
  if (top) return top.click();
  if (atlas) {
    const action = atlas.querySelector<HTMLElement>(".map-drawer .back") ??
      (atlas.querySelector(".placing") ? atlas.querySelector<HTMLElement>("#map-unpin") : atlas.querySelector<HTMLElement>('#map-hunt[aria-expanded="true"]'));
    if (action) { action.click(); return; }
    return chart();
  }
  if (mode === "menu") return ui.querySelector<HTMLElement>(".home .back")?.click();
  if (duo) return;
  if (mode === "cabin" || mode === "build") return home();
  if (paused) return resume();
  if (sheet) return;
  shut(); audio.cue("pause", .6); map.full(); ui.querySelector(".tune")?.remove(); paused = true; controls.playing = false; audio.pause(true);
  sheet = pauseSheet(set, { track: level.id, journals, chart, map: map.whole, kinds, device: () => controls.device(), changed: () => { arm(); save(saved); audio.cue("click"); layout(); }, resume, duelXbox: mode === "pvp" ? i => xbox(controls.padOf(i)) : undefined, restart: mode === "pvp" ? () => start("pvp") : mode === "race" || mode === "school" ? () => start(mode === "school" ? "school" : sim.course ? "rings" : "race") : parkStart ? () => start("ski") : null, end: sim.unfinished ? () => { resume(); sim.end(); finish(); } : null, menu: home, radio: station, volume: () => { audio.volume(set.sound, set.music); save(saved); } }); ui.append(sheet); sheet.querySelector<HTMLElement>("#resume")?.focus();
}


/** The cabin on its own: turn it, open it, take it to pieces, build it again. */
function visit() {
  const name = el("p", {}), slider = el("input", { type: "range", min: 0, max: cabin.steps + 1, step: 0.01, value: cabin.steps + 1, "aria-label": "Building step" }) as HTMLInputElement; let run = 0;
  const tell = () => { const n = Math.min(cabin.steps, Math.ceil(cabin.step)), c = [...cabin.chapters].reverse().find(q => q[0] <= n); name.textContent = cabin.step > cabin.steps ? `Complete. ${kit.head.items.length} pieces, ${cabin.steps} steps.` : `Step ${n} of ${cabin.steps}. ${c?.[1] ?? ""}`; };
  const toggle = (text: string, get: () => boolean, act: () => void, cue: Cue) => { const b = el("button", { "aria-pressed": String(get()) }, text); b.addEventListener("click", () => { act(); audio.cue(cue === "door" && !get() ? "close" : cue === "ignite" && !get() ? "damp" : cue === "apart" && !get() ? "build" : cue); b.setAttribute("aria-pressed", String(get())); }); return b; };
  slider.addEventListener("input", () => { cancelAnimationFrame(run); const was = Math.floor(cabin.step); cabin.step = +slider.value; if (Math.floor(cabin.step) !== was) audio.cue("brick", 0.6); tell(); });
  const build = el("button", { click: () => { cancelAnimationFrame(run); cabin.step = 0; cabin.explode(0); let t = performance.now(); const go = (n: number) => { const was = Math.floor(cabin.step); cabin.step = Math.min(cabin.steps + 1, cabin.step + ((n - t) / 1000) * 4.2); t = n; slider.value = String(cabin.step); if (Math.floor(cabin.step) !== was) audio.cue("brick", 0.5); tell(); if (mode === "cabin" && cabin.step < cabin.steps + 1) run = requestAnimationFrame(go); }; run = requestAnimationFrame(go); } }, "Build it");
  const work: HTMLElement = el("button", { click: () => { audio.cue("click"); const board: HTMLElement = jobSheet(logbook, set, () => { board.remove(); work.focus({ preventScroll: true }); audio.cue("click"); }); ui.append(board); board.querySelector<HTMLElement>("button")?.focus(); } }, "Cabin jobs");
  tell(); ui.append(el("section", { class: "cabin" }, el("h2", {}, "The cabin"), el("div", { class: "row" }, toggle("Front door", () => cabin.wantOpen === 1, () => (cabin.wantOpen = cabin.wantOpen ? 0 : 1), "door"), toggle("Lights", () => cabin.lit, () => (cabin.lit = !cabin.lit), "lights"), toggle("Stove", () => cabin.stove, () => (cabin.stove = !cabin.stove), "ignite"), toggle("Pull apart", () => cabin.exploding === 1, () => cabin.explode(cabin.exploding ? 0 : 1), "apart")), el("div", { class: "row" }, build, el("button", { class: "main", click: () => { start("ride", "local"); players.forEach((p, i) => { p.sled.parked = true; p.walker.put(-15 - i * 2.2, -8, Math.PI / 2); }); cabin.wantOpen = 1; } }, "Walk inside"), work, el("button", { class: "back", click: home }, "Menu")), slider, name, el("p", {}, "Drag to turn it. Scroll to move closer.")));
}
canvas.style.touchAction = "none"; canvas.addEventListener("pointerdown", e => { orbit.drag = mode === "cabin" || mode === "build"; orbit.x = e.clientX; orbit.y = e.clientY; const x = e.clientX / innerWidth, y = 1 - e.clientY / innerHeight; orbit.seat = duo ? Math.max(0, rects().findIndex(([l, b, w, h]) => x >= l && x < l + w && y >= b && y < b + h)) : 0; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener("pointerup", () => (orbit.drag = false)); canvas.addEventListener("pointercancel", () => (orbit.drag = false));
canvas.addEventListener("pointermove", e => { if (!orbit.drag) return; const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y; orbit.x = e.clientX; orbit.y = e.clientY; if (mode === "build") { booths[orbit.seat].face += dx * 0.01; return; } orbit.yaw -= dx * 0.006; orbit.pitch = clamp(orbit.pitch + dy * 0.005, 0.03, 1.3); }); canvas.addEventListener("wheel", e => { if (mode === "cabin") { e.preventDefault(); orbit.far = clamp(orbit.far * Math.exp(e.deltaY * 0.0012), 19, 130); } }, { passive: false });

function getOff(p: Player, i: number) { const s = p.sled; s.parked = true; s.vx = s.vz = 0; s.throttle = 0; p.walker.put(...dismount(s, cabin.y), s.yaw, s.y); audio.cue("stop", 0.65, pan(i)); audio.cue("dismount", 0.4, pan(i)); }
function getOn(p: Player, i: number) { p.walker.leave(); p.sled.parked = false; p.chase.reset(); audio.cue("mount", 0.65, pan(i)); audio.cue("start", 0.55, pan(i)); }
const quick = () => preset === QUICK && mode === "race", jumps = world.track.jumps.map(j => j * STEP);
/** What the use key would do for somebody standing here. */
function nearby(p: Player, i: number): { text: string; act: () => void } | null {
  if (mode === "pvp") return swap(p, i);
  const open = (service: Service, here: () => boolean, fridge?: string) => openVisit(i, service, here, fridge);
  if (town && p.walker.sheltered)
    return town.seated(i) ? town.home(i, p.walker, open) : town.room(i, p.walker, open);
  if (quick() && p.sled.run.goal.closed) return p.sled.done || p.sled.dead > 0 || p.sled.buried || tom.helping(p.sled) ? null : { text: "Try again", act: () => queueMicrotask(() => { if (players[i] === p) start("race"); }) };
  if (clock < p.shaken || rangers.helping(i)) return null; const bout = wild.bout(i); if (bout) return { text: `Wrestle ${bout.beast.name}`, act: () => grapple(p, i, bout.beast) };
  const w = p.walker, ride = mode === "ride", job = ride && !p.borrowed ? hunt.offer(i, whoIs(p)) : null; if (hunt.carries(i)) return job;
  if (p.zoom > 0.4) { if (p.arms?.active === "rifle") return null; const t = p.seen; if (t?.type === "horse") return logbook.packs[i].breeds?.[t.breed] ? null : { text: `Mark the ${HORSE_NAMES[t.breed]}`, act: () => spotHorse(i, t.breed) }; if (t?.type === "legend") return { text: logbook.packs[i].jobs?.legends?.includes(t.who) ? "Take a new picture" : "Take a picture", act: () => { if (!p.flash) p.shot = { legend: t.who }; } }; return t && !birds.marked[i].has(t.bird.kind) ? { text: "Mark the bird", act: () => spot(i, t.bird) } : t && wantsPhoto(logbook.packs[i], KINDS[t.bird.kind].id) ? { text: "Take a picture", act: () => snap(i, t.bird) } : null; }
  const bare = ride && !w.indoors ? birds.near(i, w.onFoot ? w.x : p.sled.x, w.onFoot ? w.y : p.sled.y, w.onFoot ? w.z : p.sled.z, w.onFoot ? w.facing : p.sled.yaw) : null, bird = bare ? { text: "Mark the bird", act: () => spot(i, bare) } : null;
  if (!w.onFoot) { if (job) return job; if (mode !== "ride" || p.sled.parked || p.sled.buried || p.sled.dead > 0) return null; /* A bird from the saddle only on the move: standing still, the key gets you off. */ if (speedOf(p.sled) > 5 || p.sled.flight) return bird; if (p.borrowed) { const { v, sled } = p.borrowed; return p.sled.grounded ? { text: "Get off", act: () => alight(p, i, v, sled) } : null; } if (outpost && !p.served && outpost.counter(p.sled) < 6.5 && !tom.helping(p.sled)) return { text: "Visit the workshop", act: () => shop(p, i) }; return { text: "Get off", act: () => getOff(p, i) }; }
  const up = w.y - cabin.y, d = (x: number, z: number) => Math.hypot(w.x - x, w.z - z);
  if (job) return job;
  const pickup = p.arms?.pickup();
  if (pickup) return {
    text: pickup === "rifle" ? "Take rifle" : "Unlock sled weapons",
    act: () => {
      if (!p.arms?.collect(pickup)) return;
      if (pickup === "rifle" && town?.stops && logbook.packs[i].pantry?.hunt?.step === "tag")
        p.trip = nextStop(logbook.packs[i], w);
      logbook.save();
      audio.cue("pickup", .7, pan(i));
      say(i, pickup === "rifle" ? (live() ? "Bob’s rifle · Map → Inventory" : "Bob’s rifle · Map → Journals → Inventory") :
        set.horses ? "Guns and missiles unlocked for your snowmobile" : "Sled guns and missiles on · Switch off in Inventory", "warm");
    },
  };
  if (town && ride && !w.down && !w.mount && !w.flight && !w.skis && !w.flying) {
    const work = fieldWork(p, i);
    if (work) return work;
    const desk = w.inLodge && outpost?.lodge?.counter(w.x, w.z);
    if (desk) return { text: desk === "store" ? "Shop for supplies" : "Order food", act: () => openCounter(i, desk) };
    const home = town.home(i, w, open);
    if (home || w.inLodge) return home;
    const door = w.open && town.doors.near(w.x, w.z);
    const own = !tom.helping(p.sled) && Math.abs(w.y - p.sled.y) < 3 ? d(p.sled.x, p.sled.z) : Infinity;
    if (door && d(door.x, door.z) <= own) return {
      text: "Enter " + door.name,
      act: () => {
        if (!town || !w.open || town.doors.near(w.x, w.z) !== door) return;
        p.zoom = 0; p.spy = false; p.seen = null; p.gaze.clear();
        p.descent?.reset(); p.arms?.show(undefined, false);
        town.enter(i, w, door, set.riders[i].look);
        if (!w.sheltered) return;
        p.triple = new Triple();
        p.walking = {x: 0, z: 0};
        audio.cue("door", .65, pan(i));
        p.hud.set("lap", door.name);
      },
    };
  }
  const lift = ride && w.open && !w.flying && !w.down && w.speed < 5 ? lifts?.near(w.x,w.z) : null;
  if (lifts && lift != null) return {text:lifts.loading[lift].text, act:() => {
    p.descent?.reset(); p.spy = false; p.zoom = 0; p.gaze.clear();
    w.ski(false); w.put(w.x,w.z,w.yaw);
    p.chair = {lift,...lifts.board(lift,clock)};
    rideLift(p,i,false);
    audio.cue("mount",.55,pan(i));
  }};
  if (ride && !w.down && w.open && !w.skis && !w.flight && kitty.near(w.x,w.z) && kitty.occupied) return {
    text: "Ask driver to get out", act: () => {
      if (kitty.driver !== null) { say(kitty.driver, "Your friend wants to drive. Stop and get out to swap."); return; }
      if (kitty.ask(w.x,w.z)) audio.cue("dismount", .6, pan(i));
    }
  };
  if (ride && w.open && !w.skis && !w.flight && !w.down && kitty.canBoard(w.x, w.z)) return { text: "Drive Kitty", act: () => {
    if (kitty.board(i,w.x,w.z)) aboard(p,i);
  } };
  const work = ride && w.open && !w.skis && !w.flight && !w.flying && !w.down && !w.mount ? shifts?.near(w.x, w.z, Math.min(5, d(p.sled.x, p.sled.z))) : null; if (work) return { text: work === "all" ? "Grooming jobs" : `Groom ${work.site.name}`, act: () => openJobs(i, work === "all" ? null : work) };
  if (ride && d(eric.x, eric.z) < 4.8) return { text: "Talk to Eric Young", act: () => ask(i) }; if (ride && d(santa.x, santa.z) < 4.8) return { text: "Talk to Santa", act: () => { speak(i, hunt.step === "ask" ? "santa.hello" : hunt.step === "done" ? "santa.done" : "santa.wait"); audio.cue("click"); } };
  if (ride && outpost && d(outpost.x, outpost.z) < 4.8) return { text: "Talk to Loretta", act: () => { speak(i, set.horses || w.mount?.flies ? "loretta.horse" : "loretta.hello"); audio.cue("click"); } };
  if (ride && outpost && !w.down && !w.flight && outpost.counter(w) < Math.min(5, d(p.sled.x, p.sled.z))) return { text: "Visit the workshop", act: () => shop(p, i) };
  if (w.mount) { const h = w.mount; return w.speed < 4 && !w.flight && (h.flies || !w.flying) ? { text: `Get off ${h.name}`, act: () => { w.saddle(null); audio.cue("dismount", 0.5, pan(i)); } } : bird; } const horse = ride && !w.skis ? herd.near(w.x, w.z) : null; if (horse) return { text: `Ride ${horse.name}`, act: () => { w.saddle(horse); discover(i, { track: level.id, name: "Horse", x: horse.x, z: horse.z }); audio.cue("snort", 0.8, pan(i)); audio.cue("mount", 0.4, pan(i)); } };
  const beast = ride && w.open && !w.skis && !w.flying && !tom.helping(p.sled) ? wild.near(w.x, w.z) : null;
  if (beast && d(beast.x, beast.z) < d(p.sled.x, p.sled.z)) return beast.state.kind === "released" ? { text: `Ride ${beast.name}`, act: () => climb(p, i, beast) } : { text: `Wrestle ${beast.name}`, act: () => grapple(p, i, beast) };
  const idle = ride && w.open && !w.skis && !w.flying && !w.flight && !w.down && !tom.helping(p.sled) ? fleet.near(w.x, w.y, w.z) : null;
  if (idle && idle.d < d(p.sled.x, p.sled.z)) return { text: `Drive ${idle.v.kind}`, act: () => borrow(p, i, idle.v) };
  if (!tom.helping(p.sled) && d(p.sled.x, p.sled.z) < 4.6 && Math.abs(w.y - p.sled.y) < 3) return { text: "Ride", act: () => getOn(p, i) };
  if (ride && up > 3 && up < 8 && d(BOARD.x, BOARD.z) < Math.min(BOARD.near, d(CHAIRS[0], PORCH_Z))) return { text: "Read the job board", act: () => readBoard(i) };
  if (up > 3 && up < 8 && CHAIRS.some(x => d(x, PORCH_Z) < 2.7)) return { text: "Say hello to Bob and Dody", act: () => { speak(i, `${any(PORCH)}.hello`); audio.cue("pickup", 0.4); } };
  if (d(tom.spot.x, tom.spot.z) < 4.5) return { text: "Ask Tom Collins for a tip", act: () => { speak(i, "tom.tip"); audio.cue("click"); } };
  if (up > 3 && up < 8) { if (d(2.8, 2) < 3.2) return { text: cabin.stove ? "Damp the stove" : "Light the stove", act: () => { cabin.stove = !cabin.stove; audio.cue(cabin.stove ? "ignite" : "damp"); } }; }
  if (d(8.8, -9.6) < 4) return { text: "Switch the lights", act: () => { cabin.lit = !cabin.lit; audio.cue("lights"); } };
  return bird ?? (ride ? outdoors(p, i) : null);
}
/** This player, as the tree sees them. */
const whoIs = (p: Player): Who => { const w = p.walker, { sled: s, rig } = p.borrowed ?? p, { at } = rig, me = p.borrowed ? p.sled : w; return { x: me.x, y: me.y, z: me.z, yaw: w.yaw, free: w.onFoot && !w.skis && !w.mount && p.zoom < 0.4 && !rangers.helping(s.human), riding: !w.onFoot && !p.borrowed, indoors: w.upstairs, speed: w.onFoot ? w.speed : speedOf(s), sled: { x: at.x, y: at.y, z: at.z, yaw: rig.yaw, lost: s.dead > 0 || s.buried } }; };
function spot(i: number, b: Bird) {
  if (!birds.mark(i, b)) return;
  const name = KINDS[b.kind].name, n = birds.marked[i].size, all = n === KINDS.length, p = players[i];
  discover(i, { track: level.id, name, x: b.x, z: b.z });
  p.sled.score += 500;
  if (p.hint?.kind === b.kind) p.hint = null;
  say(i, `${name}. ${n} of ${KINDS.length}`, "warm");
  later(0, () => audio.cue(callOf(b), 1, pan(i)));
  audio.cue(all ? "complete" : "pickup", all ? 0.8 : 0.5, pan(i));
  later(2.2, () => speak(i, all ? "eric.all" : "eric.spot"));
}
/** Looks again first: the herd has moved since the button was offered. */
function spotHorse(i: number, breed: Breed) {
  const p = players[i], pack = logbook.packs[i]; p.seen = sighted(p); const horse = claim(pack, breed, p.seen, level.id); if (!horse) return;
  logbook.save(); discover(i, { track: level.id, name: "Horse", x: horse.x, z: horse.z });
  const n = breedCount(pack), all = n === BREEDS.length;
  say(i, `${HORSE_NAMES[breed]}. ${n} of ${BREEDS.length}`, "warm");
  audio.cue("snort", 0.5, pan(i)); audio.cue(all ? "complete" : "pickup", all ? 0.8 : 0.5, pan(i));
}
function snap(i: number, b: Bird) {
  const { id, name } = KINDS[b.kind]; if (!tally(i, { kind: "photo", bird: id })) return;
  players[i].shot = { bird: id }; say(i, `${name}. Picture ${logbook.packs[i].jobs?.photos?.length} of 5`, "warm"); audio.cue("click", 1, pan(i));
}
function snapLegend(i: number, who: Legend, picture: () => string | null) {
  const p = players[i], pack = logbook.packs[i], shot = shootLegend(pack, i, who, canSpy(p) && p.zoom > 0.4 ? sighted(p) : null, picture);
  if ("missed" in shot) { say(i, shot.missed, "warm"); return audio.cue("bump", 0.4, pan(i)); }
  audio.cue("click", 1, pan(i)); say(i, payday(i, shot.paid) ? `${LEGENDS[who]}! Picture ${pack.jobs?.legends?.length} of ${WHO.length}` : `${LEGENDS[who]}. New picture saved`, "warm");
}
/** Eric Young knows where the birds are. Every third time he has some other work for you. */
function ask(i: number) {
  const p = players[i], q = p.walker, bird = birds.missing(i, q.x, q.z); audio.cue("click"); greeted = true; if (!asked++) { speak(i, "eric.work.1"); return relay(4, [() => speak(i, "eric.how")]); }
  const jobs = [hunt.step === "ask" ? "eric.work.2" : "", "eric.work.3", calves.found < calves.spots.length ? "eric.work.4" : ""].filter(Boolean); if (!bird || asked % 3 === 0) { const job = jobs[Math.floor(asked / (bird ? 3 : 1)) % jobs.length]; if (job === "eric.work.2") starred = clock + 100; return speak(i, job); }
  speak(i, `eric.hint.${KINDS[bird.kind].id}`); p.hint = bird; p.hintEnd = clock + Math.max(90, Math.hypot(bird.x - q.x, bird.z - q.z) / 8);
}
/** The tree has news: who says what, and what it looks and sounds like. */
hunt.news = (n, i) => {
  const p = players[i], q = p.walker, cue = (c: Cue, v = 0.7) => audio.cue(c, v, pan(i)), dust = (k: number, x: number, y: number, z: number, wide: number, up: number) => { for (let j = 0; j < k; j++) fx.puff(x + (Math.random() - 0.5) * wide, y + Math.random(), z + (Math.random() - 0.5) * wide, (Math.random() - 0.5) * 5, Math.random() * up, (Math.random() - 0.5) * 5, 0.8, 0.9, 0, 0.6); }, { x, z } = hunt.target, y = height(world, x, z);
  if (n === "picked") {
    p.destination = undefined;
    cue("pickup");
    if (level.route && Math.hypot(q.x - x, q.z - z) < 10) say(i, "Tree chosen · Saw at the trunk", "warm");
    else { speak(i, "santa.pick"); if (level.route) say(i, "Follow the marker west to Tree fork", "warm"); }
  } else if (n === "near") speak(i, "tom.saw");
  else if (n === "pull") { cue("branch", 0.4); fx.puff(x, y + 0.5, z, (Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3, 0.95, 0.75, 0.4, 0.35); }
  else if (n === "timber") { cue("smash", 0.5); cue("branch", 0.9); both("tom.timber"); p.admire = clock + 3; later(1.1, () => { cue("land", 0.8); dust(30, x, y, z, 7, 5); }); }
  else if (n === "strapped") { p.destination = undefined; cue("hook", 0.8); speak(i, "tom.haul"); } else if (n === "spilled") { cue("branch", 0.8); speak(i, "tom.spill"); } else if (n === "home") speak(i, "tom.door");
  else if (n === "lifted") { cue("mount", 0.5); both("bob.tree"); } else if (n === "up") { cue("land", 0.5); cabin.tree = [CORNER.x, CORNER.z, 1.9]; both("dody.tree"); }
  else if (n === "hung") { cue("brick", 0.8); cue("pickup", 0.35); const k = hunt.hung; if (k === 6) both("dody.trim.1"); if (k === 10) both("bob.trim.1"); if (k === 14) both("marge.tree"); if (k === 18) both("otis.tree"); } else if (n === "full") { cue("brick", 0.8); both("dody.star"); relay(3, [() => { if (hunt.step === "trim") both("dot.tree"); }]); }
  else { cue("complete", 1); cue("lights", 0.8); cabin.lit = true; for (const o of players) { o.sled.score += 5000; if (o.walker.upstairs) o.admire = clock + 9; } players.forEach((_, k) => say(k, "The perfect Christmas tree", "warm")); fx.bricks(q.x, q.y + 2.4, q.z, 0, 6, 0, 24, [0xffc233, 0xc4161f, 0x2c7a3f, 0xf4f6fa], 5); relay(3.5, ["dody.trim.2", "bob.trim.2", "santa.done", "marge.merry", "otis.merry", "dot.merry"].map(l => () => both(l))); }
};
/** Binoculars: hold L2, or press the look button to take them out and put them away. */
const canSpy = (p: Player) => p.arms?.active !== "rifle" && !p.chair && mode === "ride" && p.walker.onFoot && !p.walker.skis && !p.walker.flight && !p.walker.indoors && !hunt.carries(p.sled.human) && !wild.bout(p.sled.human) && !rangers.helping(p.sled.human);
const sight = optics({ world, birds, herds, legends, blocked: (a, b) => blocked(a, b), solids: () => sim.solids, storm: () => stage.storm });
const sighted = (p: Player) => { const c = Math.cos(p.aim.pitch); return sight(p.walker.eyes(look), dir.set(Math.sin(p.aim.yaw) * c, Math.sin(p.aim.pitch), -Math.cos(p.aim.yaw) * c)); };
function glasses(p: Player, i: number, h: Hands, dt: number) {
  const w = p.walker, tap = h.look && !p.looked; p.looked = h.look; if (!canSpy(p)) { p.spy = false; p.zoom = 0; p.seen = null; return; } h.look = false; if (tap) p.spy = !p.spy; const on = p.spy || h.glass; if (!on && p.zoom === 0) return;
  if (on && p.zoom === 0) { p.aim.yaw = w.facing; p.aim.pitch = 0.08; const b = birds.near(i, w.x, w.y, w.z, w.facing); if (b) birds.point(w.eyes(look), b, p.aim); } p.zoom = clamp(p.zoom + (on ? dt : -dt) * 3.2, 0, 1); if (!on) { p.seen = null; if (p.zoom === 0) w.face(p.aim.yaw); return; }
  const rate = turnRate(p.zoom, !!p.seen) * dt; p.aim.yaw += clamp(h.steer + h.aimX, -1, 1) * rate; p.aim.pitch = clamp(p.aim.pitch + clamp(h.throttle - h.brake + h.ahead + h.aimY, -1, 1) * rate * 0.8, -0.9, 1.25); p.seen = sighted(p); w.face(p.aim.yaw); h.throttle = h.brake = h.steer = h.ahead = 0; h.boost = h.drift = h.toss = false;
}
/** Where the star points for this player: a bird Eric spoke of, the pumps when the tank is low, or the Christmas tree. */
function star(p: Player, i: number): Goal | null {
  if (p.chair || p.walker.sheltered || rangers.helping(i)) return null;
  const lane = kitty.driver === i ? shifts?.goal(kitty) : null; if (lane) return lane;
  if (p.descent?.target) {
    const {x,z} = p.descent.target;
    return {x,z,y:height(world,x,z)+3, text:p.descent.finish ? "Park finish" : "Rabbit Ears", close:20};
  }
  if (p.destination) p.trip = undefined;
  if (p.trip && town?.stops && !hunt.carries(i)) {
    const q = p.walker.onFoot ? p.walker : p.sled;
    const goal = travel(p.trip, town.stops, logbook.packs[i], p.borrowed?.sled ?? p.sled);
    if (!goal || Math.hypot(q.x - goal.x, q.z - goal.z) <= goal.close) p.trip = undefined;
    else return { ...goal, y: height(world, goal.x, goal.z) + 3 };
  }
  if (p.destination && !hunt.carries(i)) {
    const q = p.walker.onFoot ? p.walker : p.sled, { name, x, z } = STOPS[p.destination];
    const close = p.destination === "cabin" ? 32 : p.destination === "fork" ? 45 : 12;
    if (Math.hypot(q.x - x, q.z - z) > close) return { text: name, x, z, y: height(world,x,z) + 9, close };
    p.destination = undefined;
  }
  if (lifts && !hunt.carries(i) && !p.walker.flight && !p.sled.flight) {
    const q = p.walker.onFoot ? p.walker : p.sled;
    for (const stop of lifts.loading) {
      if (Math.abs(stop.z-q.z)<165 && (stop.x-q.x)**2+(stop.z-q.z)**2 < 165**2) return stop;
    }
  }
  if (p.hint && !p.hint.away && clock < p.hintEnd) return { text: "Eric's bird", x: p.hint.x, y: p.hint.y + 2, z: p.hint.z, close: 30 }; p.hint = null; if (outpost && needsGas() && p.tank.left < LOW) return outpost.nearestGas(p.sled); return hunt.step === "ask" && clock > starred ? null : hunt.goal(i, whoIs(p)); }
/** Everything in the free ride that lives without being asked. */
function wander(dt: number) {
  for (const { walker } of players) walker.meal.seconds = Math.max(0, walker.meal.seconds - dt);
  const feet = players.map(p => (p.walker.onFoot ? p.walker : p.sled)); eric.update(dt, clock, feet); santa.update(dt, clock, feet); herd.update(dt, clock); birds.update(dt, clock, feet); herds.update(dt, feet); for (const s of herds.sights.splice(0)) { say(s.human, s.breed && !logbook.packs[s.human].breeds?.[s.breed] ? "Wild horses. Use your binoculars" : s.text); if (s.guide) discover(s.human, { track: level.id, name: s.guide, x: s.x, z: s.z }); } for (const { bird: b, loud: v } of birds.calls) { /* From the side it is on. */ const i = feet.reduce((m, q, k) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(feet[m].x - b.x, feet[m].z - b.z) ? k : m), 0), q = feet[i], w = players[i].walker; if (!sheet && !w.indoors) audio.cue(callOf(b), v, players.length === 2 ? pan(i) : Math.sin(Math.atan2(b.x - q.x, q.z - b.z) - (w.onFoot ? w.facing : players[i].sled.yaw)) * 0.6); } hunt.update(dt, clock, players.map(whoIs));
  if (!greeted) { const i = players.findIndex(p => p.walker.onFoot && Math.hypot(p.walker.x - eric.x, p.walker.z - eric.z) < 13); if (i >= 0) { greeted = true; speak(i, "eric.hello"); } } const now = soon.filter(s => s.at <= clock); if (now.length) { soon = soon.filter(s => s.at > clock); for (const s of now) s.run(); }
}

/** Gas: what each sled burns, the pumps, and what Tom Collins and Loretta say about it. */
const GAS: Record<GasNews, string> = { low: "tom.gas.low", out: "tom.gas.out", full: "loretta.full" };
function fuel(dt: number) {
  if (!outpost) return;
  outpost.lodge?.update(dt, clock);
  outpost.update(dt, clock, players.map(p => (p.walker.onFoot ? p.walker : p.sled)));
  steam += dt; if (steam > 0.2 && loud(outpost.mug, 160) > 0.15) { steam = 0; const { x, y, z } = outpost.mug; fx.puff(x, y, z, 0.3 + Math.random() * 0.5, 1.6 + Math.random(), 0.2, 0.7, 2.6, 0, 0.45); }
  players.forEach((p, i) => {
    if (p.served && speedOf(p.sled) > 5) p.served = false;
    const s = p.sled, w = p.walker, q = w.onFoot ? w : s, d = Math.hypot(q.x - outpost.x, q.z - outpost.z); if (d > 120) p.guest = false; else if (d < 40 && !p.guest) { p.guest = true; speak(i, set.horses || w.mount?.flies ? "loretta.horse" : "loretta.hello"); }
    if (!needsGas() || p.borrowed || s.dead > 0 || tom.helping(s)) return; /* Flying is free. */ const v = s.parked || s.flight ? 0 : speedOf(s), pump = !s.flight && outpost.reaches(s) && v < 4; if (s.parked && !pump) return; const was = p.tank.filling, news = p.tank.step(dt, v * dt, s.mode > 0, pump); if (p.tank.filling && !was) audio.cue("click", 0.7, pan(i));
    if (level.route) {
      const gap = Math.hypot(s.x - MILL_GAS.x, s.z - MILL_GAS.z);
      if (gap > 140) p.byPump = false;
      else if (gap < 75 && !p.byPump && p.tank.left < .95) {
        p.byPump = true;
        say(i, "Mill Creek · Stop by the red pump to refill", "warm");
      }
    }
    if (!news) return;
    const gas = outpost.nearestGas(s);
    if (gas.station === "slo" || news === "out") speak(i, GAS[news]);
    else if (news === "low") say(i, "Low fuel · Gas at Mill Creek");
    audio.cue(news === "full" ? "charged" : news === "low" ? "warning" : "whoosh", 0.6, pan(i)); if (news === "full") say(i, "Full tank", "warm");
  });
}

const pan = (i: number) => (players.length === 2 ? ((i === 1) !== set.swap ? 0.45 : -0.45) : 0), loud = (e: { x: number; z: number }, far = 130) => { let d = 1e9; for (const p of players) { const q = p.walker.onFoot ? p.walker : p.sled; d = Math.min(d, Math.hypot(q.x - e.x, q.z - e.z)); } return mode === "menu" || sheet ? 0 : clamp(1.15 - d / far, 0, 1); };
for (const site of camps) site.camp.onSound = cue => {
  if (mode !== "ride") return;
  const volume = loud(site);
  if (volume > 0) audio.cue(cue, volume * (cue === "reel" ? 0.35 : 0.75));
};

let match: Match | null = null, practice: Practice | null = null, fighters: (Fighter | null)[] | null = null; const tracers = new Tracers(), blocked = obstacles(world, cabin); stage.scene.add(tracers.mesh);
const STILL = { throttle: 0, brake: 0, steer: 0, ahead: 0, aimX: 0, aimY: 0, boost: false, drift: false, use: false, wing: false, scope: false, fire: false, missile: false, reset: false };
function square() {
  match = new Match(blocked); players.forEach((p, i) => { p.missile = armSled(p.rig).missile; armWalker(p.walker.mesh, set.riders[i].look, p.sled.color); p.walker.strafing = true; settle(i, openers()[i]); });
}
function settle(i: number, { x, z, yaw }: Zone) {
  const p = players[i], s = p.sled; p.walker.leave(); s.parked = false; sim.put(s, x, z, yaw); Object.assign(s, { charge: 1, heat: 0, snowed: 0 });
  p.zoom = p.visor = p.flash = 0; p.gaze.clear(); p.triple = new Triple(); p.rig.keep(); p.chase.reset(); controls.disarm(i);
}
function down(i: number) {
  const p = players[i], w = p.walker, s = p.sled; if (w.onFoot) { const { x, z, facing } = w; w.leave(); sim.put(s, x, z, facing); p.rig.keep(); p.chase.reset(); controls.ignoreHeldTriggers(i); }
  s.parked = false; s.safe = 0; sim.wreck(s); p.zoom = 0; p.gaze.clear();
}
function stepDuel(p: Player, i: number, h: Hands, dt: number) {
  const s = p.sled, out = match?.seats[i].phase === "respawning"; if (out) s.dead = Math.max(s.dead, 0.5); if (out || match?.phase !== "active") Object.assign(h, STILL);
  if (h.reset) recall(p, i); aim(p, i, h, dt); flying(i, p, h); controls.hum(i, p.walker.onFoot ? 0 : strain(s));
  if (s.buried) sim.dig(s, dt); else if (s.stuck > 2.2) { sim.recover(s, true); p.rig.keep(); p.chase.reset(); }
}
function aim(p: Player, i: number, h: Hands, dt: number) {
  if (!p.walker.onFoot) { p.zoom = 0; return; }
  p.zoom = clamp(p.zoom + (h.scope ? dt : -dt) * 3.2, 0, 1); point(p.aim, h.aimX, h.aimY, p.zoom, !!match?.seats[i].locked, dt);
  p.walker.face(p.aim.yaw); p.gaze.yaw = h.aimX = h.aimY = 0; p.gaze.pitch = p.aim.pitch; if (h.scope) h.boost = h.drift = h.wing = false;
}
function recall(p: Player, i: number) {
  const s = p.sled, w = p.walker; if (match?.phase !== "active" || match.seats[i].phase !== "alive" || !w.onFoot || !s.parked || s.dead > 0) return;
  const others = [...crowded(s, w), ...players.filter(q => q !== p && q.walker.onFoot).map(q => ({ x: q.walker.x, z: q.walker.z, r: 1 }))], chest = { x: w.x, y: w.y + 1.1, z: w.z };
  const at = beside({ x: w.x, z: w.z, yaw: p.aim.yaw }, (x, z) => { const y = height(world, x, z); return !Cabin.near(x, z) && Math.abs(y - w.y) < 2.5 && roomy(x, z, others) && blocked(chest, { x, y: y + 1.1, z }) > 1; });
  if (!at) return say(i, "No room for your sled. Move to open snow or ice");
  const puff = () => { for (let k = 0; k < 14; k++) fx.puff(s.x + (Math.random() - 0.5) * 4, s.y + Math.random() * 2, s.z + (Math.random() - 0.5) * 4, 0, 3, 0, 1, 1, 0, 0.6); }, { damage } = s;
  puff(); sim.put(s, at.x, at.z, at.yaw); s.damage = damage; p.rig.keep(); puff(); audio.cue("whoosh", 0.4, pan(i));
}
function swap(p: Player, i: number): { text: string; act: () => void } | null {
  const s = p.sled, w = p.walker; if (match?.phase !== "active" || match.seats[i].phase !== "alive" || s.dead > 0) return null;
  if (w.onFoot) return p.zoom === 0 && Math.hypot(w.x - s.x, w.z - s.z) < 4.6 && Math.abs(w.y - s.y) < 3 ? { text: "Ride", act: () => { getOn(p, i); p.gaze.clear(); controls.ignoreHeldTriggers(i); } } : null;
  return !s.flight && !s.buried && s.grounded && speedOf(s) <= 5 ? { text: "Get off", act: () => { p.aim.yaw = s.yaw + p.gaze.yaw; p.aim.pitch = p.gaze.pitch; p.gaze.clear(); getOff(p, i); w.face(p.aim.yaw); p.learn = clock + 9; controls.ignoreHeldTriggers(i); } } : null;
}
function fighter(i: number, h: Hands): Fighter {
  const p = players[i], w = p.walker, s = p.sled, on = w.onFoot, scoped = on && p.zoom > 0.4; let { yaw, pitch } = p.aim;
  if (!on) { stage.views[i].cam.getWorldDirection(dir); yaw = Math.atan2(dir.x, -dir.z); pitch = p.gaze.pitch + s.pitch; }
  const c = Math.cos(pitch), body = { aim: { x: Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c }, fire: h.fire, missile: h.missile };
  return on ? { ...body, at: { x: w.x, y: w.y + 0.95, z: w.z }, gun: { x: w.x, y: w.eyes(look).y, z: w.z }, v: { x: p.walking.x, y: 0, z: p.walking.z }, r: 1.05, stance: scoped ? "scope" : "foot", down: false }
    : { ...body, at: { x: s.x, y: s.y + 1.2, z: s.z }, gun: { x: s.x, y: s.y + 1.5 * p.rig.size, z: s.z }, v: { x: s.vx, y: s.vy, z: s.vz }, r: (s.flight ? 3 : 2.4) * p.rig.size, stance: s.flight ? "air" : "sled", down: s.dead > 0 };
}
function shotEffect(e: ShotEvent) {
  switch (e.kind) {
    case "fire": case "launch": {
      const f = fighters?.[e.by]; if (!f) return;
      const { gun, aim, v, stance } = f, missile = e.kind === "launch", rifle = stance === "foot" || stance === "scope"; fx.puff(gun.x + aim.x * 2.5, gun.y + aim.y * 2.5, gun.z + aim.z * 2.5, v.x, v.y, v.z, missile ? 1 : 0.4, missile ? 0.6 : 0.12, missile ? 1 : 2, 0.8); audio.cue(missile ? "whoosh" : rifle ? "smash" : "brick", missile ? 0.8 : rifle ? 0.45 : 0.3, pan(e.by)); break; }
    case "spark": for (let k = 0; k < 3; k++) fx.puff(e.at.x, e.at.y, e.at.z, (Math.random() - 0.5) * 6, 2 + Math.random() * 3, (Math.random() - 0.5) * 6, 0.3, 0.3, k ? 0 : 2, 0.8); break;
    case "boom": fx.burst(e.at.x, e.at.y, e.at.z, 3, loud(e.at)); audio.cue("wreck", loud(e.at) * 0.6); break;
  }
}
function shotTrails(shots: readonly Shot[]) {
  for (const s of shots) if (s.kind === "missile") fx.puff(s.at.x, s.at.y, s.at.z, 0, 0.5, 0, 0.7, 0.7, 1, 0.5);
  tracers.draw(shots, players.map(p => p.sled.color));
}
function weaponFor(p: Player, i: number) {
  if (p.chair || p.line || p.borrowed || p.thrown !== undefined || p.sos || kitty.driver === i || clock < p.shaken) return;
  if (hunt.carries(i) || hunt.step === "haul" && hunt.who === i || rangers.helping(i) || wild.bout(i) || tom.helping(p.sled)) return;
  return p.arms?.available();
}
function readyWeapon(p: Player, i: number) {
  const gear = p.arms;
  if (!gear || !practice) return;
  const next = weaponFor(p, i);
  if (gear.active !== next && (gear.active === "rifle" || next === "rifle")) {
    p.spy = false; p.zoom = 0; p.seen = null; p.gaze.clear();
    p.aim.yaw = p.walker.facing; p.aim.pitch = 0;
  }
  gear.show(next, practice.missile(i) <= 0);
}
function practiceShots(range: Practice, dt: number, hands: Hands[]) {
  fighters = players.map((p, i) => {
    const active = p.arms?.active;
    return active && active === weaponFor(p, i) && !riderPanels[i] ? fighter(i, hands[i]) : null;
  });
  for (const e of range.step(dt, fighters)) shotEffect(e);
  if (range.shots.length || tracers.mesh.count) shotTrails(range.shots);
}
function fight(m: Match, dt: number, hands: Hands[]) {
  const pair: Pair<Fighter> = [fighter(0, hands[0]), fighter(1, hands[1])], name = (i: number) => players[i].sled.name;
  fighters = pair;
  for (const e of m.step(dt, pair)) switch (e.kind) {
    case "count": audio.cue("count"); players.forEach((_, i) => say(i, String(e.left), "big")); break;
    case "go": audio.cue("go"); intro = clock + 9; players.forEach((_, i) => say(i, "Fight", "big")); break;
    case "fire": case "launch": case "spark": case "boom": shotEffect(e); break;
    case "hit": { const p = players[e.seat]; players[e.by].hitUntil = clock + 0.15; audio.cue("click", 0.6, pan(e.by)); if (!e.damage) break; fx.bricks(e.at.x, e.at.y, e.at.z, 0, 4, 0, e.damage > 20 ? 8 : 2, [p.sled.color, 0xffc233], 6); p.flash = Math.max(p.flash, e.damage > 20 ? 0.3 : 0.1); p.chase.hit(e.damage > 20 ? 0.4 : 0.08); audio.cue("bump", e.damage > 20 ? 0.8 : 0.35, pan(e.seat)); break; }
    case "kill": down(e.seat); say(e.by, `Got ${name(e.seat)}`, "warm"); say(e.seat, `${name(e.by)} got you`); audio.cue("takedown", 0.8, pan(e.by)); break;
    case "respawn": settle(e.seat, e.zone); audio.cue("rebuild", 0.7, pan(e.seat)); break;
    case "win": audio.cue("finish"); say(e.by, "You win", "big warm"); say(1 - e.by, `${name(e.by)} wins`, "big"); break;
  }
  shotTrails(m.shots); players.forEach((p, i) => { if (p.missile) p.missile.visible = m.seats[i].missile <= 0; });
  if (m.phase !== "victory" || sheet || (over += dt) < 2.4) return;
  shut(); controls.playing = false; controls.clear(); sheet = duelSheet(m.seats.map((s, i) => ({ name: name(i), kills: s.kills })), m.winner, () => start("pvp"), home); ui.append(sheet); sheet.querySelector<HTMLElement>("#again")?.focus();
}
function standing(i: number, p: Player) {
  if (!match) return null; const seat = match.seats[i], foe = match.seats[1 - i], on = p.walker.onFoot, n = names(i), pad = controls.kinds[i] === "pad", box = pad && xbox(controls.padOf(i)), half = controls.half(i), act = swap(p, i), f = wings(p);
  const fire = pad ? (on ? n.go : box ? "[RB]" : "[R1]") : half ? "[O]" : "[V]", recall = pad ? n.toss : n.call, turn = pad ? "[R]" : half ? "[I] [K] [J] [L]" : "[T] [G] [F] [H]", missile = pad ? (box ? "[LB]" : "[L1]") : half ? "[P]" : "[G]";
  p.hud.duel({ hp: seat.hp / HP, kills: seat.kills, goal: KILLS, rival: players[1 - i].sled.name, theirs: foe.kills, shielded: seat.phase === "alive" && seat.shield > 0, missile: on ? "" : seat.missile > 0 ? `Missile in ${Math.ceil(seat.missile)}` : "Missile ready" }); p.hud.root.classList.toggle("aloft", !!f);
  const how = on ? `${fire} shoot · ${turn} aim · Hold ${n.look} scope · ${recall} your sled` : `${fire} guns · ${missile} missile · ${n.drift} three times to ${f ? "land" : "fly"}`, brief = clock < (on ? p.learn : intro) || match.phase === "countdown";
  if (match.phase === "victory") p.hud.prompt(""); else if (seat.phase === "respawning") p.hud.prompt(`Back in ${Math.max(1, Math.ceil(seat.wait))}`, true); else p.hud.prompt(brief ? how : act ? `${n.use}  ${act.text}` : on && p.zoom === 0 ? `${recall}  Bring your sled` : ""); return act;
}
function projectSight({ gun, aim }: Fighter, cam: THREE.PerspectiveCamera, target: Fighter | null) {
  if (target) look.set(target.at.x, target.at.y, target.at.z);
  else look.set(gun.x + aim.x * 120, gun.y + aim.y * 120, gun.z + aim.z * 120);
  look.applyMatrix4(cam.matrixWorldInverse);
  const ahead = look.z < -1;
  look.applyMatrix4(cam.projectionMatrix);
  return ahead;
}
function practiceSight(i: number, cam: THREE.PerspectiveCamera) {
  const me = fighters?.[i];
  const shown = !!me && !riderPanels[i] && !paused && projectSight(me, cam, null);
  const eligible = shown && me && animals?.aimed(i, me, blocked);
  players[i]?.hud.sight(shown ? look : null, !!eligible, shown && me?.stance === "scope", clock < players[i]?.hitUntil);
}
function sights(i: number, cam: THREE.PerspectiveCamera) {
  const p = players[i], me = fighters?.[i], foe = fighters?.[1 - i], seat = match?.seats[i], there = match?.phase !== "victory" && match?.seats[1 - i].phase === "alive" && !riderPanels[i]; players.forEach((q, k) => { q.walker.mesh.visible = q.walker.onFoot && !(k === i && q.zoom > 0) || q.thrown !== undefined; });
  if (!me || !foe || !seat) return;
  const shown = projectSight(me, cam, seat.locked ? foe : null) && seat.phase === "alive" && !me.down && match?.phase === "active";
  const lens = shown && me.stance === "scope"; p.hud.sight(shown ? look : null, seat.locked, lens, clock < p.hitUntil);
  if (!there) return p.hud.foe(null);
  const [, , wide, tall] = rects()[i], w = innerWidth * wide, h = innerHeight * tall, x = (1 + look.x) * w / 2, y = (1 - look.y) * h / 2, taken = p.hud.taken(w, h, clock);
  p.hud.foe(foeMark(foe, me.at, cam, { w, h, scoped: lens, taken: shown ? [...taken, { l: x - 26, r: x + 26, t: y - 26, b: y + 26 }] : taken }));
}
const line = (e: SimEvent) => e.crossing === undefined || e.line === undefined ? undefined : CROSSINGS[e.crossing].lines[e.line];
const banks = (i: number) => mode !== "pvp" && !players[i].lesson;
function reward(i: number, what: string, combo: number, paid: number, gain?: number) {
  say(i, `${what}${combo > 1 ? ` x${combo}` : ""}${paid && banks(i) ? `  +${paid}` : ""}`, "warm");
  players[i].hud.feat([combo > 1 ? `Combo x${combo}` : "", gain === undefined ? "" : `Boost ${gain > 0.005 ? `+${Math.round(gain * 100)}%` : "full"}, hold ${names(i).boost}`].filter(Boolean).join(" · "), clock);
}
function hear(e: SimEvent) {
  if (sheet || !players.length) return;
  const s = e.sled, horse = horsey() && !s.craft, i = s.human, p = players[i], v = i >= 0 ? 1 : loud(e) * 0.7, cue = (n: Cue, k = 1) => { if (v * k > 0.03) audio.cue(n, v * k, i >= 0 ? pan(i) : 0); };
  switch (e.name) {
    case "toss": cue("toss", 0.7); break;
    case "splat": if (loud(e) > 0.1) audio.cue("splat", loud(e) * 0.5); for (let k = 0; k < 8; k++) fx.puff(e.x, e.y + 0.3, e.z, (Math.random() - 0.5) * 7, 2 + Math.random() * 3, (Math.random() - 0.5) * 7, 0.6, 0.6, 0, 0.6); break;
    case "blast": {
      const r = e.power, near = loud(e, 90 + r * 25); /* You hear your own bomb from high up. */ if (near > 0) { audio.cue("wreck", near * 0.8); audio.cue("debris", near * 0.6); audio.cue("splat", near); }
      fx.burst(e.x,e.y,e.z,r,near);
      for (const q of players) { const d = Math.hypot(q.sled.x - e.x, q.sled.y - e.y, q.sled.z - e.z); if (!q.walker.onFoot && d < r * 3) { q.chase.hit(0.8 * (1 - d / (r * 3))); q.flash = Math.max(q.flash, 0.4 * (1 - d / (r * 3))); } } break;
    }
    case "snowed": { splat(p, 0.7); cue("splat"); fx.bricks(e.x, e.y + 1.4, e.z, s.vx * 0.7, 6, s.vz * 0.7, 10, [0xf4f8ff, 0xdfe9f8], 6); for (let k = 0; k < 26; k++) fx.puff(e.x, e.y + 1.4, e.z, s.vx * 0.5 + (Math.random() - 0.5) * 13, Math.random() * 6, s.vz * 0.5 + (Math.random() - 0.5) * 13, 1, 0.9, 0, 0.7); const by = e.by?.human ?? -1; if (p) { p.chase.hit(0.5); say(i, `${e.by?.name} got you`); if (rival(e.by)) chat(`${rival(e.by)}.got`, s); } if (by >= 0) { say(by, `Got ${s.name}`, "warm"); if (rival(s)) chat(`${rival(s)}.hit`, s); audio.cue("trick", 0.6, pan(by)); } break; }
    case "missed": if (p) { cue("warning"); say(i, "Missed it! No boost", "big"); } break;
    case "gate": if (e.wide) break; if (p && sim.course) { cue("gate"); const r = sim.course.rings[e.power - 1]; if (r.kind !== "gold") cue("pickup", 0.6); say(i, sim.course.rings.length - e.power === 5 ? "Five to go" : r.kind === "blue" ? "Whoosh" : "", "warm"); for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; fx.bricks(e.x - r.nz * Math.cos(a) * r.r * 0.7, e.y + Math.sin(a) * r.r * 0.7, e.z + r.nx * Math.cos(a) * r.r * 0.7, s.vx * 0.9, 3, s.vz * 0.9, 1, [0xffc233, 0xf2f4f7], 6); } } else if (p) { cue("gate", 0.8); const t = world.track, k = t.gates[(e.power - 1) % t.gates.length]; for (const q of [-1, 1]) { const w = gateHalf(t, k) * q; fx.bricks(t.x[k] - t.tz[k] * w, t.y[k] + 6, t.z[k] + t.tx[k] * w, 0, 5, 0, 6, [0xffc233, 0xf2f4f7], 6); } } break;
    case "boost": if (!p || horse) cue("boost", 0.8); if (horse) sparkle(fx, e.x, e.y, e.z, 26, 9, s.vx * 0.8, s.vz * 0.8); if (p) { p.flash = 0.18; } break;
    case "overdrive": if (!p || horse) cue("overdrive"); if (horse) sparkle(fx, e.x, e.y, e.z, 60, 18, s.vx * 0.85, s.vz * 0.85); if (p) { p.flash = 0.3; say(i, "Overdrive", "warm"); remark(i, "tom.over", 25); } break;
    case "warning": if (p) { cue("warning", 0.7); remark(i, "tom.hot", 25); } break;
    case "pad": cue("whoosh"); if (p) p.flash = 0.2; break;
    case "powerup": if (!e.item) break; powerups.burst(e.item, e, s, fx); if (p) { cue("pickup", 0.5); p.flash = Math.max(p.flash, 0.15); say(i, PICKED[e.item], "warm"); } break;
    case "sonic": cue("sonic"); if (p) say(i, "500 mph · Sonic boom", "warm"); for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; fx.puff(e.x + Math.sin(a) * 2, e.y + 0.4, e.z + Math.cos(a) * 2, s.vx * 0.9 + Math.sin(a) * 22, 2 + Math.random() * 3, s.vz * 0.9 + Math.cos(a) * 22, 0.8, 0.9, 0, 0.5); } break;
    case "smash": splat(p, 0.3 * e.power); cue("smash", clamp(e.power, 0.4, 1)); if (p && e.power > 0.5) controls.rumble(i, e.power * 0.7, 0.3, 160); p?.chase.hit(0.35 * e.power); if (e.tree !== undefined && e.tree >= 0) { cue("branch", .6); const leafy = world.trees.kind[e.tree] === 1; fx.bricks(e.x, e.y + 1, e.z, s.vx * 0.55, 6, s.vz * 0.55, leafy ? 14 : 26, leafy ? [0xe8e4da, 0x3c3a3a, 0xb9b1a4, 0xeaf0f8] : [0x1f5c3a, 0x17492f, 0xeaf0f8, 0x5b3a26], 10); for (let k = 0; k < 10; k++) fx.puff(e.x, e.y + 2 + k * 0.6, e.z, s.vx * 0.3 + Math.sin(k * 2) * 4, 2, s.vz * 0.3 + Math.cos(k * 2) * 4, 1.4, 1, 0, 0.4); } break;
    case "wreck":
      if (e.blast && p) p.thrown = s.dead;
      cue("wreck"); if (horse) sparkle(fx, e.x, e.y, e.z, 120, 24, s.vx * 0.4, s.vz * 0.4); else fx.bricks(e.x, e.y + 1, e.z, s.vx * 0.6, 9, s.vz * 0.6, 60, [s.color, s.color, 0x1b1d22, 0x8b929b, 0xf4f6fa], 13); for (let k = 0; k < 22; k++) fx.puff(e.x, e.y + 1, e.z, s.vx * 0.3 + (Math.random() - 0.5) * 16, Math.random() * 9, s.vz * 0.3 + (Math.random() - 0.5) * 16, k % 2 ? 1.2 : 0.3, k % 2 ? 1.4 : 0.8, k % 2 ? 1 : 2, 0.7); if (p) { const beast = wild.who(e.x, e.z); p.flash = 0.7; p.chase.hit(1.2); if (match?.seats[i].phase === "respawning") break; if (mode !== "pvp" && !p.lesson) mishaps[i].crash(); controls.rumble(i, 1, 1, 520); say(i, beast ? `The ${beast} did not even blink` : horse ? "Poof" : "Brick by brick"); if (Math.hypot(e.x, e.z) < 90) chat(`${any(PORCH)}.crash`, s); else if (mishaps[i].due && remark(i, "tom.wreck")) mishaps[i].spoke(); } else if (rival(s)) chat(`${rival(s)}.crash`, s); break;
    case "rebuild":
      cue("rebuild"); p?.chase.reset();
      if (p?.thrown !== undefined) {
        p.thrown = undefined; p.walker.mesh.visible = false;
        if (!sim.course) fetch(i);
      }
      break;
    case "takedown": if (match) break; cue("takedown"); if (p) { say(i, "Takedown", "warm"); if (players.length === 1 && s.power.gold <= 0) slowFor = 0.7; remark(i, "tom.takedown"); } break;
    case "trick": cue("trick"); if (p) reward(i, e.what ?? "Trick", e.power, e.paid ?? 0, e.gain); break;
    case "landed": if (!p || !banks(i)) break; p.hud.feat(`${e.paid ? `Perfect landing +${e.paid}` : "Landed, nose straight earns +500"}${e.power > 1 ? ` · ${e.power} in a row` : ""}`, clock); break;
    case "goal": if (p && e.power) cue("complete", 0.6); break;
    case "land": if (p && e.bad) say(i, "Missed the landing"); if (s.surface !== "ice") splat(p, (s.surface === "snow" ? 0.55 : 0.25) * e.power); cue(s.surface === "ice" ? "ice.land" : "land", clamp(e.power, 0.25, 1)); p?.chase.hit(e.power * 0.45); for (let k = 0; k < 16; k++) fx.puff(e.x, e.y + 0.3, e.z, s.vx * 0.4 + Math.sin(k * 0.8) * 8, 2.5 + e.power * 3, s.vz * 0.4 + Math.cos(k * 0.8) * 8, 0.8, 0.8, 0, 0.45); break;
    case "bump": cue("bump", clamp(e.power, 0.2, 1)); if (horse) { sparkle(fx, e.x, e.y, e.z, 12, 7, s.vx * 0.5, s.vz * 0.5); if (p) { if (e.power > 0.5) controls.rumble(i, e.power * 0.6, 0.4, 130); p.chase.hit(e.power * 0.4); } break; } if (p && e.power > 0.5) controls.rumble(i, e.power * 0.6, 0.4, 130); p?.chase.hit(e.power * 0.4); fx.bricks(e.x, e.y + 1, e.z, s.vx * 0.5, 4, s.vz * 0.5, 4, [s.color], 7); break;
    case "buried": splat(p, 1); cue("splat"); if (p) { p.flash = 0.4; p.chase.hit(1); controls.rumble(i, 1, 0.6, 400); say(i, "Buried!"); if (mode !== "pvp" && !p.lesson) { mishaps[i].crash(); comfort(i, "tom.buried"); } } for (let k = 0; k < 50; k++) fx.puff(e.x, e.y + 0.5, e.z, (Math.random() - 0.5) * 20, 3 + Math.random() * 9, (Math.random() - 0.5) * 20, 1.5, 1.2, 0, 0.7); fx.bricks(e.x, e.y + 1, e.z, s.vx * 0.5, 7, s.vz * 0.5, 16, [0xf4f8ff, 0xdce7f7], 8); break;
    case "cleared": cue("complete", 0.7); if (p) say(i, `${line(e)?.name ?? "Canyon"} cleared! ${Math.round(e.power * MPH)} mph`, "warm"); break;
    case "short": case "long": cue("splat"); if (p) { p.flash = 0.3; p.chase.hit(1); controls.rumble(i, 1, 0.6, 400); say(i, !e.power ? "Take a ramp" : e.wide ? "Wide of the shelf" : e.rough ? "Rough landing" : `Too ${e.name === "short" ? "slow" : "fast"} · ${Math.round(e.power * MPH)} mph`); } if (e.name === "long") for (let k = 0; k < 50; k++) fx.puff(e.x, e.y + 0.5, e.z, s.vx * 0.3 + (Math.random() - 0.5) * 20, 3 + Math.random() * 9, s.vz * 0.3 + (Math.random() - 0.5) * 20, 1.5, 1.2, 0, 0.7); break;
    case "retry": cue("whoosh", 0.8); if (p) { p.rig.keep(); p.chase.reset(); const l = line(e); say(i, l ? `Go again · ${l.name} · ${l.low} to ${l.high} mph` : "Go again", "warm"); } break;
    case "dug": cue("whoosh", 0.8); if (p) { p.rig.keep(); say(i, "Free!", "warm"); if (tom.homing(s)) { /* He has more to say when you are back on the trail. */ } else if (p.lesson) { p.lesson.towed(); teach(i, p.lesson); } else comfort(i, "tom.off"); } for (let k = 0; k < 34; k++) fx.puff(e.x, e.y + 0.5, e.z, (Math.random() - 0.5) * 15, 3 + Math.random() * 7, (Math.random() - 0.5) * 15, 1.3, 1, 0, 0.6); break;
    case "lap": cue(s.laps === sim.laps - 1 ? "last" : "lap"); if (p) say(i, s.laps === sim.laps - 1 ? `Last lap  ${lapTime(e.power)}` : lapTime(e.power)); if (p && s.laps === sim.laps - 1) speak(i, "tom.last"); break;
    case "finish": cue("finish"); if (p) say(i, `${nth(e.power)} place`, "big warm"); break;
  }
}

function weaponHint(i: number, onFoot: boolean) {
  const touch = controls.kinds[i] === "touch", pad = controls.kinds[i] === "pad", half = controls.half(i), box = pad && xbox(controls.padOf(i));
  const fire = half ? "[O]" : "[V]";
  if (onFoot) {
    if (touch) return "Rifle · Aim with left thumb";
    const n = names(i), aim = pad ? "[R]" : half ? "[I] [K] [J] [L]" : "[Y] [B] [T] [U]";
    return `${pad ? n.go : fire} Shoot · ${n.look} Scope\n${aim} Aim`;
  }
  const reload = Math.ceil(practice?.missile(i) ?? 0);
  const guns = touch ? "Guns" : (pad ? box ? "[RB]" : "[R1]" : fire) + " Guns";
  const launch = touch ? "" : (pad ? box ? "[LB]" : "[L1]" : half ? "[P]" : "[G]") + " ";
  return guns + " · " + launch + (reload ? `Missile in ${reload}s` : "Missile ready");
}
function readouts(i: number, p: Player) {
  const s = p.sled, w = p.walker, on = w.onFoot; p.hud.gas(needsGas() && !p.borrowed ? p.tank.left : null, p.tank.filling, p.tank.left < LOW);
  if (mode === "pvp") return standing(i, p);
  if (mode === "race") { p.hud.set("lap", s.done ? "Finished" : sim.course ? `Ring ${s.ring + 1} of ${sim.course.rings.length}` : level.route ? `${ROUTES[level.route]} · ${Math.max(0,(world.track.length-s.along)/1000).toFixed(1)} km` : `Lap ${clamp(s.laps + 1, 1, sim.laps)} of ${sim.laps}`); p.hud.set("time", lapTime(s.done || sim.time)); p.hud.goal(s.run.goal, p.goalBest); }
  else if (p.lesson) p.hud.set("lap", p.lesson.over ? "Ride school, all done" : `Ride school, ${p.lesson.at + 1} of ${STEPS.length}`);
  else if (on && w.skis) {
    const t = w.tricks;
    p.hud.set("lap", w.down > 0 ? "Wipeout" : w.sliding || (w.flying ? t.name || "Air" : t.pressing ? (t.pressing > 0 ? "Nose press" : "Tail press") : t.switched ? "Switch" : "Freestyle"));
    const timer = p.descent?.target ? lapTime(p.descent.elapsed(clock)) : "";
    p.hud.set("time", [timer, t.line || (t.total ? t.total.toLocaleString("en-US")+" trick pts" : "")].filter(Boolean).join(" · "));
  }
  else { p.hud.set("lap", p.arms?.active ? weaponHint(i, on) : `Baby moose ${calves.found} of ${calves.spots.length}\nBirds ${birds.marked[i].size} of ${KINDS.length}`); p.hud.set("time", (!on && lanterns.hudText(i)) || (s.best ? `Best lap ${lapTime(s.best)}` : "")); }
  if (on && w.meal.seconds > 0 && !w.skis && !w.mount) p.hud.set("time", `Run boost · ${Math.ceil(w.meal.seconds)} s`);
  const note = mode === "ride" && town?.stops && !w.indoors && !w.skis && !w.mount && !p.borrowed
    ? fieldNote(logbook.packs[i], on ? w : s, on, p.arms?.active === "rifle", !p.rig.horse) : undefined;
  const warm = Math.max(0, Math.ceil((p.warmUntil ?? 0) - clock));
  if (note) p.hud.set("lap", p.arms?.active && p.zoom < .4 ? note + "\n" + weaponHint(i, on) : note);
  if (warm > 0 && !w.skis && !(on && w.meal.seconds > 0)) p.hud.set("time", `Warm · ${warm} s`);
  if (w.sheltered && town) {
    const act = nearby(p, i), stay = town.visits.get(i);
    const seat = !stay || !!stay.seat;
    p.hud.gas(null, false, false);
    p.hud.set("lap", stay?.door.name ?? (w.upstairs ? "Bob’s cabin" : "SLO Outpost"));
    if (seat) p.hud.set("time", "Seated");
    else if (!warm && !w.meal.seconds) p.hud.set("time", "Walk up to people and furniture");
    p.hud.dig(null);
    p.hud.glass(null, "");
    if (!i) offer = act ? { text: act.text, does: "use" } : null;
    p.hud.prompt(act ? `${names(i).use}  ${act.text}` : "Walk up to a person, table or door");
    return act;
  }
  const n = names(i), act = nearby(p, i), kind = controls.kinds[i], busy = tom.helping(s), left = fetched(s), ask = !!p.lesson?.ask; p.hud.dig(s.buried && !on ? s.dug : null, kind, n.use, `${kind === "touch" ? "Tap" : "Press"} it again and again${tom.roped(s) ? ", Tom Collins is pulling" : ""}`, "Dig!");
  const bout = wild.bout(i); if (bout) p.hud.dig(bout.done, kind, n.use, `${kind === "touch" ? "Tap" : "Press"} it again and again · ${Math.ceil(bout.left)}`, "Wrestle!");
  const job = mode === "ride" && !bout && !(s.buried && !on) ? hunt.bar(i, whoIs(p)) : null, spying = p.zoom > 0.4 && p.arms?.active !== "rifle"; w.focus = w.onFoot && (job || clock < p.admire) ? hunt.heart : p.arms?.display() ?? null; if (job) p.hud.dig(job.far, kind, n.use, job.text, act?.text ?? ""); p.hud.glass(spying ? (!p.seen ? "" : p.seen.type === "horse" ? HORSE_NAMES[p.seen.breed] : p.seen.type === "legend" ? LEGENDS[p.seen.who] : birds.marked[i].has(p.seen.bird.kind) ? KINDS[p.seen.bird.kind].name : "A bird!") : null, spying ? KINDS.map((k, j) => `${birds.marked[i].has(j) ? "✓" : "–"} ${k.name}`).join("\n") + `\nWild horses ${breedCount(logbook.packs[i])} of ${BREEDS.length}\nLegends ${logbook.packs[i].jobs?.legends?.length ?? 0} of ${WHO.length}` : "");
  const hint = kind === "touch" ? {go:"Push",drift:"Jump",boost:"Tuck",toss:"Skis off",brake:"Brake"} : n;
  const skis = !on || busy || spying || p.arms?.active || hunt.carries(i) ? "" : w.skis
    ? (w.flying && clock < p.learn + 12 ? `Steer to spin · Forward or back to flip · ${kind === "touch" ? "Grab" : n.boost} to grab`
      : clock < p.learn ? `${hint.go} Push · ${hint.boost} Tuck · ${hint.brake} Slow · ${hint.drift} Jump`
      : w.speed < 2 ? `${hint.toss}  Take off skis` : "") : w.open ? `${kind === "touch" ? "Skis" : n.toss}  Put on skis` : "";
  const todo = bout ? "" : [act && !job && !(w.skis && w.speed > 5) ? `${n.use}  ${act.text}` : "", skis, canSpy(p) && !job ? (spying ? (act ? "" : `${on && kind === "pad" ? "[R]" : controls.half(i) ? "[↑] [↓] [←] [→]" : "[W] [A] [S] [D]"} to look around, ${n.look} to put them away`) : `${n.look}  Binoculars`) : "", strayed(p) && !spying && !job && !(act && kind === "touch") && !hunt.carries(i) && !(w.skis && w.speed > 5) ? `${n.call}  Call your sled` : ""].filter(Boolean).join(ACTION_GAP);
  const f = wings(p); p.hud.root.classList.toggle("aloft", !!f); const move = kind === "touch" ? "left thumb" : kind === "pad" ? "[L]" : controls.half(i) ? "[↑] [↓] [←] [→]" : "[W] [A] [S] [D]", sky = !f ? "" : clock < p.air ? `${move} to fly${kind === "touch" || kind === "pad" ? ", back to climb" : `, ${controls.half(i) ? "[↓]" : "[S]"} to climb`}, hold ${kind === "pad" ? n.go : kind === "touch" ? "Power" : controls.half(i) ? "[J]" : "[X]"} for speed, ${n.boost} to boost, ${kind === "touch" ? "Trick" : n.drift} while you steer to roll or loop` : sim.course ? "" : `${act ? `${n.use}  ${act.text}     ` : ""}${n.drift} three times to land`;
  const how = on && w.skis ? skis : spying ? todo : on ? `${kind === "pad" ? "[L]" : controls.half(i) ? "[↑] [↓] [←] [→]" : "[W] [A] [S] [D]"} to ${w.mount ? "ride" : "walk"}, ${n.drift} to jump, ${n.boost} to run` : `${n.go} to go, ${n.boost} to boost, ${n.toss} to throw a snowball${mode === "ride" && !p.borrowed ? `, ${n.drift} three times to fly` : ""}`;
  if (i === 0) offer = s.buried ? { text: "Dig!", does: "use" } : busy ? null : ask ? { text: "Call Tom Collins", does: "reset" } : act ? { text: act.text, does: "use" } : strayed(p) && !spying && !hunt.carries(i) ? { text: "Call your sled", does: "reset" } : null;
  const spot = sim.canyon && !s.done && s.dead <= 0 && s.fell <= 0 && sim.phase === "run" ? locate(s.x, s.z) : null, advice = spot && coach(spot, s.line, speedOf(s) * MPH, kind === "touch");
  if (quick() && s.run.goal.closed) p.judged ??= sim.time;
  const tip = quick() && !busy && !s.buried && s.dead <= 0 && !s.done ? quickTip(s, s.run.goal, n, kind, sim.time - (p.judged ?? sim.time), jumps) : "";
  if (left < Infinity) p.hud.prompt(`Off the trail. Tom Collins brings you back in ${Math.max(1, Math.ceil(left))}`, true); else if (advice) p.hud.prompt(advice.text, advice.warn, kind === "touch"); else if (tip) p.hud.prompt(tip + (act && kind !== "touch" ? `\n${todo}` : ""), false, kind === "touch"); else p.hud.prompt(busy || s.buried ? "" : f ? sky : ask ? `${n.call}  Call Tom Collins for a tow` : clock < intro && !p.lesson && !p.arms?.active && !(on && act) ? how : todo); return act;
}

const states: (EngineState | null)[] = [null, null], look = new THREE.Vector3(), dir = new THREE.Vector3();
let slowFrames = 0;
/** Fewer pixels when frames are slow, more when there is room. Learns 60/120 Hz and restores sharpness if the browser caps frame rate. */
function tune(ms: number) {
  const out = tuner.step(ms, stage.scale, Math.min(devicePixelRatio, 1.5));
  if (!out) return;
  stage.scale = out.scale; stage.detail = out.detail; slowFrames = tuner.drops;
}

function tick(now: number) {
  requestAnimationFrame(tick); const raw = now - last; last = now; advance(Math.min(raw / 1000, 0.1)); if (!paused && mode !== "menu") tune(raw);
}
function advance(real: number) {
  const had = using; using = kinds();
  if (using.join() !== had.join()) {
    players.forEach((p, i) => {
      p.hud.kind = using[i];
      if (p.lesson && !p.lesson.over) { p.lesson.names = names(i); p.hud.tell(p.lesson.text, clock, true); }
    });
    if (players.length && had.filter(k => k === "pad").length > using.filter(k => k === "pad").length) {
      if (atlas) chart();
      if (!paused && controls.playing) pause();
    }
  }
  if (practice) players.forEach(readyWeapon);
  const first = players[0], foot = first?.walker;
  const call = !!first && strayed(first) && !first.line && kitty.driver !== 0 && !hunt.carries(0) && first.zoom < .4 && offer?.does === "use" && !wild.bout(0);
  touch.root.classList.toggle("chair",!!first?.chair);
  const showTouch = controls.playing && !riderPanels[0] && players.length === 1 && controls.kinds[0] === "touch";
  touch.show(showTouch, foot?.onFoot, offer, foot?.onFoot && foot.open && !first?.chair && !hunt.carries(0) && !wild.bout(0) && !rangers.helping(0) && !(players[0].zoom > 0.4) ? foot.skis : null, players[0] && canSpy(players[0]) ? players[0].zoom > 0.4 : null, !!players[0] && !!wings(players[0]), kitty.driver === 0, call, !!first?.line, !!foot?.flying, first?.arms?.active, showTouch && first ? flightCue(first, 0) : null); controls.pollStart(); controls.menus(real); duo?.tick();
  if (atlas || (mode === "menu" && !pose) || ui.querySelector(".logbook")) return;
  if (paused) return draw(0);
  slowFor -= real; slow += ((slowFor > 0 ? 0.3 : 1) - slow) * damp(slowFor > 0 ? 18 : 5, real); const dt = real * slow; clock += dt; acc += dt; lifts?.update(clock);
  const hands: Hands[] = players.map((p, i) => kitty.driver === i ? controls.read(i, real, "ride", false, Infinity) : controls.read(i, real, wings(p) ? "fly" : p.walker.onFoot ? "foot" : "ride", canSpy(p) || (mode === "pvp" && p.walker.onFoot), wings(p) ? Infinity : p.walker.onFoot || p.lesson?.ask ? 0 : speedOf(p.sled) < 3 && sim.phase !== "grid" ? 0.5 : Infinity, p.arms?.active)), riding = hands.map((h, i) => (players[i].walker.onFoot ? null : h));
  hands.forEach((h, i) => { const p = players[i]; if (mode === "pvp") return stepDuel(p, i, h, dt); if (rangers.helping(i)) { p.held = h.toss; p.looked = h.look; controls.hum(i, 0); return; } if (p.chair || p.line || kitty.driver === i) return; p.walker.dual = using[i] === "pad";
    if (p.walker.sheltered || p.service) {
      p.held = h.toss; p.looked = h.look; p.triple.press(h.wing, clock, true); controls.hum(i, 0);
      return;
    }
    if (wild.bout(i)) h.reset = h.toss = false; if (p.arms?.active === "rifle") aim(p, i, h, dt); else glasses(p, i, h, dt); flying(i, p, h); controls.hum(i, p.walker.onFoot ? 0 : strain(p.sled)); if (p.sled.buried && (h.use || h.reset)) { h.use = h.reset = false; heave(i); } if (p.tank.empty && !p.borrowed && !wings(p)) { h.throttle *= 0.1; h.boost = false; p.sled.wheelie = 0; } if (h.reset && p.walker.onFoot && !hunt.carries(i)) bring(i); if (h.reset && !p.sled.parked && !p.walker.onFoot && sim.phase !== "grid" && p.sled.dead <= 0 || p.sled.stuck > 2.2) p.sos = true; if (p.sos && (p.sled.grounded || p.sled.dead > 0 || p.sled.stuck > 2.2)) { p.sos = false; tow(i); } else if (fetched(p.sled) === 0 && p.sled.grounded) fetch(i); guidance(p, i, h, dt); });
  let n = 0; while (acc >= DT && n++ < 14) { acc -= DT; ice.sync(); if (mode === "school" && !tom.busy) tom.rig.keep(); for (const r of rivals) r.keep(); for (const p of players) p.rig.keep(); sim.step(riding); } if (sim.course) rings?.update(sim.time); if (n > 14) acc = 0;
  if (mode === "race") sim.pace(); for (const e of sim.events.splice(0)) hear(e);
  if (mode === "race" && counted > 0) { const c = sim.phase === "grid" ? Math.ceil(sim.count) : 0; if (c < counted) { counted = c; audio.cue(c ? "count" : "go"); audio.voice([`tom.${["go", "one", "two", "three"][c]}.1`], 2); players.forEach((_, i) => say(i, c ? String(c) : "Go", "big")); if (!c) { intro = clock + 7; if (sim.course) players.forEach(p => (p.air = clock + 16)); tom.flag = "down"; } } }
  if (mode === "race" && !counted && players.length) tom.flag = sim.phase === "over" || sim.sleds.some(s => s.laps === sim.laps - 1 && world.track.length - s.along < 250) || players.some(p => p.sled.done) ? "wave" : "down";
  if (mode === "ride" && counted === 4) { if (players.some(p => !p.walker.onFoot)) audio.cue("start", 0.55); counted = 0; intro = parkStart ? 0 : clock + RIDE_HINT_SECONDS; }
  const a = acc / DT; tom.update(dt, a, clock, fx); players.forEach((p, i) => mishaps[i].settle(p.sled.dead > 0 || p.sled.buried || p.sos || p.thrown !== undefined || tom.helping(p.sled), clock)); for (const r of rivals) {
    const close = players.some(p => {
      const q = p.walker.onFoot ? p.walker : p.sled;
      return (r.s.x-q.x)**2 + (r.s.z-q.z)**2 < 240*240;
    });
    r.sync(a,dt,clock,close ? fx : undefined);
  }
  const movers = [...sim.sleds.filter(s => s.dead <= 0 && !s.parked).map(s => ({ x: s.x, z: s.z, speed: speedOf(s) })), ...players.filter((p, i) => p.walker.onFoot && !p.walker.sheltered && !rangers.helping(i)).map(p => ({ x: p.walker.x, z: p.walker.z, speed: p.walker.skis ? p.walker.speed : 2 }))];
  wild.update(dt, mode === "pvp" ? [] : [...sim.sleds.filter(s => s.dead <= 0 && !s.parked && !s.flight), ...players.filter((p, i) => p.walker.onFoot && !p.walker.sheltered && !p.walker.flight && !rangers.helping(i)).map((p): Mover => ({ x: p.walker.x, z: p.walker.z, vx: p.walker.vx, vz: p.walker.vz, human: p.sled.human }))]);
  for (const i of wild.lost.splice(0)) { const p = players[i]; if (p) beginRangerRescue(p, i); }
  care(dt);
  if (slide && mode !== "school") { slide.update(dt, sim, fx); if (slide.state === "lying") { if (!laid) { laid = true; ropes.seat(); } wild.hazards.push(...slide.hazards); } else laid = false; players.forEach((p, i) => { const k = p.walker.onFoot ? 0 : slide.near(p.sled); if (k > 0) { p.chase.hit(k * dt * 1.6); } }); }
  const boarding = mode === "ride" && players.some(p => p.walker.onFoot && !p.walker.mount && !p.walker.skis && Math.hypot(p.walker.x - kitty.at.x,p.walker.z - kitty.at.z) < 10);
  kitty.update(boarding && !kitty.parked && kitty.driver === null ? 0 : dt, clock, players.map(p => (p.walker.onFoot ? { x: p.walker.x, z: p.walker.z, speed: p.walker.skis ? p.walker.speed : 0 } : { x: p.sled.x, z: p.sled.z, speed: speedOf(p.sled) })), [...sim.sleds.filter(s => s.parked || speedOf(s) < 4), ...fleet.all.filter(v => v.taken && v.driver === null).map(v => v.sled), ...wild.hard], fx); if (kitty.group.visible) wild.hazards.push(kitty.hazard);
  weather(dt); if (!players.some(p => p.lesson)) neighbours();
  for (const c of wild.cries.splice(0)) { const v = loud(c); if (v > 0.03) audio.cue(c.cue, v); } for (const s of wild.sights.splice(0)) {
    say(s.human, s.text);
    if (mode === "ride" && s.kind !== "skiers") discover(s.human, { track: level.id, x: s.x, z: s.z, name: { moose: "Moose", bear: "Black bear", antelope: "Pronghorn" }[s.kind] });
  }
  if (!isStunt(level.id)) for (const s of legends.update(dt, players.flatMap(lookout), mode === "ride")) {
    say(s.human, s.text);
    if (mode === "ride" && !logbook.packs[s.human].jobs?.legends?.includes(s.who)) later(2, () => {
      const p = players[s.human];
      if (!p || p.zoom || p.walker.indoors || legends.target()?.who !== s.who) return;
      say(s.human, p.arms?.active === "rifle" ? "Pack your rifle to use binoculars" : p.walker.onFoot ? "Use your binoculars for a picture" : "Get off and use your binoculars");
    });
  }
  if (mode === "ride" && !isStunt(level.id)) lanternRun(dt);
  for (const r of [...fleet.all.flatMap(v => v.driver === null && v.rig || []), ...players.flatMap(p => p.borrowed?.rig ?? [])]) { r.keep(); r.sync(1, dt, clock); }
  players.forEach((p, i) => { p.rig.sync(a, dt, clock, fx); p.rig.rider.visible = !p.walker.onFoot;
    if (p.thrown !== undefined) {
      const s = p.sled, t = p.thrown - s.dead, m = p.walker.mesh;
      const x = s.x + Math.cos(s.yaw) * t * 3, z = s.z + Math.sin(s.yaw) * t * 3;
      m.visible = true;
      m.position.set(x, Math.max(height(world,x,z)+.6, s.y+1+10*t-8*t*t), z);
      m.rotation.set(Math.min(t*4, Math.PI*1.5), -s.yaw, 0, "YXZ");
    }

    p.flash = Math.max(0, p.flash - dt * 1.6);
    const h = hands[i], foot = p.walker.onFoot;
    p.hud.sled(p.sled, foot ? p.walker.speed : p.sled.flight?.v ?? speedOf(p.sled), clock, foot, p.walker.skis); p.hud.power(mode === "race" && !p.sled.done ? p.sled.power : null, names(i).toss);
    const rescue = rangers.helping(i); if (rescue) return showRescueStatus(p, i, rescue);
    if (p.chair) return rideLift(p,i,h.use);
    if (kitty.driver === i) return driveKitty(p,i,h,dt);
    if (p.line) { p.hud.prompt(""); reel(p, i, h, dt); return; }
    const inside = town?.visits.get(i);
    p.hud.root.classList.toggle("visiting", !!inside);
    p.hud.root.classList.toggle("observing", p.zoom > .4);
    if (inside?.door.open?.() === false && town) {
      riderPanels[i]?.close();
      town.leave(p.walker);
      say(i, "The hut collapsed · Back outside");
      return;
    }
    const act = readouts(i, p);
    if (h.use && act) {
      act.act();
      if (match) Object.assign(h, STILL);
      else if (p.arms?.active) h.fire = h.missile = false;
    }
    if (p.chair || kitty.driver === i || p.line || p.service) return;
    if (town && p.walker.sheltered) {
      if (riderPanels[i]) return;
      if (inside) {
        if (h.reset) { town.leave(p.walker); return; }
        town.visits.step(i, h, p.walker.dual, h.aimX, h.aimY, dt);
        if (inside.speed > .3 && clock >= p.nextStep) {
          audio.cue("walk.wood", .48, pan(i)); p.nextStep = clock + (h.boost ? .24 : .4);
        }
      }
      return;
    }
    if (inside) return;
    skiing(i, p, h, dt);
    if (p.walker.onFoot) {
      const w = p.walker, x = w.x, z = w.z, legs = w.flight ? h : { ...h, throttle: Math.max(h.throttle, h.ahead), brake: Math.max(h.brake, -h.ahead) };
      for (let k = 0; k < 4; k++) w.step(legs, dt / 4);
      if (dt > 0) p.walking = { x: (w.x - x) / dt, z: (w.z - z) / dt };
      const bout = wild.bout(i); if (bout && w.speed < 2) w.strain(bout.beast, bout.heave);
      const finish = p.descent?.step(w,clock,p.sled.score);
      if (finish) {
        const run = { ...finish, track:level.id, name:p.sled.name };
        logbook.record(run); arcade?.finish(i, run);
        say(i,"Park finish · "+lapTime(finish.time)+" · "+finish.points+" pts","warm");
        audio.cue("complete",.8,pan(i));
      }
      if (!w.skis && !w.flight && w.vy === 0 && Math.hypot(w.x - x, w.z - z) > .001 && clock >= p.nextStep) {
        const floor = w.indoors ? "walk.wood" : Cabin.near(w.x, w.z) && w.y > cabin.y + 0.6 ? "stairs" : kindAt(world, w.x, w.z) === ICE ? "walk.ice" : "walk.snow";
        audio.cue(floor, .58, pan(i));
        p.nextStep = clock + (h.boost ? .24 : .4);
      }
    }
    if (mode === "ride") { const q = p.walker.onFoot ? p.walker : p.sled, past = edge(world, q.x, q.z).past; if (past > 0 && !p.over) { p.over = true; speak(i, "tom.far"); audio.cue("horn", 0.35, pan(i)); } else if (past < -50) p.over = false; const [px, pz] = PEAK[level.survey];
      if (Math.hypot(q.x - px, q.z - pz) < 80) discover(i, { track: level.id, name: "Bison", x: px, z: pz });
      const got = calves.take(q.x, q.y, q.z); if (got) { discover(i, { track: level.id, name: "Moose calf", x: got.x, z: got.z }); audio.cue("pet", 1, pan(i)); audio.cue(calves.found === calves.spots.length ? "complete" : "pickup", 1, pan(i)); fx.bricks(got.x, got.y + 1, got.z, 0, 9, 0, 18, [0xffb400, 0xffd75a], 7); p.sled.score += 1000; say(i, got.what, "warm"); tally(i, { kind: "calf" }); if (calves.found === calves.spots.length) speak(i, "tom.moose"); } } });
  audio.muteBirds(birdsMuted(set.weather, stage.storm, players, kitty));
  if (mode === "ride") {
    wild.follow(dt); wander(dt); fuel(dt);
    const outdoors = players.flatMap(p => p.walker.onFoot && !p.walker.sheltered ? [p.walker] : []);
    town?.traffic.update(dt, [...outdoors, ...sim.sleds.filter(s => s.dead <= 0), ...(kitty.group.visible ? [kitty.at] : [])], stage.night);
    town?.visits.update(dt, players.map(p => p.service?.kind));
    town?.homes.update(dt, players.flatMap(p => p.service?.fridge ?? []));
    animals?.update(dt, [...outdoors, ...players.filter(p => !p.walker.onFoot).map(p => p.sled)]);
  }
  camps.forEach(c => c.camp.update(clock, dt, movers.map(m => { const [x, z] = c.toLocal(m.x, m.z); return { x, z, speed: m.speed }; }), stage.night)); if (crowd.group.visible) crowd.update(dt, clock, movers); calves.update(clock); if (players.length && cabin.greet(players.filter(p => p.walker.onFoot && !p.walker.mount).map(p => p.walker))) audio.cue(cabin.wantOpen ? "door" : "close", 0.7); cabin.update(dt, clock, stage.night); porch.group.visible = !cabin.building; porch.update(dt, movers.some(m => m.x * m.x + m.z * m.z < 90 * 90 && m.speed > 6)); scenery?.pulse(clock); loop.pulse(clock); fx.balls(sim.balls); powerups.update(mode === "race" ? [...rivals, ...players.map(p => p.rig)] : [], sim.balls, dt, clock, fx); for (const s of sim.sleds) if (s.snowed > 0 && s.dead <= 0 && Math.random() < dt * 45) fx.puff(s.x, s.y + 1.6, s.z, s.vx * 0.6 + (Math.random() - 0.5) * 5, 2, s.vz * 0.6 + (Math.random() - 0.5) * 5, 0.8, 0.8, 0, 0.6); fx.update(dt);
  smoke += dt; if (cabin.stove && cabin.group.visible && !cabin.building && smoke > 0.14) { smoke = 0; fx.puff(cabin.pipe.x, cabin.pipe.y + cabin.y, cabin.pipe.z, 1.2 + Math.random(), 2.6 + Math.random(), 0.3, 0.9, 5, 1, 0.3); }
  if (match) fight(match, dt, hands);
  else if (practice) practiceShots(practice, dt, hands);
  bankScores(); sound(hands); if (mode === "race" && sim.phase === "over" && !sheet && (over += real) > 3.2) finish(); draw(dt, hands);
}
let laid = false;
function lanternRun(dt: number) {
  const riders = players.flatMap((p, i) => (!p.walker.onFoot && !p.lesson && !wild.bout(i) && !(hunt.step === "haul" && hunt.who === i) && lookout(p, i).length ? [p.sled] : [])), calm = legends.state.kind === "idle" && (!slide || slide.state === "quiet");
  for (const { human: i, x, y, z, color, message } of lanterns.update(dt, riders, calm)) { fx.bricks(x, y, z, 0, 5, 0, 5, [color], 4); audio.cue(message ? "complete" : "pickup", message ? 0.8 : 0.45, pan(i)); if (message) say(i, message, "warm"); }
}
/** Riders who trade places have a word about it, and so do the people you race past. */
function neighbours() {
  for (const p of players) {
    const s = p.sled, by = stands.find(q => Math.hypot(q.x - s.x, q.z - s.z) < q.r) ?? null; if (by && by !== p.by && speedOf(s) > 22 && (by.who !== ANGLERS || oneInFive(by, clock))) chat(`${any(by.who)}.pass`, s); p.by = by;
    if (mode !== "race" || sim.phase !== "run" || s.done) continue; const other = sim.sleds.find(q => q.place === p.was), who = rival(other); if (p.was && s.place !== p.was && sim.time > 6 && other && who && Math.hypot(other.x - s.x, other.z - s.z) < 45) chat(`${who}.${s.place < p.was ? "passed" : "pass"}`, other); p.was = s.place;
  }
}
/** Three quick presses of the drift button take a sled or a horse into the sky, in the free ride, and three more bring it down. With the stick to one side a press is a trick. */
function flying(i: number, p: Player, h: Hands) {
  const w = p.walker, was = wings(p); if (!sim.course && mode !== "pvp" && noSky(p, i)) return;
  if (!sim.course && p.triple.press(h.wing, clock, !!was && Math.hypot(h.steer, h.ahead) > 0.35)) { if (!was && covered(p)) return say(i, "Head outside to fly"); if (w.onFoot) w.fly(); else sim.wings(p.sled); const f = wings(p); if (f && !was) { if (controls.kinds[i] === "touch") say(i, "Lift left thumb · tap Trick 3× to land", "warm"); else say(i, "Fly!", "big warm"); p.air = clock + 14; audio.cue("whoosh", 1, pan(i)); audio.cue(w.onFoot || horsey() ? "neigh" : "overdrive", 0.7, pan(i)); p.flash = 0.2; } else if (f) say(i, f.landing ? "Going down" : "Up again"); }
  const f = wings(p); if (f?.stalled && !p.stalled) { say(i, "Too slow! Nose down", "big"); audio.cue("warning", 0.8, pan(i)); } p.stalled = !!f && f.hold < (p.stalled ? 0.9 : 0.5); if (f) h.reset = false; for (const t of f?.done.splice(0) ?? []) { p.combo = clock - p.trickAt < 5 ? Math.min(4, p.combo + 1) : 1; p.trickAt = clock; const s = p.sled, name = t === "roll" ? "Barrel roll" : "Loop", paid = sim.settled(s) ? 0 : 250 * p.combo, before = s.charge; s.score += paid; if (sim.course) s.charge = Math.min(1, before + 0.15); if (mode === "race") best(s.run, p.combo > 1 ? `${name} x${p.combo}` : name, paid); reward(i, name, p.combo, paid, sim.course ? s.charge - before : undefined); audio.cue("trick", 0.8, pan(i)); }
  if (f && h.boost && !p.swift && (w.onFoot || horsey())) audio.cue("whoosh", 0.8, pan(i)); p.swift = !!f && h.boost; if (p.aloft && !f && w.onFoot) { audio.cue("land", 0.6, pan(i)); } p.aloft = !!f;
  const hit = w.struck; w.struck = null; if (hit) { if (hit.tree >= 0) sim.fell(hit.tree, p.sled); if (hit.hard) { p.sled.score -= 250; say(i, "Crash!", "big"); p.flash = 0.4; audio.cue("smash", 1, pan(i)); audio.cue("neigh", 0.7, pan(i)); controls.rumble(i, 1, 1, 450); } }
}
/** Skis: the throw button puts them on and takes them off. Then what a skier kicks up, and what it sounds like. */
function skiing(i: number, p: Player, h: Hands, dt: number) {
  const w = p.walker, tap = h.toss && !p.held; p.held = h.toss; if (!w.onFoot) return;
  const landed = w.trick; w.trick = null;
  if (landed && landed.points && !p.sled.done) {
    p.sled.score += landed.points;
    const quality = landed.quality === "crooked" ? " · Scraped it" : landed.combo >= 2 ? " · Combo " + landed.combo : "";
    say(i, landed.name+"  +"+landed.points+quality, "warm");
    audio.cue("trick",.7,pan(i));
  } else if (landed?.quality === "crash") say(i,"Missed the landing");
  if (landed) { p.skiStreak = skiStreak(p.skiStreak ?? 0, landed); tally(i, { kind: "tricks", streak: p.skiStreak }); }
  if (tap && !w.flying && w.down <= 0 && !w.mount && !hunt.carries(i)) { if (w.skis) { w.ski(false); audio.cue("dismount", 0.45, pan(i)); } else if (w.open) { w.ski(true); p.learn = clock + 8; audio.cue("mount", 0.6, pan(i)); remark(i, "tom.skis"); } else say(i, "Skis go on outside"); }
  const e = w.event, floor = height(world, w.x, w.z), any1 = () => Math.random() - 0.5; w.event = null; if (e?.name === "off") { audio.cue("dismount", 0.45, pan(i)); say(i, "Skis off at the cabin"); }
  if (e && e.name !== "off") for (let k = 0; k < 10 + e.power * 26; k++) fx.puff(w.x, floor + 0.4, w.z, w.vx * 0.4 + any1() * 12, 2 + Math.random() * 5 * e.power, w.vz * 0.4 + any1() * 12, 0.9, 0.9, 0, 0.55);
  if (e?.name === "land") { audio.cue("land", clamp(e.power, 0.25, 0.8), pan(i)); }
  if (e?.name === "fall") { p.skiStreak = 0; p.sled.score -= 250; const look = set.riders[i].look; fx.bricks(w.x, floor + 1, w.z, w.vx * 0.6, 6, w.vz * 0.6, 14, [look.coat, look.legs, 0xf4f8ff], 7); audio.cue("smash", 0.5 + e.power * 0.4, pan(i)); controls.rumble(i, 0.8, 0.5, 260); splat(p, 0.5 * e.power); if (w.skis) remark(i, "tom.fall"); }
  if (w.skis && w.flying && !p.up && w.speed > 7) audio.cue("jump", 0.5, pan(i)); p.up = w.flying;
  if (w.skis && !w.flying && w.carve > 0.2 && w.speed > 5) { const side = Math.sign(Math.sin(Math.atan2(w.vx, -w.vz) - w.yaw)) || 1; if (Math.random() < dt * 70 * w.carve) fx.puff(w.x + any1(), floor + 0.25, w.z + any1(), w.vx * 0.5 + Math.cos(w.yaw) * side * 5 * w.carve, 1.5 + Math.random() * 3 * w.carve, w.vz * 0.5 + Math.sin(w.yaw) * side * 5 * w.carve, 0.7, 0.7, 0, 0.5); if (w.carve > 0.45 && clock >= p.nextStep) { p.nextStep = clock + 0.55; audio.cue("spray", 0.35 + w.carve * 0.5, pan(i)); } }
}
/** The storm, and the snow on everybody's screen. Tom's words about the trail and its ropes are for races; a free ride goes where it likes. */
function weather(dt: number) {
  if ((mode === "race" || mode === "ride") && sim.phase !== "grid") blow += dt; const k = mode === "race" || mode === "ride" ? gale(sim.course && set.weather === "storm" ? "fair" : set.weather, blow, luck) : 0; stage.weather(k);
  if (stormy !== k > 0.15) { stormy = !stormy; if (stormy) players.forEach((_, i) => say(i, "Blizzard!", "big")); if (!stormy || (mode === "race" && !sim.course)) both(stormy ? "tom.storm" : "tom.blown", stormy ? 2 : 1, p => !tom.helping(p.sled)); }
  players.forEach((p, i) => { const s = p.sled, on = p.walker.onFoot, was = p.visor; p.visor = (p.warmUntil ?? 0) > clock ? 0 : soak(was, on ? (p.walker.indoors ? 0 : k * 0.12 + blast(p.walker.flight?.boost ? 1 : 0)) : spray(s, sim.sleds, k, slide?.state === "run" ? slide.near(s) : 0), dt); if (was <= 0.01) stage.views[i].seed = Math.floor(Math.random() * 97); if (was < 0.5 && p.visor >= 0.5) audio.cue("spray", 0.5, pan(i)); });
}
const splat = (p: Player | undefined, much: number) => { if (p) p.visor = Math.min(1, p.visor + much); };
/** What Tom has to say about how it is going: the next part of the lesson, or a word when somebody is lost. */
function guidance(p: Player, i: number, h: Hands, dt: number) {
  const s = p.sled, t = world.track; if (p.lesson) { if (tom.helping(s) || !p.lesson.update(s, h, dt)) return; if (p.lesson.over) { p.hud.tell("", -99); if (players.every(q => q.lesson?.over)) graduate(); else teach(i, p.lesson); return; } audio.cue("lap", 0.7, pan(i)); say(i, "Well done", "warm"); teach(i, p.lesson, "tom.well"); return; }
  if (mode !== "race" || sim.course || sim.phase !== "run" || s.done || p.walker.onFoot) return; const k = Math.round(s.along / STEP) % t.n, v = speedOf(s), back = v > 12 && !s.lost && Math.abs(wrapAngle(Math.atan2(s.vx, -s.vz) - Math.atan2(t.tx[k], -t.tz[k]))) > 2.1;
  p.astray = back ? p.astray + dt : 0; if (p.astray > 1.2) { p.astray = 0; remark(i, "tom.wrong"); }
}
function graduate() {
  const to = bound ?? "race";
  const onward = typeof to === "string" ? BOUND[to] + (ground(to) === level.id ? "" : ` on ${levelOf(ground(to)).name}`) : `Grand Prix · ${courseOf(to).name}`;
  const continueRide = () => { if (typeof to === "string") dispatch(to); else { nextLeg = to; dispatch("prix"); } };
  shut(); controls.playing = false; controls.clear(); audio.cue("finish"); const all = players.map(p => p.sled.name).join(" and "), l = pick("tom.graduate"); audio.voice([l.id], 2); sheet = tomCard(`Nicely done, ${all}`, named(l.text, all), [[onward, continueRide], ...(to === "ride" ? [] : [["Free ride", () => start("ride")] as [string, () => void]]), ["Menu", home]]); ui.append(sheet); sheet.querySelector<HTMLElement>("#yes")?.focus();
}
kitty.onHorn = () => { const v = loud(kitty.at); if (v > 0.1) audio.cue("horn", v); };
if (slide) slide.onCrack = () => { audio.cue("avalanche"); players.forEach((p, i) => { if (!p.walker.onFoot) say(i, "Avalanche!", "big"); }); both("tom.slide", 2, p => !p.walker.onFoot); };
const landscape = { quay: "lake", creek: "creekBed", timber: "forest", sand: "ridge", park: "lake", valley: "lake", real:"lake", lake: "lake", iceway: "lake", canyon: "ridge" } as const;
function sound(hands: Hands[]) {
  audio.helmet(mode === "race" && !sheet && anyGold(players.map(p => p.sled)));
  audio.storm(players.length && !sheet ? stage.storm : 0, kitty.group.visible ? loud(kitty.at) : 0);
  if (!players.length) {
    audio.ambience(mode === "cabin" ? "room" : "flakes", mode === "cabin" && cabin.stove);
    return;
  }
  if (sheet && !paused) {
    audio.engines([]); audio.rival(0, 0); audio.ambience("off", false); audio.music("results", .6);
    return;
  }
  let near = 70, approach = 0, laps = 0;
  states.length = players.length;
  players.forEach((p, i) => {
    const s = p.sled, w = p.walker, listener = w.onFoot ? w : s;
    laps = Math.max(laps, s.laps);
    states[i] = w.onFoot || s.parked ? null : { speed: speedOf(s) / 66, throttle: s.throttle, boost: s.mode, heat: s.heat, airborne: !s.grounded, surface: s.surface, slip: s.slip, alive: s.dead <= 0, motor: !!s.craft };
    const rescue = rangers.helping(i); if (rescue) { states[i] = terms().horses ? null : { speed: rescue.speed / 66, throttle: Math.min(0.5, rescue.speed / 40), boost: 0, heat: 0, airborne: false, surface: "snow", slip: 0, alive: true }; return; }
    if (states[i]?.alive) {
      if (!p.braking && hands[i].brake > .1 && s.grounded && speedOf(s) > 8) audio.cue(s.surface === "ice" ? "ice.brake" : "brake", .68, pan(i));
      if (!p.jumping && s.air > .18) audio.cue("jump", .44, pan(i));
      if (!p.charged && s.charge >= 1) audio.cue("charged", .48, pan(i));
    }
    p.braking = hands[i].brake > .1; p.jumping = s.air > .18; p.charged = s.charge >= 1;
    if (w.indoors) return;
    for (const r of sim.sleds) if (r.human < 0 && r.dead <= 0 && !r.parked) {
      const dx = r.x - listener.x, dz = r.z - listener.z, d = Math.hypot(dx, dz);
      if (d >= near) continue;
      near = d;
      const vx = r.vx - (w.onFoot ? 0 : s.vx), vz = r.vz - (w.onFoot ? 0 : s.vz);
      approach = clamp(-(vx * dx + vz * dz) / (d || 1) / 40, -1, 1);
    }
  });
  const proximity = 1 - near / 70, indoors = players.every(p => p.walker.indoors);
  audio.engines(states); audio.rival(proximity * .8, approach);
  audio.ambience(indoors ? "room" : set.night ? "nightBed" : landscape[level.id], indoors && cabin.stove);
  if (mode === "race") {
    const race = level.id === "creek" || level.id === "timber" || level.id === "sand" || level.id === "park" ? level.id : "race";
    const far = sim.course ? Math.max(...players.map(p => p.sled.ring)) / sim.course.rings.length : level.route ? Math.max(...players.map(p=>p.sled.along))/world.track.length : laps / sim.laps; audio.music(sim.course ? (far > 0.8 ? "final" : race) : (level.route ? far>.85 : sim.laps > 1 && laps >= sim.laps - 1) ? "final" : race, clamp(.35 + far * .4 + proximity * .25, 0, 1));
  } else audio.music(indoors ? "cabin" : set.night ? "night" : "ride", .4);
}
function finish() {
  audio.helmet(false);
  shut(); controls.playing = false; const gaveUp = (s: Sled) => s.human >= 0 && !s.done, through = players.filter(p => !gaveUp(p.sled)), rows = [...sim.sleds].sort((a, b) => +gaveUp(a) - +gaveUp(b) || a.place - b.place).map(s => ({ name: s.name, time: s.done, best: s.human < 0 || s.done ? s.best : 0, points: s.score, human: s.human >= 0, missed: sim.course ? s.missed : undefined, checkpoints: level.route && !sim.course ? Math.max(0,s.passed-1) : undefined })), mine = Math.min(...through.map(p => (sim.course ? p.sled.done : p.sled.best) || 1e9)), old = bestBefore, what = (sim.fast ? "500 mph " : "") + (sim.course ? "round" : level.route ? "time" : "lap"), news = mine < old ? `New best ${what}, ${lapTime(mine)}` : `Best ${what} ever, ${lapTime(old)}`; if (mine < old) audio.cue("record", .55);
  const words = through.map(p => verdict(p.sled.place, sim.sleds.length)), top = through.reduce((b, p, i) => (p.sled.place < through[b].sled.place ? i : b), 0); audio.voice([words[top].id], 2);
  sheet = results(rows, news, words.map((l, i) => named(l.text, through[i].sled.name)), () => start(sim.course ? "rings" : "race"), home, awardTable(players.map(p => ({ name: p.sled.name, run: p.sled.run, done: p.sled.done, before: p.goalBest })))); if (run) podium(sheet, run); ui.append(sheet); sheet.querySelector<HTMLElement>("#prix-next, #again")?.focus();
}
/** Turns the results into those of a Grand Prix race, whose stars are final from here on. */
function podium(on: HTMLElement, r: Run) {
  r.over = true; nextLeg = suggest(prix.medals(set.players), cupOf(r.leg)).leg;
  on.querySelector(".row")?.remove();
  on.querySelector("h2")?.after(cupResults(prix, r, {
    names: players.map(p => p.sled.name), level: set.level, again: () => start("race"), page: toCup, menu: home,
    next: to => { nextLeg = to; dispatch("prix"); }, garage: (seat, initial) => { visiting = { seat, initial }; dispatch(seat ? "rider1" : "rider0"); },
  }));
}
function raceTarget(s: Sled) { return rings && sim.course ? middle(rings.of(s), sim.time) : gates.spot(gates.of(s)); }
function draw(dt: number, hands: Hands[] = []) {
  wallets();
  stage.resize(innerWidth, innerHeight); const R = rects(), aspect = (i: number) => (innerWidth * R[i][2]) / (innerHeight * R[i][3]); for (const l of lamps.pos) l.w = 0; const dark = Math.max(stage.night, smooth(0.05, 0.4, stage.storm)); shine(dark); glow(clock); ropes.light(players.length ? Math.max(stage.night * 0.7, stage.storm * 3.2) : 0);
  const lead = players.length ? null : rivals[0]; if (lead && dark > 0.1) lamp(0, lead);
  players.forEach((p, i) => { const v = stage.views[i], w = p.walker, s = p.sled; const rescue = rangers.helping(i);
    if (town?.visits.get(i)) {
      v.flash = p.flash; v.splash = v.sonic = v.heat = v.rush = v.snow = 0;
      v.vel.set(0,0,0);
      return;
    }
    if (rescue) lamp(i, rescue, dark); else if (kitty.driver === i) lamp(i,kitty,dark); else if (w.onFoot && !w.mount && logbook.packs[i].light) {
    const a = p.zoom > .4 ? p.aim.yaw : w.facing;
    lamps.pos[i].set(w.x, w.y + 1.25, w.z, 3);
    dir.set(Math.sin(a), -.23, -Math.cos(a)).normalize(); lamps.dir[i].set(dir.x, dir.y, dir.z, 0);
  } else if (dark > 0.1 && s.dead <= 0 && !w.onFoot) lamp(i, p.rig, dark); if (dark > 0.1 && players.length === 1 && kitty.group.visible && kitty.driver === null) lamp(1, kitty, dark); v.splash = w.onFoot && (w.indoors) ? 0 : p.visor; v.sonic = p.rig.shock?.power ?? 0; if (dt > 0) { const h = hands[i], back = !w.skis && !!h?.look; if (back || p.zoom > 0) p.gaze.clear(); else p.gaze.turn(h?.aimX ?? 0, h?.aimY ?? 0, w.onFoot ? (w.free ? 0 : w.speed) : s.flight?.v ?? speedOf(s), dt); if (rescue) {
      p.gaze.clear(); rangers.view(i, v.cam, aspect(i)); v.focus.copy(rescue.bed); v.vel.set(0,0,0); v.rush = v.heat = 0; v.snow = 1;
    } else if (p.chair && clock >= p.chair.start) {
      const a = w.yaw + p.gaze.yaw + (back ? Math.PI : p.chair.lift ? -.74 : .74);
      const x = w.x - Math.sin(a)*8, z = w.z + Math.cos(a)*8;
      v.cam.position.set(x, Math.max(w.y + 2.8 - p.gaze.pitch*5, height(world,x,z)+2), z);
      v.cam.up.set(0,1,0); v.cam.lookAt(w.x,w.y+.65,w.z); frame(v.cam,62,aspect(i));
      v.focus.set(w.x,w.y,w.z); v.vel.set(0,0,0); v.rush = v.heat = 0; v.snow = 1;
    } else if (kitty.driver === i) {
      const a = kitty.yaw + p.gaze.yaw + (back ? Math.PI : 0), { x, y, z } = kitty.at;
      const cx = x - Math.sin(a) * 16, cz = z + Math.cos(a) * 16;
      v.cam.position.set(cx, Math.max(y + 9 - p.gaze.pitch * 9, height(world,cx,cz)+3), cz);
      v.cam.up.set(0,1,0); v.cam.lookAt(x, y+3, z); frame(v.cam, 60, aspect(i));
      v.focus.copy(kitty.at); v.vel.set(0,0,0); v.rush = v.heat = 0; v.snow = 1;
    } else if (w.onFoot) { w.look(v.cam, dt, aspect(i), back, p.gaze); if (p.zoom > 0) { const c = Math.cos(p.aim.pitch); w.eyes(v.cam.position); v.cam.up.set(0, 1, 0); v.cam.lookAt(look.copy(v.cam.position).add(dir.set(Math.sin(p.aim.yaw) * c, Math.sin(p.aim.pitch), -Math.cos(p.aim.yaw) * c))); frame(v.cam, 56 - 44 * smooth(0, 1, p.zoom), aspect(i)); } v.focus.set(w.x, w.y, w.z); v.vel.set(w.vx, 0, w.vz); v.heat = 0; v.rush = w.skis ? clamp((w.speed - 14) / 45, 0, 0.45) : 0; v.snow = w.indoors ? 0 : 1; } else { v.snow = 1; v.rush = p.chase.update(p.rig.at, p.rig.yaw, s, dt, aspect(i), back, clock, sim.phase === "grid" ? smooth(0.9, 6.4, sim.count) : (p.swing += ((tom.saving(s) && s.parked ? 1 : 0) - p.swing) * damp(4.5, dt)) * 0.42, p.gaze, p.rig.size); v.focus.copy(p.rig.at); v.vel.set(s.vx, 0, s.vz); v.snow = p.chase.inside ? 0 : 1; v.heat = clamp((s.heat - 0.6) * 2.5, 0, 1); } const f = wings(p); if (w.onFoot) p.sky.update(w, w.yaw, f, dt, aspect(i), back, p.gaze); else p.sky.update(p.rig.at, p.rig.yaw, f, dt, aspect(i), back, p.gaze); if (f) v.rush = Math.max(v.rush, f.rush); v.flash = p.flash; } });
  if (mode === "build") (duo ? booths : [booth]).forEach((b, i) => {
    const v = stage.views[i], c = b.group.position; if (b.stale) { b.stale = false; b.show(); } if (!(orbit.drag && orbit.seat === i) && b.tab === "sled") b.face += dt * 0.35; b.turn.rotation.y = b.face + (b.tab === "sled" ? 0 : Math.sin(clock * 0.6) * 0.3); b.zoom += ((b.tab === "sled" ? 1 : 0) - b.zoom) * damp(6, dt); v.flash = v.heat = v.rush = 0; v.vel.set(0, 0, 0); v.focus.copy(c); const far = 11 + b.zoom * 1.5; v.cam.position.set(c.x - far * 0.5, c.y + 4.4, c.z + far * 0.86); v.cam.up.set(0, 1, 0); v.cam.lookAt(c.x, c.y + 2.2, c.z);
    const form = ui.querySelectorAll(".build")[i]?.getBoundingClientRect();
    if (form) {
      const w = innerWidth * R[i][2], h = innerHeight * R[i][3], left = innerWidth * R[i][0], top = innerHeight * (1 - R[i][1] - R[i][3]);
      const side = duo ? form.left > left + 8 : form.top <= 0;
      const wide = !side ? w : duo ? form.left - left : w - Math.min(514, form.width);
      const tall = side ? h : form.top - top;
      const span = duo ? 9.6 : 10.8 - 2.2 * b.zoom;
      v.cam.lookAt(c.x, c.y + (b.horse ? 2.68 + b.zoom * 0.48 : 1.96 + b.zoom * 0.22), c.z);
      v.cam.setViewOffset(w, h, (duo ? w - wide : wide - w) / 2, (h - tall) / 2, w, h);
      frame(v.cam, 2 * Math.atan(h / 2 / Math.min(tall / (b.horse ? 8.2 : 7), wide / span) / far) * 180 / Math.PI, aspect(i));
    }
  });
  else if (!players.length && dt > 0) { const v = stage.views[0]; v.flash = v.heat = v.splash = 0;
    { v.rush = 0; v.vel.set(0, 0, 0); if (!orbit.drag) orbit.yaw += dt * (mode === "menu" ? 0.07 : 0.05); const far = (mode === "menu" ? 46 : orbit.far * (1 + cabin.apart * 0.5)), pitch = mode === "menu" ? 0.26 : orbit.pitch; look.set(0, cabin.y + 6 + cabin.apart * 9, 0); v.cam.position.set(Math.sin(orbit.yaw) * Math.cos(pitch) * far, look.y + Math.sin(pitch) * far, Math.cos(orbit.yaw) * Math.cos(pitch) * far); v.cam.position.y = Math.max(v.cam.position.y, height(world, v.cam.position.x, v.cam.position.z) + 2); v.cam.up.set(0, 1, 0); v.cam.lookAt(look); frame(v.cam, 50, aspect(0)); v.cam.rotateY(innerWidth > 900 ? 0.24 : 0); v.focus.set(0, cabin.y, 0); } }
  if (pose) { const v = stage.views[0]; v.cam.position.set(...pose.from); v.cam.up.set(0, 1, 0); v.cam.lookAt(...pose.at); frame(v.cam, pose.fov, aspect(0)); v.focus.set(...pose.at); v.rush = v.heat = v.flash = v.splash = v.sonic = 0; }
  // Even at 100 m/s the map moves less than half a pixel between updates.
  if (players.length && clock >= nextMinimap) {
    nextMinimap = clock + 1/30;
    const dots = [...(slide && slide.state !== "quiet" ? [{ ...slide.middle, color: "#ffffff", r: 9 + (slide.state === "lying" ? 0 : Math.sin(clock * 12) * 3) }] : []), ...(mode === "ride" ? level.hills.map(({ at: [x, north] }) => ({ x, z: -north, color: "#ff8a3a", r: 2.5 })) : []), ...wild.dots(), ...legends.dots(), ...lanterns.dots(), ...players.flatMap((_, i) => { const r = rangers.helping(i); return r ? [{ x: r.at.x, z: r.at.z, color: "#2c5a34", r: 6 }] : []; }), ...(kitty.group.visible ? [{ x: kitty.at.x, z: kitty.at.z, color: "#c4161f", r: 5 }] : []), ...(mode === "race" ? players.flatMap(p => p.sled.done ? [] : [{ ...raceTarget(p.sled), onlyPlayer: p.hud.player, color: "#ffc233", r: 6 + Math.sin(clock * 6) * 2, keep: !!sim.course }]) : []), ...(mode === "ride" && shifts ? shifts.dots() : []), ...(mode === "ride" ? calves.spots.filter(s => !s.found).map(s => ({ x: s.x, z: s.z, color: "#ffc233", r: 3 })) : []), ...(mode === "ride" ? [{ x: eric.x, z: eric.z, color: "#2c7a3f", r: 5 }, { x: santa.x, z: santa.z, color: "#ff4a50", r: 5 }, ...herds.dots(), ...herd.all.map(h => ({ x: h.x, z: h.z, color: "#b9783f", r: 3 })), ...players.flatMap((p, i) => { const g = star(p, i); return g ? [{ x: g.x, z: g.z, onlyPlayer: p.hud.player, color: "#ffe27a", r: 6 + Math.sin(clock * 6) * 2, keep: true }] : []; })] : []), ...sim.sleds.filter(s => s.human < 0).map(s => ({ x: s.x, z: s.z, color: "#cfd8e6", r: 3.5 })), ...(outpost ? [{ x: outpost.x, z: outpost.z, color: "#35d07f", r: 7, keep: true }] : []), ...(level.route ? [{...MILL_GAS, color: "#35d07f", r: 7, keep: true }] : []), ...players.map(p => ({ keep: true, player: p.hud.player, yaw: p.walker.onFoot ? p.walker.facing : p.sled.yaw, x: p.walker.onFoot ? p.walker.x : p.sled.x, z: p.walker.onFoot ? p.walker.z : p.sled.z, color: `#${p.sled.color.toString(16).padStart(6, "0")}`, r: 11 }))]; map.draw(dots, players.map(p => p.hud));
  }
  for (const p of riderPanels) p?.tick(clock);
  stage.render(R, sim.time, clock, i => {
    const c = stage.views[i].cam;
    const room = town?.visits.view(i, c, aspect(i));
    if (room) {
      const hud = players[i].hud;
      hud.sight(null); hud.next(null, ""); hud.bearing(null);
      return room;
    }
    c.updateMatrixWorld(); stage.views[i].clear = !pose && clearRiderView(i); if (duo) booths.forEach((b, k) => { b.group.visible = k === i; }); const s = mode === "race" && players[i] && !players[i].sled.done ? players[i].sled : null; players[i]?.hud.bearing(s && sim.phase !== "over" ? bearing(s, raceTarget(s)) : null); powerups.show(sim, s && sim.phase !== "over" ? s : null, c, clock); gates.light(mode === "race" && !sim.course ? players[i]?.sled ?? null : null, clock); if (rings && sim.course) { rings.light(s, sim.time, clock); const r = s && rings.of(s); players[i]?.hud.next(s && s.dead <= 0 ? rings.mark(s, sim.time, c) : null, r?.kind === "finish" ? "Finish" : r?.kind === "blue" ? "Speed ring" : r?.kind === "swing" ? "Swinging ring" : "Next ring"); } else if (players[i]) { const G = world.track.gates.length, g = s ? gates.of(s) : 0; players[i].hud.next(s && !tom.helping(s) ? gates.mark(s, c) : null, level.route && g===G-1 ? "Finish line" : g ? `Checkpoint ${g} of ${G - (level.route ? 2 : 1)}` : s && s.laps >= sim.laps - 1 && s.along > 0 && s.passed > 1 ? "Finish line" : "Start line"); } if (mode === "ride") lanterns.light(i, c.position, clock); if (mode === "ride" && players[i]) { const p = players[i], g = p.zoom > 0 ? null : star(p, i); p.hud.next(g ? mark(g.x, g.y, g.z, p.walker.onFoot ? p.walker : p.sled, c) : null, g?.text ?? "", g?.close, p.pin && !p.zoom ? mark(p.pin.x, height(world, p.pin.x, p.pin.z) + 3, p.pin.z, p.walker.onFoot ? p.walker : p.sled, c) : null); players.forEach((q, k) => { const own = k === i && (q.zoom > 0 || q.walker.atEyes); q.walker.mesh.visible = q.thrown !== undefined || (kitty.driver !== k && q.walker.onFoot && !town?.visits.get(k) && !own); if (q.walker.mount) for (const m of q.walker.mount.meshes) m.visible = !own; }); } if (practice) practiceSight(i, c); if (mode === "pvp" && players[i]) sights(i, c); fx.px.value = innerHeight * stage.scale * R[i][3]; for (const k of camps) { k.camp.group.updateMatrixWorld(); k.camp.detail(Math.hypot(c.position.x - k.x, c.position.z - k.z)); } }, !!duo);
  players.forEach((p, i) => { const shot = p.shot; if (!shot) return; p.shot = undefined; p.flash = 0.5;
    if ("legend" in shot) return snapLegend(i, shot.legend, () => snapshot(canvas, R[i])); const url = snapshot(canvas, R[i]); if (url) keepPhoto(i, shot.bird, url, pictured(logbook.packs[i])); });
}
function clearRiderView(i: number) {
  if (mode === "build") return true;
  const p = players[i], w = p?.walker;
  if (!w || p.zoom || p.chair || kitty.driver === i || rangers.helping(i)) return false;
  if (w.onFoot) return mode === "ride" && !w.skis && !w.flight && !w.indoors;
  return !!world.trees.width && (mode === "ride" || mode === "race") && !p.sled.flight;
}
function lamp(i: number, r: { at: THREE.Vector3; yaw: number; size?: number }, dark = 1) { const size = r.size ?? 1; dir.set(Math.sin(r.yaw), -0.1, -Math.cos(r.yaw)).normalize(); lamps.pos[i].set(r.at.x + dir.x * 2.8 * size, r.at.y + 1.3 * size, r.at.z + dir.z * 2.8 * size, 2.4 * dark); lamps.dir[i].set(dir.x, dir.y, dir.z, 0); }

/** A fixed camera for taking pictures of the game (tools/play.ts); null in play. */
let pose: { from: [number, number, number]; at: [number, number, number]; fov: number } | null = null;
declare global { interface Window { cabinRacer: unknown } }
const summon = (who: Legend, i = 0) => {
  const p = players[i]; if (!p) return null; const on = p.walker.onFoot, { x, z } = on ? p.walker : p.sled, yaw = on ? p.walker.facing : p.sled.yaw;
  for (let k = 0; k < 16; k++) { const a = yaw + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 8; if (legends.summon(who, { human: i, x, z, vx: Math.sin(a) * 10, vz: -Math.cos(a) * 10 })) return legends.target(); }
  return null;
};
if (!HOSTED) window.cabinRacer = { get town() { return town; }, get animals() { return animals; }, logbook, summon, shifts, fleet, lifts, map, eric, outpost, santa, herd, herds, birds, hunt, spot, places, slide, kitty, set blow(t: number) { blow = t; }, controls, gates, level, wild, legends, lanterns, rangers, sim, stage, cabin, camps, calves, world, height: (x: number, z: number) => height(world, x, z), tom, booth, booths, start, go, build, home, STEP, get set() { return set; }, advance, set pose(p: typeof pose) { pose = p; }, get players() { return players; }, get mode() { return mode; }, get match() { return match; }, get fighters() { return fighters; }, get slowFrames() { return slowFrames; } };
await loading(0.97, "Warming up the engines");
if (first) dispatch(first); else home();
requestAnimationFrame(t => { last = t; tick(t); requestAnimationFrame(() => requestAnimationFrame(loaded)); });
