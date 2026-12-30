/** Plays the packed game with real key presses and saves pictures: `bun tools/play.ts [scene ...]`. LEVEL=creek, timber, sand or park picks another level; PHONE=1 is a phone on its side, for the touch scene. HORSES=1 plays any scene on horses. Real Chrome, or Safari's engine with BROWSER=webkit. */
import { chromium, webkit, type Page } from "playwright-core";
import { silence } from "./silence.ts";
const want = process.argv.slice(2), shots = `${import.meta.dir}/../shots`, bad: string[] = [];
const b = process.env.BROWSER === "webkit" ? await webkit.launch() : await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const phone = !!process.env.PHONE, p = await (await b.newContext(phone ? { viewport: { width: 932, height: 430 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 810 } })).newPage();
await silence(p);
/** Simulated controllers. The last argument of hold and tilt selects the rider. */
await p.addInitScript(() => {
  const w = window as unknown as Record<string, unknown>;
  const pads = [0,1].map(index => ({
    index, id: "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
    mapping: "standard", connected: true, timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({length:18}, () => ({value:0,pressed:false,touched:false})),
    vibrationActuator: { playEffect: () => { w.shakes = (w.shakes as number) + 1; return Promise.resolve("complete"); } },
  }));
  let count = 0;
  w.shakes = 0;
  Object.defineProperty(navigator, "getGamepads", { value: () => pads.slice(0,count) });
  w.padOn = (v: boolean, both=false) => {
    count = v ? (both ? 2 : 1) : 0;
    window.dispatchEvent(new Event(v ? "gamepadconnected" : "gamepaddisconnected"));
  };
  w.hold = (i: number, v: number, rider=0) => {
    const b = pads[rider].buttons[i]; b.value = v; b.pressed = v > 0.5;
  };
  w.tilt = (i: number, v: number, rider=0) => { pads[rider].axes[i] = v; };
});
p.setDefaultTimeout(15000); p.on("console", m => { if (m.type() === "error" || m.type() === "warning") bad.push(m.text().slice(0, 700)); }); p.on("pageerror", e => bad.push(`PAGE ${e.stack?.slice(0, 700)}`));
const level = process.env.LEVEL ?? "quay", url = new URL(process.env.URL ?? "file://" + encodeURI(`${import.meta.dir}/../Cabin Racer.html`)); url.searchParams.set("scene","1"); url.hash=level; await p.goto(url.href, {timeout:90000}); await p.waitForFunction("window.cabinRacer && !document.getElementById('load')", null, { timeout: 90000 }); console.log("GPU", await p.evaluate("(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL)})()"));
const pic = async (n: string) => { await p.screenshot({ path: `${shots}/${level === "quay" ? "" : level + "-"}${n}.jpg`, type: "jpeg", quality: 84, timeout: 15000 }); }, wait = (ms: number) => p.waitForTimeout(ms), green = async () => { await p.waitForFunction("cabinRacer.sim.mode==='race' && cabinRacer.sim.phase==='run'", null, { timeout: 12000 }); await wait(400); }, state = () => p.evaluate("(()=>{const g=cabinRacer;return JSON.stringify({mode:g.mode,phase:g.sim.phase,t:+g.sim.time.toFixed(1),scale:+g.stage.scale.toFixed(2),calls:g.stage.renderer.info.render.calls,mtri:+(g.stage.renderer.info.render.triangles/1e6).toFixed(2),p:g.players.map(q=>({v:Math.round(Math.hypot(q.sled.vx,q.sled.vz)*2.237),along:Math.round(q.sled.along),laps:q.sled.laps,place:q.sled.place,charge:+q.sled.charge.toFixed(2),foot:q.walker.onFoot,x:+q.sled.x.toFixed(0),z:+q.sled.z.toFixed(0)}))})})()") as Promise<string>;
const fps = async () => p.evaluate("new Promise(r=>{const t=[];let l=performance.now();const f=n=>{t.push(n-l);l=n;t.length<90?requestAnimationFrame(f):r((t.sort((a,b)=>a-b),`median ${t[45].toFixed(1)} ms, worst tenth ${t[81].toFixed(1)} ms`))};requestAnimationFrame(f)})") as Promise<string>;
const PAGES: [RegExp, string][] = [
  [/^(horses|assist[01]|laps|rivals|level|weather|night|boom)-|^fast$/, "race-setup"],
  [/^track-/, "choose-course"], [/^route-/, "choose-route"], [/^start-/, "choose-start"],
  [/^(players-|go-(rings|ski|cabin|school|pvp|prix)$)/, "more-modes"],
  [/^(controls[01]|split|swap|station|song)-/, "lobby-settings"], [/^book-/, "lobby-logbook"],
];
const pick = async (id: string) => {
  const it = p.locator(`#${id}`), page = PAGES.find(([ids]) => ids.test(id))?.[1];
  if (id.startsWith("map-book-") && !await it.isVisible()) await p.click("#map-journals");
  if (!page) return it.click();
  const tab = p.locator(`.home #${page}`); await tab.or(it).first().waitFor(); if (!await tab.count()) return it.click();
  await tab.click(); await it.click(); if (page !== "lobby-logbook" && !id.startsWith("go-")) await p.click("#lobby-play");
};
const controls = async () => { await p.click("#lobby-settings"); const v = await p.locator("[name=controls0]:checked").getAttribute("value"); await p.click("#lobby-play"); return v; };
const home = async () => { await p.evaluate("(()=>{const g=cabinRacer;g.pose=null;g.set.riders.forEach(r=>{r.built=true});g.set.met=true;" + (process.env.HORSES ? "g.set.horses=true;" : "") + "delete g.sim.step;g.home()})()"); await wait(300); };
/** A still camera at a spot given by an expression, looking at another. */
const pose = (from: string, at: string, fov = 40) => p.evaluate(`(()=>{const g=cabinRacer,c=g.cabin.y,h=(x,z,up)=>[x,g.height(x,z)+up,z];g.pose={from:${from},at:${at},fov:${fov}}})()`), bare = (on: boolean) => p.evaluate(`document.getElementById("ui").style.visibility=${on ? '"hidden"' : '""'}`);
const js = (s: string) => p.evaluate(s), press = async (i: number, ms = 90) => { await js(`hold(${i},1)`); await wait(ms); await js(`hold(${i},0)`); await wait(60); }, focus = () => js("document.activeElement?.id || document.activeElement?.textContent") as Promise<string>;
const box = async (at: string, n = 0) => { const r = await p.locator(at).nth(n).boundingBox(); if (!r) throw Error(at + " is not on the screen"); return r; };
type Rect = Awaited<ReturnType<typeof box>>;
const holds = (name: string, a: Rect, b: Rect) => { if (a.x < b.x - 1 || a.y < b.y - 1 || a.x + a.width > b.x + b.width + 1 || a.y + a.height > b.y + b.height + 1) throw Error(`${name} outside its rider’s view`); };
const mapsFit = async (places: [number, number, number, number][]) => {
  const { width, height } = p.viewportSize()!;
  for (const [i, [x, y, w, h]] of places.entries()) {
    const hud = await box(".hud", i), panel = await box(`.rider-panel[data-seat="${i}"]`);
    if ([hud.x - x * width, hud.y - y * height, hud.width - w * width, hud.height - h * height].some(d => Math.abs(d) > 1)) throw Error(`Rider ${i + 1} has the wrong part of the screen: ${JSON.stringify(hud)}`);
    holds("map", panel, hud);
    const aspect = await js(`cabinRacer.stage.views[${i}].cam.aspect`) as number;
    if (!Number.isFinite(aspect) || Math.abs(aspect - hud.width / hud.height) > 0.001) throw Error(`Camera ${i + 1} does not fit its view`);
    for (const name of level === "real" ? ["close", "pin", "hunt"] : ["close", "pin"]) holds(name, await box(`#rider-${i}-${name}`), panel);
  }
};
const beat = () => js("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))");
const tap = (button: number, rider: number, seen: string) => js(`new Promise((done,fail)=>{
  const end=performance.now()+15000, drop=()=>hold(${button},0,${rider}), look=()=>{
    if(${seen}){drop();requestAnimationFrame(()=>requestAnimationFrame(done));}
    else if(performance.now()>end){drop();fail(Error(${JSON.stringify(`Player ${rider + 1}, button ${button}: never saw ${seen}`)}));}
    else requestAnimationFrame(look);
  };
  hold(${button},1,${rider});requestAnimationFrame(look)})`);
/** Put player 1 at a spot of the trail, `side` metres from its middle, at speed `v`. */
const placeMe = (i: number, side: number, v: number) => js(`(()=>{const g=cabinRacer,q=g.players[0];g.sim.place(q.sled,${i},${side});q.sled.safe=0;q.sled.vx=Math.sin(q.sled.yaw)*${v};q.sled.vz=-Math.cos(q.sled.yaw)*${v};q.chase.reset()})()`);
const scenes: Record<string, (p: Page) => Promise<void>> = {
  /** The PS5 controller: menus, driving, throwing, pause, unplugging. */
  /** The joined map (LEVEL=valley): from the air, along the trail at speed, and the Outpost. */
  async valley() {
    console.log("ready after", await js("Math.round(performance.now())"), "ms"); await pick("players-1"); await pick("weather-fair"); await pic("valley-menu"); await p.click("#go-ride"); await wait(1200); await pic("valley-start"); await bare(true);
    for (const [n, from, at] of [["south", "h(1500,900,900)", "h(1300,-1600,0)"], ["slo", "h(3560,-1690,70)", "h(3450,-1890,0)"], ["peak", "h(1500,-2600,260)", "h(2600,-4000,60)"], ["sand", "h(-1000,-100,220)", "h(-2200,-900,40)"], ["corner", "h(1900,-2700,160)", "h(1950,-3300,20)"], ["west", "h(200,-1300,400)", "h(-700,-1700,0)"]]) { await pose(from, at, 55); await wait(1500); await pic("valley-" + n); }
    await js("cabinRacer.pose=null"); await bare(false);
    for (const [n, x, z] of [["dam", 1197, -322], ["pumps", 3345, -1868], ["park", 260, -2700], ["lake", -704, -1658]] as const) { const i = await js(`(()=>{const t=cabinRacer.world.track;let b=0,d=1e18;for(let i=0;i<t.n;i++){const e=(t.x[i]-(${x}))**2+(t.z[i]-(${z}))**2;if(e<d){d=e;b=i}}return b})()`) as number; await placeMe(i, 0, 30); await p.keyboard.down("w"); await wait(1500); console.log(n, await fps()); await pic("valley-ride-" + n); await p.keyboard.up("w"); }
  },
  /** Gas at the Outpost (LEVEL=valley): the arrows, running low, running dry, and filling up with the keys that a player has. */
  async gas() {
    const s = "cabinRacer.players[0].sled", k = "cabinRacer.players[0].tank", said = async (n: string) => console.log(n, "|", await js(`${k}.left.toFixed(2)`), "|", await p.locator(".fuel").textContent(), "|", await p.locator(".words").textContent(), "|", await p.locator(".next .far").textContent(), await p.locator(".next .gate").textContent()), sign = async (n: string, i: number, back: number) => { await placeMe(i - back, 0, 0); await wait(700); await pic("gas-sign-" + n); };
    if (!phone) await pick("players-1"); await pic("gas-menu"); await p.locator("#go-ride").click(); await wait(5200); await said("start"); await pic("gas-start"); await sign("turn", 635, 22); await sign("miles", 10200, 22); await sign("near", 11700, 14);
    await js(`${k}.left=0.26`); await placeMe(10600, 0, 30); await p.keyboard.down("w"); await wait(3500); await js(`${k}.left=0.249`); await wait(900); await said("low"); await pic("gas-low"); await js(`${k}.left=0.0005`); await wait(2500); await said("empty"); console.log("mph when empty", await js(`Math.round(Math.hypot(${s}.vx,${s}.vz)*2.237)`)); await pic("gas-empty"); await wait(5500); await said("splash"); await p.keyboard.up("w");
    const see = async (n: string, from: string, at: string, fov = 50) => { await bare(true); await pose(from, at, fov); await wait(700); await pic("gas-" + n); await js("cabinRacer.pose=null"); await bare(false); };
    await js(`(()=>{const g=cabinRacer;g.sim.put(${s},3441,-1842,0);${s}.vx=0;${s}.vz=-12;g.players[0].chase.reset()})()`); await wait(500); await pic("gas-pull-up"); await js(`(()=>{const g=cabinRacer;g.sim.put(${s},3441,-1855.5,0);${s}.vx=${s}.vz=0})()`); await wait(1200); await said("filling"); await pic("gas-filling"); console.log("place", await js(`[${s}.x,${s}.z].map(Math.round).join()`)); await see("pumps", "h(3458,-1838,7)", "h(3440,-1864,3)"); await see("loretta", "h(3443,-1853,2.6)", "h(3440,-1861.6,1.9)", 34); await see("lodge", "h(3478,-1850,14)", "h(3480,-1898,4)", 62); await see("yard", "h(3400,-1790,30)", "h(3465,-1880,2)", 50);
    await wait(3500); await said("full"); await pic("gas-full"); await p.keyboard.press("e", { delay: 80 }); await wait(400); await js("cabinRacer.players[0].walker.put(3441.5,-1857.5,-0.4)"); await wait(900); console.log("prompt", await p.locator(".prompt").textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(400); await said("asked"); await pic("gas-talk");
    await js("cabinRacer.set.horses=true;cabinRacer.start('ride')"); await wait(900); console.log("gauge on horses", await p.locator(".gas").isVisible()); await js("cabinRacer.set.horses=false");
  },
  /** Flying at the lodge of the Outpost (LEVEL=valley), too close to climb: its wall stops you, above the roof nothing does. */
  async lodge() {
    const s = "cabinRacer.players[0].sled"; await pick("players-1"); await p.locator("#go-ride").click(); await wait(900);
    for (const up of [3, 14]) { await js(`(()=>{const g=cabinRacer,s=${s};g.sim.put(s,3485,-1800,0);g.sim.wings(s)})()`); await wait(1700); await js(`(()=>{const g=cabinRacer,s=${s};s.x=3485;s.z=-1884;s.yaw=0;s.y=g.height(3485,-1898)+${up};s.flight.v=45;s.flight.pitch=s.flight.turn=0;g.players[0].chase.reset()})()`); let end = ""; for (let k = 0; k < 60 && !end; k++) { await wait(50); end = await js(`!${s}.flight?"stopped at "+${s}.z.toFixed(1):${s}.z<-1915?"flew over, "+(${s}.y-cabinRacer.height(3485,-1898)).toFixed(1)+" m up":""`) as string; } console.log(`lodge from ${up} m:`, end || "never got there"); await pic("lodge-" + up); await wait(3500); }
  },
  /** The joined map for two (LEVEL=valley): one low on gas far away, the other at the pump; and the arrow sign from close by. */
  async gastwo() {
    const at = await js("(()=>{const q=cabinRacer.outpost.root.children.find(c=>c.type==='Mesh'&&c.geometry.type==='PlaneGeometry');return [q.position.x,q.position.y,q.position.z,q.rotation.y]})()") as number[], [x, y, z, a] = at;
    await pick("players-2"); await pick("split-columns"); await p.click("#go-ride"); await wait(900); await js("(()=>{const g=cabinRacer,[a,b]=g.players;g.sim.place(a.sled,4000,0);a.tank.left=0.2;g.sim.put(b.sled,3441,-1855.5,0);b.sled.vx=b.sled.vz=0;b.chase.reset();a.chase.reset()})()"); await wait(1600); await pic("gastwo-columns"); console.log("two", await fps()); await home(); await pick("split-rows"); await p.click("#go-ride"); await wait(900); await pic("gastwo-rows");
    await bare(true); await pose(`[${x}+Math.sin(${a})*15,${y}+2,${z}+Math.cos(${a})*15]`, `[${x},${y},${z}]`, 50); await wait(500); await pic("gastwo-sign"); await js("cabinRacer.pose=null"); await bare(false);
  },
  /** The buffalo on Hahns Peak, seen from the start of this map and close by. */
  async peak() {
    await pick("players-1"); await pick("weather-fair"); await p.click("#go-ride"); await wait(900); await bare(true);
    for (const [name, back, fov] of [["far", 1, 50], ["near", 0, 40]] as const) { await js(`(()=>{const g=cabinRacer,b=g.stage.scene.getObjectByName("buffalo").position,s=g.players[0].sled,far=Math.hypot(b.x-s.x,b.z-s.z),k=${back}?1:Math.min(1,g.stage.scene.getObjectByName("buffalo").scale.x*26/far);g.pose={from:[b.x+(s.x-b.x)*k,${back}?s.y+14:b.y+g.stage.scene.getObjectByName("buffalo").scale.x*6,b.z+(s.z-b.z)*k],at:[b.x,b.y+g.stage.scene.getObjectByName("buffalo").scale.x*2,b.z],fov:${fov}}})()`); await wait(900); await pic(`peak-${name}`); }
    await js("cabinRacer.pose=null"); await bare(false); await pick("weather-storm").catch(() => {});
  },
  /** Tom Collins full length on his stand, riding ahead in the lesson, and the lesson that asks for R1 and R2. */
  async tom() {
    await pick("players-1"); await js("padOn(true)"); await p.click("#go-race"); await wait(500); await bare(true); await js("(()=>{const g=cabinRacer,t=g.world.track,s=g.tom.spot,y=g.height(s.x,s.z)+.95,tx=t.tx[6],tz=t.tz[6];g.sim.count=1e6;g.pose={from:[s.x+tx*9+tz*3,y+3,s.z+tz*9-tx*3],at:[s.x,y+1.6,s.z],fov:34}})()"); await wait(700); await pic("tom-stand"); await js("cabinRacer.pose=null"); await bare(false); await js("cabinRacer.home()"); await wait(300);
    await pick("go-school"); await wait(2500); await pic("tom-lesson"); await js("(()=>{const l=cabinRacer.players[0].lesson;l.at=7})()"); await wait(2500); await pic("tom-ask"); await js("hold(5,1);hold(7,1)"); await wait(150); await js("hold(5,0);hold(7,0)"); await wait(900); await pic("tom-tow"); console.log("called", await js("cabinRacer.players[0].lesson.at+' '+cabinRacer.tom.helping(cabinRacer.players[0].sled)")); await js("padOn(false)");
  },
  /** The buttons as they are drawn: the menu, the pause sheet, the lesson, on foot, and calling with R1 and R2. */
  async caps() {
    await pick("players-1"); await js("padOn(true)"); await wait(200); await press(15); await wait(400); await press(13); await wait(400); await pic("caps-menu"); await p.click("#lobby-settings"); await p.click("#how > summary"); await wait(300); await pic("caps-how"); await p.click("#lobby-play");
    await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 0); await wait(600); await press(3); await wait(900); await pic("caps-foot"); const far = () => js("(()=>{const q=cabinRacer.players[0];return Math.round(Math.hypot(q.sled.x-q.walker.x,q.sled.z-q.walker.z))+' m, on foot '+q.walker.onFoot})()");
    await js("(()=>{const s=cabinRacer.players[0].sled,g=cabinRacer.sim;g.place(s,360,0)})()"); await wait(500); console.log("sled away", await far()); await pic("caps-call"); await js("hold(5,1);hold(7,1)"); await wait(200); await js("hold(5,0);hold(7,0)"); await wait(4500); console.log("after R1+R2", await far()); await press(9); await wait(400); await pic("caps-pause"); await js("padOn(false)");
  },
  async gaze() {
    await pick("players-1"); await js("padOn(true)"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 0); await wait(900); console.log("parked", await view()); await aim(1, 0, 500); console.log("right", await view()); await pic("gaze-right"); await wait(1200); console.log("still parked", await view()); await aim(-1, 0, 1000); console.log("left", await view()); await js("hold(11,1)"); await wait(200); console.log("R3", await view()); await js("hold(11,0)"); await wait(200); console.log("R3 let go", await view());
    await aim(0, -1, 500); console.log("stick up", await view()); await pic("gaze-up"); await aim(0, 1, 900); console.log("stick down", await view()); await pic("gaze-down"); await aim(1, 0, 400); await js("hold(7,1)"); await wait(2500); console.log("driving off", await view()); await js("tilt(2,1)"); await wait(400); console.log("right at speed", await view()); await pic("gaze-speed"); await js("tilt(2,0)"); await wait(1800); console.log("let go at speed", await view()); await js("hold(7,0)");
  },
  /** Flying in the free ride: three times Circle, climb, roll, loop, down again; then the same on a horse. */
  async fly() {
    const at = () => js("(()=>{const g=cabinRacer,p=g.players[0],w=p.walker,q=w.onFoot?w:p.sled,f=w.onFoot?w.flight:p.sled.flight;return f?`${Math.round(q.y-g.height(q.x,q.z))} m up, ${Math.round(f.v)} m/s, pitch ${f.pitch.toFixed(2)}`:'on the snow'})()"), thrice = async () => { for (let k = 0; k < 3; k++) { await press(1, 70); await wait(90); } }, trick = async (axis: number, v: number, name: string, ...when: number[]) => { await js(`tilt(${axis},${v})`); await wait(120); await press(1, 60); await js(`tilt(${axis},0)`); for (const [k, ms] of when.entries()) { await wait(ms); await pic(`${name}-${k + 1}`); } };
    await pick("players-1"); await js("padOn(true)"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 20); await js("hold(7,1)"); await wait(900); await thrice(); console.log("after three presses:", await at()); await wait(500); await pic("fly-off"); await js("tilt(1,1)"); await wait(1800); await js("tilt(1,0)"); console.log("stick back:", await at()); await wait(900); await pic("fly-level"); await trick(0, 1, "fly-roll", 120, 150); await wait(900); await js("hold(0,1)"); await wait(900); await pic("fly-boost"); console.log("boost:", await at()); await js("hold(0,0)"); await trick(1, 1, "fly-loop", 250, 350, 350); await wait(1200); console.log("tricks:", await js("cabinRacer.players[0].sled.score")); await js("tilt(0,1)"); await wait(900); await pic("fly-turn"); await js("tilt(0,0);tilt(1,-1)"); await wait(500); await pic("fly-low"); console.log("stick forward:", await at()); await js("tilt(1,0);hold(7,0)"); await thrice(); await wait(5000); console.log("three presses again:", await at());
    await js("(()=>{const g=cabinRacer,w=g.players[0].walker,h=g.herd.all[0];g.players[0].sled.parked=true;w.put(h.x+1.5,h.z,0);w.saddle(h)})()"); await wait(500); await thrice(); await js("tilt(1,1)"); await wait(1600); await js("tilt(1,0)"); await wait(600); await pic("fly-horse"); console.log("horse:", await at()); await trick(0, -1, "fly-horse-roll", 200); await wait(900); await trick(1, 1, "fly-horse-loop", 500); await wait(1500); await thrice(); let t = 0; while (t < 8 && await js("!!cabinRacer.players[0].walker.flight")) { await wait(250); t += 0.25; } console.log("horse landed after", t, "s:", await at()); await pic("fly-horse-down"); await js("padOn(false)");
  },
  /** The rainbow horses of the garage in the air: HORSES=1. */
  /** Into a tree on purpose: a sled, then a farm horse. */
  /** Buried and out of bounds in a race: Tom comes once and takes you home. And how often the controller shakes meanwhile, on a clean ride and in overdrive. */
  async onetrip() {
    await pick("players-1"); await js("padOn(true)"); await p.click("#go-race"); await green(); const s = "cabinRacer.players[0].sled", shakes = async (what: string, ms: number) => { const a = Number(await js("shakes")); await wait(ms); console.log(what, "shakes:", Number(await js("shakes")) - a); };
    await robot(); await shakes("four seconds of racing,", 4000); await js("delete cabinRacer.sim.step");
    await js(`(()=>{const g=cabinRacer,t=g.world.track,s=${s},k=190;g.sim.put(s,t.x[k]-t.tz[k]*90,t.z[k]+t.tx[k]*90,Math.atan2(t.tx[k],-t.tz[k]));s.surface="snow";window.seen=[];let was="";window.spy=setInterval(()=>{const now=[g.tom.busy?"Tom here":"no Tom",s.buried?"buried":"free",s.out>60?"out of bounds":"on the trail"].join(", ");if(now!==was){was=now;window.seen.push(((performance.now()-window.t0)/1000).toFixed(1)+" s "+now)}},16);window.t0=performance.now()})()`); await wait(150); await js(`cabinRacer.sim.bury(${s})`); await wait(200); await js("hold(5,1);hold(7,1)"); await wait(700); await js("hold(5,0);hold(7,0)"); await wait(900); await pic("onetrip-rope"); const a = Number(await js("shakes"));
    let n = 0; while (n++ < 60 && await js(`${s}.buried`)) await press(3, 40); await wait(250); await pic("onetrip-home"); console.log("digging shakes:", Number(await js("shakes")) - a); await wait(900); await pic("onetrip-trail"); await wait(3500); console.log((await js("clearInterval(spy),seen.join('\\n')")));
    await js(`(()=>{const s=${s};cabinRacer.sim.place(s,300,0);s.charge=.05;s.heat=0})()`); await js("hold(7,1)"); await wait(600); await js("hold(0,1)"); await wait(200); console.log("mode", await js(`${s}.mode`)); await shakes("a second of overdrive,", 1000); await js("hold(0,0);hold(7,0);padOn(false)");
  },
  async flycrash() {
    await pick("players-1"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 20); await js("(()=>{const g=cabinRacer;g.sim.wings(g.players[0].sled)})()"); await wait(1700); await pic("flycrash-hint");
    const aim = (who: string) => js(`(()=>{const g=cabinRacer,t=g.world.trees,q=${who};let k=0;for(;k<t.n;k++)if(!t.kind[k]&&t.size[k]>1.1&&Math.hypot(t.x[k],t.z[k])<700&&Math.hypot(t.x[k],t.z[k])>120&&t.gone[k]<=t.now){let ok=true;for(let d=-20;d<=62&&ok;d+=4)if(g.height(t.x[k],t.z[k]+d)>t.y[k]+2)ok=false;for(let j=0;j<t.n&&ok;j++)if(j!==k&&Math.abs(t.x[j]-t.x[k])<8&&t.z[j]-t.z[k]<75&&t.z[j]-t.z[k]>-30)ok=false;if(ok)break}q.x=t.x[k];q.z=t.z[k]+60;q.y=t.y[k]+6*t.size[k];q.yaw=0;q.flight.pitch=0;return k})()`);
    const s = "cabinRacer.players[0].sled", w = "cabinRacer.players[0].walker"; console.log("tree", await aim(s)); await wait(900); await pic("flycrash-before"); let n = 0; while (n++ < 60 && !(await js(`${s}.dead>0`))) await wait(40); await pic("flycrash-hit"); await wait(700); await pic("flycrash-after"); console.log("wrecked:", await js(`${s}.dead>0`)); while (n++ < 200 && await js(`${s}.dead>0`)) await wait(50); await wait(900); await pic("flycrash-again"); console.log("on the snow again:", await js(`[!${s}.flight,${s}.grounded,${s}.y].join()`));
    await js(`(()=>{const g=cabinRacer,w=${w},h=g.herd.all[0];${s}.parked=true;w.put(h.x+1.5,h.z,0);w.saddle(h);w.fly()})()`); await wait(1800); console.log("tree", await aim(w)); n = 0; while (n++ < 90 && !(await js(`!!${w}.flight?.falling`))) await wait(30); await pic("flycrash-horse"); await wait(200); await pic("flycrash-horse-fall"); while (n++ < 200 && await js(`!!${w}.flight`)) await wait(40); await wait(300); await pic("flycrash-horse-down"); console.log("horse up again, rider on it:", await js(`[!${w}.flight,!!${w}.mount].join()`));
  },
  async flyrainbow() { await pick("players-1"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 20); await js("(()=>{const g=cabinRacer;g.sim.wings(g.players[0].sled)})()"); await p.keyboard.down("KeyW"); await wait(1800); await p.keyboard.up("KeyW"); await wait(600); await p.keyboard.down("KeyW"); await wait(60); await p.keyboard.press("Space", { delay: 50 }); await p.keyboard.up("KeyW"); await wait(500); await pic("flyrainbow-loop"); await wait(1300); await pic("flyrainbow"); },
  /** Bird calls: stand below each kind for a while and count the recordings that start, by length. */
  async calls() {
    await js("(()=>{const o=AudioBufferSourceNode.prototype,f=o.start;window.heard=[];o.start=function(...a){if(this.buffer)window.heard.push(+this.buffer.duration.toFixed(2));return f.apply(this,a)}})()"); await pick("players-1"); await p.click("#go-ride"); await wait(900); await p.keyboard.press("KeyE"); await wait(700);
    const long = await js("(async()=>{const a=JSON.parse(document.getElementById('recordings').textContent),c=new AudioContext(),o={};for(const k in a)if(k.startsWith('bird.'))o[k.slice(5)]=+(await c.decodeAudioData(Uint8Array.from(atob(a[k]),x=>x.charCodeAt(0)).buffer)).duration.toFixed(2);return o})()") as Record<string, number>; console.log("recordings, seconds:", JSON.stringify(long));
    const n = await js("cabinRacer.birds.all.length") as number; /* One of each kind after the other: the same recording never starts twice within two seconds. */ const kind = await js("cabinRacer.birds.all.map(b=>b.kind)") as number[], order = [...Array(n).keys()].sort((a, b) => kind.slice(0, a).filter(k => k === kind[a]).length - kind.slice(0, b).filter(k => k === kind[b]).length || kind[a] - kind[b]); let some = 0; /* The first ten with the dice fixed, so that every kind is heard. Then all thirty as they come: about one in five. */ for (const [k, i] of [...order.slice(0, 10), ...order].entries()) { await js(`(()=>{const g=cabinRacer,b=g.birds.all[${i}],w=g.players[0].walker;window.dice??=Math.random;Math.random=${k < 10 ? "()=>.1" : "window.dice"};w.put(b.x+6,b.z+6,0);b.met=false;window.heard.length=0})()`); await wait(k < 10 ? 1300 : 350); const got = await js("window.heard") as number[]; if (k >= 10) { if (Object.values(long).some(q => got.some(g => Math.abs(q - g) < 0.02))) some++; continue; } console.log(`bird ${i}, kind ${kind[i]}:`, Object.entries(long).filter(([, s]) => got.some(q => Math.abs(q - s) < 0.02)).map(([k]) => k).join(", ") || "silent"); } console.log(`visits with a call: ${some} of ${order.length}`);
  },
  /** The map: both players, the finish line and the cabin, close by for a look. */
  async map() {
    const verify = async (players: number) => {
      const maps = p.locator(".hud button.map");
      if (await maps.count() !== players) throw Error("Expected one map per rider");
      for (let i = 0; i < players; i++) {
        const button = maps.nth(i), pane = await p.locator(".hud").nth(i).boundingBox(), box = await button.boundingBox();
        if (!box || !pane || box.x < pane.x || box.y < pane.y || box.x + box.width > pane.x + pane.width || box.y + box.height > pane.y + pane.height) throw Error("Map outside rider " + (i + 1));
        const name = players === 1 ? "map-one-near" : "map-two-near-" + (i + 1);
        await button.screenshot({ path: `${shots}/${level === "quay" ? "" : level + "-"}${name}.png` });
        await button.click();
        if (players === 1) { await p.waitForSelector("#map-screen .whole"); await pick("close-map"); continue; }
        const panel = p.locator(".hud").nth(i).locator(`.rider-panel[data-seat="${i}"]`); await panel.locator(".whole").waitFor();
        if (await p.locator("#map-screen").count() || await p.locator(".rider-panel").count() !== 1) throw Error("Expected only the map of rider " + (i + 1));
        await pick(`rider-${i}-close`); await panel.waitFor({ state: "detached" });
      }
    };
    await pick("players-1"); await pick("go-ride"); await wait(900); await placeMe(300, 0, 0); await wait(500);
    await pic("map-one"); await verify(1); await home();
    await pick("players-2"); await pick("go-race"); await green(); await robot(); await skip(9); await wait(300);
    await pic("map-two"); await verify(2); await home(); await pick("players-1");
  },
  /** Two sticks on foot: the right one turns the view, the left one walks where you point. Then downhill on skis. */
  async sticks() {
    const at = () => js("(()=>{const w=cabinRacer.players[0].walker;return `view ${(w.facing*57.3).toFixed(0)}, body ${(w.yaw*57.3).toFixed(0)}, ${w.speed.toFixed(1)} m/s`})()"); await pick("players-1"); await js("padOn(true)"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 0); await wait(500); await press(3); await wait(900); console.log("on foot:", await at()); await aim(1, 0, 500); console.log("right stick:", await at()); await js("tilt(1,-1)"); await wait(900); console.log("left stick up:", await at()); await pic("sticks-up"); await js("tilt(1,0);tilt(0,1)"); await wait(900); console.log("left stick right:", await at()); await pic("sticks-right"); await js("tilt(0,0);tilt(1,1)"); await wait(900); console.log("left stick down:", await at()); await pic("sticks-down"); await js("tilt(1,0)"); await wait(900); console.log("let go:", await at());
    await js("(()=>{const g=cabinRacer,w=g.players[0].walker;let b=[0,0,-1e9];for(let x=-700;x<=700;x+=40)for(let z=-700;z<=700;z+=40){const h=g.height(x,z);if(h>b[2])b=[x,z,h]}w.put(b[0],b[1],0);w.ski(true);window.aimer=setInterval(()=>{let l=1e9,a=0;for(let k=0;k<24;k++){const t=k*Math.PI/12,h=g.height(w.x+Math.sin(t)*45,w.z-Math.cos(t)*45);if(h<l){l=h;a=t}}if(w.speed<50)w.yaw=a},400)})()"); await js("hold(1,1)"); let top = 0; for (let k = 0; k < 60; k++) { await wait(150); const [v, down] = await js("(()=>{const w=cabinRacer.players[0].walker;return [w.speed*2.237,w.down]})()") as number[]; if (v > 90 && top <= 90) await pic("ski-fast"); top = Math.max(top, v); if (down > 0.5 && top > 100) { await pic("ski-crash"); break; } } console.log("top speed on skis:", Math.round(top), "mph"); await js("clearInterval(window.aimer);hold(1,0);padOn(false)");
  },
  async gazefoot() {
    await pick("players-1"); await js("padOn(true)"); await p.click("#go-ride"); await wait(900); await placeMe(300, 0, 0); await wait(500); await press(3); await wait(900); console.log("on foot", await js("cabinRacer.players[0].walker.onFoot"), await view()); await aim(1, 0, 500); console.log("right", await view()); await pic("gaze-foot"); await aim(0, -1, 400); console.log("stick up", await view()); await js("tilt(1,-1)"); await wait(2000); console.log("walking", await view()); await js("tilt(1,0)"); await js("hold(6,1)"); await wait(700); const a = await js("cabinRacer.players[0].aim.yaw"); await js("tilt(2,1)"); await wait(300); console.log("binoculars still turn", await js("cabinRacer.players[0].aim.yaw") !== a); await js("tilt(2,0);hold(6,0);padOn(false)");
  },
  async mapviews() {
    await js("padOn(true)");
    const inspect = async (view:string) => {
      await p.waitForSelector(view);
      await press(17); await p.waitForSelector("#map-screen .whole",{timeout:3000});
      await pick("map-book-0"); await p.waitForSelector(".logbook");
      await press(17); await p.waitForSelector("#map-screen",{state:"detached"});
      if (await p.locator(".logbook").count() || !await p.locator(view).isVisible()) throw Error("Lost view "+view);
    };
    await pick("players-1"); await pick("rider0"); await inspect("#name"); await p.keyboard.press("Escape");
    await pick("go-cabin"); await inspect(".cabin"); await p.keyboard.press("Escape");
    await js("cabinRacer.set.met=false"); await pick("go-race"); await inspect("#yes");
    await p.getByText("I know how to ride",{exact:true}).click();
    await p.waitForSelector("#map-button");
    console.log("Touchpad returned from map and inventory to rider builder, cabin and Tom's greeting");
  },
  async mapkeys() {
    if (phone) return;
    await js("padOn(false)");
    await pick("players-2"); await pick("split-rows"); await pick("go-ride");
    await p.waitForFunction("cabinRacer.controls.kinds.join() === 'keys,keys' && cabinRacer.players.length === 2 && cabinRacer.controls.playing");
    await p.keyboard.press("m"); await p.waitForSelector("#rider-0-map");
    await p.keyboard.press("'"); await p.waitForSelector("#rider-1-map");
    await p.keyboard.press("d"); await p.waitForSelector("#rider-0-inventory.seat-focus");
    await p.keyboard.press("e"); await p.waitForSelector('.rider-panel[data-seat="0"][data-page="inventory"]');
    await p.waitForSelector('.rider-panel[data-seat="1"][data-page="map"]');
    await p.keyboard.press("Space"); await p.waitForSelector("#rider-0-map", { state: "detached" });
    await p.keyboard.press("m"); await p.waitForSelector("#rider-0-map");
    const size = p.viewportSize()!;
    try {
      await p.setViewportSize({ width: 568, height: 320 });
      await pic("two-maps-568");
      await mapsFit([[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]);
    } finally { await p.setViewportSize(size); }
    await p.keyboard.press("Slash"); await p.waitForSelector("#rider-1-map", { state: "detached" });
    await p.waitForSelector("#rider-0-map");
    console.log("Each keyboard half opens, navigates and closes its own map");
  },
  async sides() {
    if (phone) return;
    const reload = async () => { await p.reload({ timeout: 90000 }); await p.waitForFunction("window.cabinRacer && !document.getElementById('load')", null, { timeout: 90000 }); };
    const size = p.viewportSize()!;
    const saved = await p.evaluate(() => localStorage.getItem("cabin-racer"));
    try {
      await p.evaluate(() => localStorage.removeItem("cabin-racer"));
      await reload(); await home();
      await pick("players-2"); await pick("go-ride");
      await p.waitForFunction("cabinRacer.players.length === 2 && cabinRacer.controls.playing");
      await p.keyboard.press("m"); await p.keyboard.press("'");
      await p.waitForSelector("#rider-0-map"); await p.waitForSelector("#rider-1-map");
      for (const view of [size, { width: 320, height: 568 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
        await p.setViewportSize(view); await pic(`sides-${view.width}`);
        await mapsFit([[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]);
      }
      for (const i of [0, 1]) {
        const button = (name: string) => p.locator(`#rider-${i}-${name}`);
        await button("pin").click();
        await button(i ? "right" : "left").click();
        await button("pin").click(); await button("close").click();
        await p.locator(".hud .next.pin").nth(i).waitFor();
        holds("pin distance", await box(".hud .next.pin", i), await box(".hud", i));
      }
      await pic("sides-pins");
    } finally {
      await p.setViewportSize(size);
      await p.evaluate(value => value === null ? localStorage.removeItem("cabin-racer") : localStorage.setItem("cabin-racer", value), saved);
      await reload();
    }
    console.log("A fresh profile starts side by side, with each camera, map and pin in its own half");
  },
  async pads() {
    const panel = (i: number, page: string) => `document.querySelectorAll(".hud")[${i}].querySelector('.rider-panel[data-seat="${i}"][data-page="${page}"]')`, shut = (i: number) => `!document.querySelector('.rider-panel[data-seat="${i}"]')`;
    const must = async (test: string, wrong: string) => { if (!await js(test)) throw Error(wrong); };
    const run = async () => { const t = await js("cabinRacer.sim.time") as number; await p.waitForFunction(`cabinRacer.sim.time>${t}+.3`); };
    const drive = async (i: number) => { await js(`mark();hold(7,1,${i})`); await p.waitForFunction(`travel(${i})>10`); };
    await js("padOn(true,true)"); await pick("players-2"); await pick("split-columns"); await pick("swap-0"); await pick("go-ride");
    await p.waitForFunction("cabinRacer.controls.kinds.join() === 'pad,pad' && cabinRacer.players.length===2 && cabinRacer.controls.playing");
    await js(`(()=>{
      const g=cabinRacer;
      window.rigs=g.players.map(p=>p.sled);
      rigs.forEach((s,i)=>g.sim.place(s,300+i*60,0));
      window.mark=()=>{window.first=rigs.map(s=>[s.x,s.z])};
      window.travel=i=>Math.hypot(rigs[i].x-first[i][0],rigs[i].z-first[i][1]);
    })()`);
    await drive(1); await must("travel(0)<1 && rigs[0].throttle===0", "Second pad moved rider one");
    const idle = "rigs[1].throttle===0 && rigs[1].mode===0 && rigs[1].balls===3";
    await tap(17, 1, panel(1, "map")); await run(); await must(idle, "Rider two rides on behind their map");
    await must(`${shut(0)} && !document.querySelector("#map-screen,#resume")`, "The map of rider two is not theirs alone");
    await tap(17, 1, shut(1)); await run(); await must(idle, "Gas held through the map moved rider two");
    await tap(17, 1, panel(1, "map")); await tap(17, 0, panel(0, "map")); await run(); await pic("two-maps");
    await must(`(()=>{const [a,b]=[${panel(0, "map")},${panel(1, "map")}].map(e=>e.getBoundingClientRect());return a.width>0&&b.width>0&&a.right<=innerWidth/2+1&&b.left>=innerWidth/2-1})()`, "A map is not on its rider's side");
    await tap(1, 0, shut(0)); await must(`!!${panel(1, "map")}`, "Player 1 closed the map of player 2");
    await tap(2, 1, panel(1, "inventory")); await run(); await must(idle, "Switching to the inventory reached the sled of rider two");
    await drive(0); await tap(2, 0, "rigs[0].balls<2.5"); await js("hold(7,0,0)");
    await must(`!!${panel(1, "inventory")} && ${idle}`, "Player 1 disturbed player 2");
    await tap(1, 1, shut(1)); await run(); await must(idle, "Buttons held through the inventory reached rider two");
    await js("hold(7,0,1)"); await beat(); await drive(1); await js("hold(7,0,1)"); await pic("two-pads");
    console.log("Each pad opened, switched and closed its own map while the other rider rode and threw");
    await tap(17, 0, panel(0, "map")); await tap(17, 1, panel(1, "map")); await js("padOn(true)");
    await p.waitForSelector("#resume");
    if (await p.locator("#map-screen,.rider-panel").count()) throw Error("Map obscures reconnect prompt");
    const time = await js("cabinRacer.sim.time"); await wait(200); if (await js("cabinRacer.sim.time") !== time) throw Error("Controller loss did not pause the ride");
    await js("padOn(true,true)"); await pick("resume"); await p.waitForFunction("cabinRacer.controls.playing"); await drive(1); await js("hold(7,0,1)");
    console.log("Controller loss from the maps paused both riders, reconnected and resumed");
    await home(); await js("padOn(false)"); await pick("players-1");
  },
  async editors() {
    const lit = (i: number) => `document.querySelector('.build-pane[data-seat="${i}"] .seat-focus')`, name = (i: number) => p.locator(`#p${i}-name`).inputValue(), checked = (id: string) => `!!document.querySelector("#${id}:checked")`;
    const must = (ok: unknown, wrong: string) => { if (!ok) throw Error(wrong); };
    const go = async (i: number, id: string) => {
      for (let n = 0; n < 60; n++) {
        const way = await js(`(()=>{const a=window.from=${lit(i)},b=document.getElementById("${id}");if(a===b)return 0;const p=a.getBoundingClientRect(),q=b.getBoundingClientRect(),x=q.x+q.width/2-p.x-p.width/2,y=q.y+q.height/2-p.y-p.height/2;return Math.abs(y)>(p.height+q.height)/2?(y>0?13:12):x>0?15:14})()`) as number;
        if (!way) return; await tap(way, i, `${lit(i)}&&${lit(i)}!==window.from`);
      }
      throw Error(`Player ${i + 1} cannot reach ${id}`);
    };
    await js("(()=>{const g=cabinRacer;padOn(true,true);window.kept=structuredClone(g.set.riders);g.set.riders.forEach(r=>{r.built=false;r.name='';r.look.figure='classic'});g.home()})()");
    await pick("players-2"); await pick("go-ride");
    await p.waitForFunction(`document.querySelectorAll(".build-pane").length===2 && ${lit(0)}?.id==="p0-name" && ${lit(1)}?.id==="p1-name"`);
    await tap(0, 0, 'document.querySelector("#p0-board")'); must(!await p.locator("#p1-board").count(), "Player 1 opened the letters of player 2");
    await tap(0, 1, 'document.querySelector("#p1-board")');
    const first = await js(`${lit(0)}.textContent`) as string; await tap(15, 1, `${lit(1)}.textContent!==${JSON.stringify(first)}`); const second = await js(`${lit(1)}.textContent`) as string;
    await tap(0, 1, 'document.querySelector("#p1-name").value'); must(await name(0) === "" && await js(`${lit(0)}.textContent`) === first, "Player 2 typed or moved for player 1");
    await tap(0, 0, 'document.querySelector("#p0-name").value'); must(await name(0) === first && await name(1) === second, "The names are mixed up"); await pic("editors-names");
    await tap(1, 0, '!document.querySelector("#p0-board")'); must(await p.locator("#p1-board").count(), "Player 1 closed the letters of player 2"); await tap(1, 1, '!document.querySelector("#p1-board")');
    await go(1, "p1-figure-robot"); await tap(0, 1, checked("p1-figure-robot")); must(await js(`${checked("p0-figure-classic")} && ${lit(0)}.id==="p0-name"`), "Player 2 changed or moved player 1");
    await go(1, "p1-ready"); await tap(0, 1, `document.querySelector('.build-pane[data-seat="1"][data-want="ready"]')`);
    await go(0, "p0-figure-kid"); await tap(0, 0, checked("p0-figure-kid")); await pic("editors");
    must(await js(`cabinRacer.mode==="build" && !cabinRacer.players.length && !!document.querySelector('.build-pane[data-seat="0"][data-want="edit"]') && !!document.querySelector('.build-pane[data-seat="1"][data-want="ready"]')`), "One ready rider did not wait for the other");
    await go(0, "p0-ready"); await tap(0, 0, '!document.querySelector(".build-pane")');
    await p.waitForFunction("cabinRacer.mode==='ride' && cabinRacer.players.length===2 && cabinRacer.controls.playing");
    const saved = await js("cabinRacer.set.riders.map(r=>[r.name,r.look.figure,r.built].join()).join(' | ')"); must(saved === `${first},kid,true | ${second},robot,true`, "Saved the wrong riders: " + saved);
    console.log("Two pads built two riders at once and started together:", saved);
    await js("cabinRacer.set.riders.forEach((r,i)=>Object.assign(r,kept[i]))"); await home(); await js("padOn(false)"); await pick("players-1");
  },
  async pad() {
    await pick("players-1"); await js("padOn(true)"); await wait(300); await pic("pad-menu"); console.log("picked", await controls()); await p.evaluate("document.activeElement.blur()"); await wait(500); await press(13); const seen = [await focus()]; for (const i of [13, 13, 13, 12]) { await press(i); seen.push(await focus()); } console.log("focus", seen.join(" > ")); await js("document.getElementById('go-race').focus()"); await press(0); await wait(4600); console.log("in", await state(), "|", await p.locator(".prompt").textContent());
    await js("hold(7,1)"); await wait(700); await js("tilt(0,.5)"); await wait(200); const steer = await js("cabinRacer.players[0].sled.turn.toFixed(2)"); await js("tilt(0,0)"); await wait(1200); await press(2); await wait(150); await pic("pad-throw"); console.log("steer", steer, "balls left", await js("cabinRacer.players[0].sled.balls.toFixed(1)")); await js("hold(0,1)"); await wait(500); console.log("boost", await js("cabinRacer.players[0].sled.mode"), "shakes", await js("shakes")); await js("hold(0,0)"); await press(9); await wait(300); console.log("paused", await p.locator(".sheet h2").textContent()); await pic("pad-pause"); await wait(300); await press(1); console.log("resumed", await p.locator(".sheet").count() === 0); const boosting = () => js("cabinRacer.players[0].sled.mode"); await press(9); await wait(600); await js("document.getElementById('resume').focus();hold(0,1)"); await wait(500); const leak = await boosting(); await js("hold(0,0)"); await wait(80); await js("hold(0,1)"); await wait(200); console.log("Cross held from the menu boosts:", leak, "pressed again:", await boosting()); await js("hold(0,0)"); await js("padOn(false)"); await wait(300); console.log("unplugged, paused:", await p.locator(".sheet").count() === 1); await pic("pad-gone"); await js("hold(7,0)");
  },
  /** Settings: the three choices and their notes. */
  async settings() { await pick("players-1"); await p.click("#lobby-settings"); for (const k of ["pad", "touch", "keys"]) { await p.click(`#controls0-${k}`); await wait(150); await pic(`settings-${k}`); console.log(k, await p.locator(".menu .note").allTextContents(), await js("cabinRacer.controls.kinds.join()")); } await p.click("#lobby-play"); await pick("players-2"); await p.click("#lobby-settings"); await wait(150); await pic("settings-two"); await p.click("#lobby-play"); await pick("players-1"); await js("cabinRacer.set.controls[0]=null"); },
  /** Horses in place of the sleds: the menu, the builder, the start, at full speed from behind and beside, in the air, in overdrive, a wreck, two players, night. */
  async rainbow() {
    await pick("horses-1"); await pick("players-1"); await wait(300); await pic("rainbow-menu"); await pick("rider0"); await wait(300); await pick("tab-sled"); await wait(1200); await pic("rainbow-builder"); await pick("ready"); await wait(400);
    await p.click("#go-race"); await wait(2500); await pic("rainbow-start"); await wait(2300); await robot(); const s = "cabinRacer.players[0].sled"; await wait(3500); await pic("rainbow-run"); console.log("rainbow", await state(), await fps());
    await js(`${s}.charge=1;${s}.mode=1`); await placeMe(1180, 0, 80); await wait(500); await pic("rainbow-fast"); const beside = (d: number, side: number, up: number, fov = 45) => js(`(()=>{const g=cabinRacer,s=g.players[0].sled,f=[Math.sin(s.yaw),-Math.cos(s.yaw)],v=1;g.pose={from:[s.x+f[0]*(${d})-f[1]*(${side}),s.y+${up},s.z+f[1]*(${d})+f[0]*(${side})],at:[s.x+f[0]*v,s.y+2,s.z+f[1]*v],fov:${fov}}})()`);
    await bare(true); for (const [n, d, side, up] of [["side", 1, 11, 2.4], ["front", 11, 4, 2.2], ["back", -10, -7, 4]] as const) { await placeMe(1150, 0, 84); await wait(350); await beside(d, side, up); await wait(20); await pic(`rainbow-${n}`); } await js("cabinRacer.pose=null");
    const lip = await js("(()=>{const g=cabinRacer,t=g.world.track;return [...t.jumps].filter(j=>!g.world.wet[j]).sort((a,b)=>t.y[b]-t.y[b+3]-t.y[a]+t.y[a+3])[0]})()") as number; await placeMe(lip - 22, 0, 70); await p.waitForFunction(`${s}.air>.45`, null, { polling: "raf", timeout: 4000 }); await pic("rainbow-air"); await placeMe(lip - 22, 0, 70); await p.waitForFunction(`${s}.air>.45`, null, { polling: "raf", timeout: 4000 }); await beside(3, 12, 1); await wait(20); await pic("rainbow-wings"); await js("cabinRacer.pose=null"); await bare(false);
    await placeMe(1100, 0, 90); await js(`(()=>{const s=${s};s.charge=0;s.heat=.2;s.held=false;const o=cabinRacer.sim,q=o.step.bind(o);window.keepOver=true;o.step=a=>{if(window.keepOver){s.mode=2;s.heat=Math.min(s.heat,.6)}q(a)}})()`); await wait(900); await pic("rainbow-over"); await js("window.keepOver=false"); console.log("over", await fps());
    await js(`(()=>{const g=cabinRacer,s=${s};s.safe=0;s.damage=9;s.heat=1.5;s.mode=2})()`); await p.waitForFunction(`${s}.dead>0`, null, { polling: "raf", timeout: 4000 }).catch(() => console.log("no wreck")); await wait(180); await pic("rainbow-wreck"); console.log("said", await p.locator(".toast").textContent());
    await home(); await pick("horses-0");
  },
  async rainbow2() {
    await pick("horses-1"); await pick("players-2"); await p.click("#go-race"); await green(); await robot(); await wait(4000); await pic("rainbow-two"); console.log("two", await fps()); await home(); await pick("players-1"); await pick("night-1"); await p.click("#go-race"); await green(); await robot(); await wait(4000); await pic("rainbow-night"); await home(); await pick("night-0"); await p.click("#go-ride"); await wait(1500); await pic("rainbow-ride"); console.log("prompt", await p.locator(".prompt").textContent()); await home(); await pick("horses-0");
  },
  /** Snowballs, given and taken. */
  async snow() {
    await pick("players-1"); await p.click("#go-race"); await green(); await js("(()=>{const s=cabinRacer.sim,o=s.step.bind(s);window.throwing=false;s.step=()=>{const q=cabinRacer.players[0]?.sled;o(q?[{...s.autopilot(q),boost:false,toss:window.throwing}]:[])}})()");
    /** A rival `gap` samples ahead of me, at my speed, both on the long straight. */ const rival = (gap: number) => js(`(()=>{const g=cabinRacer,s=g.players[0].sled,r=g.sim.sleds.find(q=>q.human<0);window.rival=r;g.sim.place(r,Math.round(s.along/1.6)+${gap},1);r.safe=0;r.snowed=-9;r.vx=Math.sin(r.yaw)*40;r.vz=-Math.cos(r.yaw)*40;r.balls=3})()`);
    await placeMe(1180, 0, 40); await wait(250); await rival(16); await js("throwing=true"); await p.waitForFunction("cabinRacer.sim.balls.some(b=>b.by.human===0&&b.left<.42)", null, { polling: "raf", timeout: 3000 }); await pic("snow-throw"); await p.waitForFunction("rival.snowed>0", null, { polling: "raf", timeout: 3000 }).catch(() => console.log("missed")); await wait(50); await pic("snow-hit"); await js("throwing=false"); console.log("said", await p.locator(".toast").textContent());
    await wait(600); await rival(-14); await js("(()=>{const s=cabinRacer.players[0].sled;s.safe=0;cabinRacer.sim.toss(rival)})()"); await p.waitForFunction("cabinRacer.players[0].sled.snowed>0", null, { polling: "raf", timeout: 3000 }).catch(() => console.log("missed me")); await wait(120); await pic("snow-taken"); console.log("said", await p.locator(".toast").textContent(), await state());
  },
  /** A bad landing: buried, digging with real presses (taps with PHONE=1), with Tom on the rope. */
  async dig() {
    if (!phone) await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); const s = "cabinRacer.players[0].sled", got = () => js(`${s}.dug.toFixed(2)`), press = async () => { if (phone) await p.locator("#t-act").tap(); else await p.keyboard.press("e", { delay: 25 }); };
    const lip = await js("(()=>{const g=cabinRacer,t=g.world.track;return [...t.jumps].filter(j=>!g.world.wet[j]).sort((a,b)=>t.y[b]-t.y[b+3]-t.y[a]+t.y[a+3])[0]})()") as number; if (!phone) await p.keyboard.down("w"); await placeMe(lip - 22, 0, 64); await p.waitForFunction(`${s}.air>.5`, null, { polling: "raf", timeout: 4000 }); await pic("dig-air"); await js(`${s}.yaw+=2`); await p.keyboard.up("w"); await p.waitForFunction(`${s}.buried`, null, { polling: "raf", timeout: 5000 }); await wait(350); await pic("dig-buried"); let n = 0, roped = 0; const t = Date.now(); while (n < 60 && await js(`${s}.buried`)) { await press(); n++; if (n === 6) { await pic("dig-half"); console.log("dug after 6", await got(), "| prompt", await p.locator(".prompt").textContent()); } if (!roped && await js("cabinRacer.tom.roped(cabinRacer.players[0].sled)")) { roped = n; await wait(250); await pic("dig-roped"); } await wait(150); } console.log("Tom had the rope on after", roped, "presses; free after", n, "presses", ((Date.now() - t) / 1000).toFixed(1), "s, still buried", await js(`${s}.buried`)); await wait(250); await pic("dig-free"); await wait(1500); console.log(await state()); await home();
  },
  /** Two players in a blizzard behind the groomer. */
  async both() { await pick("players-2"); await pick("weather-blizzard"); await p.click("#go-race"); await green(); await robot(); await js("cabinRacer.blow=30"); await wait(1500); await js("(()=>{const g=cabinRacer,o=g.players[1].sled;g.sim.place(o,Math.round(g.kitty.along/g.STEP)-34,0);o.vx=Math.sin(o.yaw)*12;o.vz=-Math.cos(o.yaw)*12})()"); await wait(1500); await pic("both"); console.log("both", await state(), await fps()); await home(); await pick("players-1"); await pick("weather-storm"); },
  /** The groomer: up close, from behind over fresh corduroy, on a jump, at night, and stopping for a person. */
  async groomer() {
    await pick("players-1"); await pick("weather-fair"); await p.click("#go-ride"); await wait(700); const T = "g.world.track", near = (d: number, side: number, up: number) => `h(g.kitty.at.x+Math.sin(g.kitty.yaw)*(${d})+Math.cos(g.kitty.yaw)*(${side}),g.kitty.at.z-Math.cos(g.kitty.yaw)*(${d})+Math.sin(g.kitty.yaw)*(${side}),${up})`, look = async (d: number, side: number, up: number, n: string, d2 = 0, up2 = 3) => { await pose(near(d, side, up), near(d2, 0, up2), 45); await wait(200); await pic(n); }; void T;
    await bare(true); await look(13, -10, 5, "groomer-front"); await look(-15, -9, 8, "groomer-back"); await look(0, 15, 4, "groomer-side"); const lip = await js("cabinRacer.world.track.jumps.map(j=>j*cabinRacer.STEP).sort((a,b)=>a-b)[1]") as number; await js(`cabinRacer.kitty.along=${lip}+2`); await wait(300); await look(4, -18, 4, "groomer-jump"); await bare(false);
    await js("cabinRacer.pose=null;cabinRacer.kitty.along=700"); await placeMe(Math.round(700 / 1.6) - 26, 3, 14); await wait(700); await pic("groomer-ride"); console.log("groomer", await state(), await fps()); await js("(()=>{const g=cabinRacer,s=g.players[0].sled;g.sim.place(s,Math.round((g.kitty.along+14)/1.6),g.kitty.hazard.side)})()"); await wait(1500); console.log("waits for me", await js("cabinRacer.kitty.waiting")); await pic("groomer-waits"); await home();
    await pick("night-1"); await pick("weather-blizzard"); await p.click("#go-ride"); await wait(400); await js("cabinRacer.kitty.along=700;cabinRacer.blow=30"); await placeMe(Math.round(700 / 1.6) - 28, 0, 14); await wait(900); await pic("groomer-storm"); await home(); await pick("night-0"); await pick("weather-storm");
  },
  /** Each bird where it sits. */
  async perches() {
    await pick("players-1"); await pick("weather-fair"); await p.click("#go-ride"); await wait(900); await bare(true);
    for (let i = 0; i < 9; i++) { console.log("perch", i, await js(`(()=>{const g=cabinRacer,b=g.birds.all.filter(b=>b.tree>=0).filter((b,i,l)=>l.findIndex(o=>o.kind===b.kind)===i)[${i}];if(!b)return "none";const d=11;g.pose={from:[b.x+Math.sin(b.yaw+.5)*d,b.y+2,b.z-Math.cos(b.yaw+.5)*d],at:[b.x,b.y-1,b.z],fov:45};return b.kind+" "+b.y.toFixed(0)+" m"})()`)); await wait(450); await pic(`perch-${i}`); }
    await js("cabinRacer.pose=null"); await bare(false); await pick("weather-storm").catch(() => {});
  },
  /** What Tom says when a blizzard comes: the way along the ropes in a race, nothing in a free ride. */
  async stormtalk() {
    await pick("players-1"); await pick("weather-blizzard"); for (const go of ["ride", "race"]) { await p.click(`#go-${go}`); if (go === "race") await green(); await js("(()=>{const h=cabinRacer.players[0].hud,tell=h.tell.bind(h),toast=h.toast.bind(h);window.said=[];h.tell=(t,...r)=>{said.push(t);tell(t,...r)};h.toast=(t,...r)=>{said.push('!'+t);toast(t,...r)}})()"); await wait(9000); console.log("stormtalk", go, await js("cabinRacer.stage.storm.toFixed(2)+' '+JSON.stringify(said)")); if (go === "ride") await pic("ride-storm"); await home(); }
    await pick("weather-storm");
  },
  /** The blizzard, by day and by night, with snow on the screen. */
  async storm() {
    await pick("players-1"); await pick("weather-blizzard"); for (const night of [0, 1]) { await pick(`night-${night}`); await p.click("#go-race"); await green(); await robot(); await js("cabinRacer.blow=30"); await wait(2600); await pic(`storm-${night ? "night" : "day"}-a`); await wait(3500); await pic(`storm-${night ? "night" : "day"}-b`); if (!night) { await js("cabinRacer.players[0].visor=1"); await wait(120); await pic("storm-screen"); await wait(1500); await pic("storm-screen-later"); } console.log(await state(), await fps()); await home(); }
    await pick("night-0"); await pick("weather-storm");
  },
  /** The avalanche; needs LEVEL=sand. */
  async slide() {
    await pick("players-1"); await p.click("#go-ride"); await wait(500); const at = await js("cabinRacer.slide.at") as number, T = "g.world.track", spot = (k: number, side: number, up: number) => `h(${T}.x[${at + k}]-${T}.tz[${at + k}]*(${side}),${T}.z[${at + k}]+${T}.tx[${at + k}]*(${side}),${up})`, from = (k: number, s: number, up: number, k2: number, s2: number, up2: number, fov = 55) => pose(spot(k, s, up), spot(k2, s2, up2), fov);
    await placeMe(at - 240, 0, 30); await from(-70, 34, 22, 0, -50, 0, 60); await wait(300); console.log("slide", await js("cabinRacer.slide.state")); await wait(1900); for (const n of ["a", "b", "c"]) { await wait(900); await pic(`slide-${n}`); } await p.waitForFunction("cabinRacer.slide.state==='lying'"); await wait(1500); await from(-62, 0, 9, 0, 0, 2); await wait(300); await pic("slide-front"); await from(-8, 0, 8, 12, 0, 3, 65); await wait(300); await pic("slide-slot"); await from(20, 60, 30, 0, -10, 0); await wait(300); await pic("slide-below"); await js("cabinRacer.pose=null"); await robot(); await placeMe(at - 90, 0, 45); await wait(2200); await pic("slide-ride-a"); await wait(900); await pic("slide-ride-b"); await wait(900); await pic("slide-ride-c"); console.log("slide", await state(), await fps()); await js("cabinRacer.set.weather='blizzard';cabinRacer.blow=30"); await placeMe(at - 70, 0, 30); await wait(1700); await pic("slide-storm"); await js("cabinRacer.set.weather='storm'");
  },
  /** Leaving the trail: the warning, Tom, and back. */
  async astray() { await pick("players-1"); await p.click("#go-race"); await green(); await placeMe(300, 90, 0); await wait(700); await pic("astray-warned"); console.log("prompt", await p.locator(".prompt").textContent()); const t0 = Date.now(); await p.waitForFunction("cabinRacer.tom.busy", null, { polling: "raf" }); console.log("Tom called after", Date.now() - t0, "ms more"); await p.waitForFunction("!cabinRacer.players[0].sled.parked", null, { polling: "raf" }); await wait(500); await pic("astray-back"); console.log("back", await state(), "side", await js("cabinRacer.players[0].sled.side.toFixed(1)")); },
  /** The next checkpoint from near, far, and out of view. */
  async takeover() {
    if (!phone) await pick("players-1");
    await pick("go-ride"); await wait(700);
    await js(`(()=>{const g=cabinRacer,q=g.players[0],k=g.kitty;window.cat=k;
      q.sled.parked=true;q.walker.put(k.at.x+Math.cos(k.yaw)*3.7,k.at.z+Math.sin(k.yaw)*3.7,k.yaw-1.57)})()`);
    const tap = async (key:string, button:string) => phone ? p.tap("#t-"+button) : p.keyboard.press(key,{delay:110});
    await wait(400); console.log("at cab",await p.locator(".prompt").innerText()); await pic("kitty-door");
    await tap("e","act"); await p.waitForFunction("cat.parked"); await wait(350);
    await tap("e","act"); await p.waitForFunction("cat.driver===0"); await wait(250);
    await tap("f","toss"); await tap("Space","drift"); await p.waitForFunction("!cat.tillerDown && !cat.bladeDown");
    await pic("kitty-travel"); await wait(250); await tap("Space","drift");
    if (phone) { await p.waitForFunction("cat.tillerDown && cat.speed===0"); return; }
    await p.keyboard.down("w"); await p.waitForFunction("cat.speed>4"); await wait(900); await pic("kitty-work");
    await p.keyboard.up("w"); await p.keyboard.down("s"); await p.waitForFunction("cat.speed < -1");
    await p.keyboard.up("s"); await p.waitForFunction("cat.speed===0");
    await tap("e","act"); await p.waitForFunction("cat.driver===null && cat.parked");
    console.log("Kitty parked",await js("[cat.at.x,cat.at.z,cat.bladeDown,cat.tillerDown]"));
    await wait(300); await pic("kitty-park");
  },
  async wings() {
    await pick("players-1"); await pick("weather-fair"); await bare(true);
    for (const model of ["Aspen","Summit","Comet","Drifter"]) {
      await js(`(()=>{
        const g=cabinRacer;delete g.sim.step;g.set.riders[0].sled="${model}";g.start("ride");
        const {sled:s,rig:r}=g.players[0], wings=r.group.getObjectsByProperty('name','wing');
        if(wings.length!==2||wings.some(p=>p.visible))throw Error("Wing folded");
        const height=g.height(100,-130)+70;
        g.sim.put(s,100,-130,0); g.sim.wings(s); s.y=height;
        const step=g.sim.step.bind(g.sim);
        g.sim.step=inputs=>{
          step(inputs);s.x=100;s.z=-130;s.y=height;s.yaw=0;s.lean=0;s.pitch=.1;
          if(s.flight){ s.flight.turn=0;s.flight.bank=0; }
        };
        window.surfaces=()=>wings.map(p=>({span:Math.abs(p.scale.x),visible:p.visible,flap:p.getObjectByName('aileron').rotation.x}));
        g.pose={from:[105,height+5,-120],at:[100,height+1,-130],fov:38};
      })()`);
      await p.keyboard.down("x"); await wait(1300);
      await p.keyboard.down("d"); await wait(570);
      await p.waitForFunction("surfaces().every(w=>w.visible&&w.span>.99)&&surfaces()[0].flap>.39&&surfaces()[1].flap<-.39");
      await pic("wing-"+model); await p.keyboard.up("d");
      await p.keyboard.down("s"); await wait(600);
      await p.waitForFunction("surfaces().every(w=>w.flap<-.22)");
      await p.keyboard.up("s"); await p.keyboard.up("x");
      console.log(model,"wing positions",await js("surfaces()"));
      await js("delete cabinRacer.sim.step;cabinRacer.pose=null;cabinRacer.players[0].sled.flight.land()");
      await p.waitForFunction("!cabinRacer.players[0].sled.flight && surfaces().every(w=>!w.visible)",null,{timeout:20000});
    }
    await js("cabinRacer.set.horses=true;cabinRacer.start('ride')");
    if (await js("!!cabinRacer.players[0].rig.group.getObjectByName('aileron')")) throw Error("Mechanical wing appeared on horse");
    await js("cabinRacer.set.horses=false"); await bare(false);
    console.log("Four wing deployments, roll and pitch, landings and horse exclusion OK");
  },
  async album() {
    const id = phone ? "phone-" : "", shot = (s: string) => pic(id + "album-" + s);
    await js(`localStorage.setItem('cabin-racer-logbook',JSON.stringify({
      packs:[{balance:3200,rod:0},{balance:50,rod:0}],
      runs:[{name:'Bill',points:1500,time:84.5},{name:'Dody',points:4100,time:102.13},{name:'Bob',points:2300,time:91.14}].map(r=>({...r,track:cabinRacer.set.track,route:'Ring race'})),
      finds:['Moose','Horse','Biscuit','Rainbow trout'].map((name,i)=>({track:cabinRacer.set.track,name,x:i*120,z:100-i*460}))
    }))`);
    await p.reload(); await p.waitForFunction("window.cabinRacer && !document.getElementById('load')",null,{timeout:90000});
    await pick("book-0"); await pick("gear-flashlight"); await pick("use-item"); await pick("rod-1"); await pick("rod-0");
    await p.locator(".book-body").evaluate(node=>node.scrollTop=0); await shot("inventory");
    for(const [i,name] of ["mammals","birds","fish"].entries()) {
      await pick("tab-1"); await pick("family-"+i); await pick("animal-1");
      await p.waitForFunction("Array.from(document.querySelectorAll('.animal .photo')).every(i=>i.offsetWidth>0 && getComputedStyle(i).backgroundImage!=='none')");
      if(await p.locator(".animal").count()!==[7,10,4][i])throw Error("Missing "+name);
      await shot(name); await pick("animal-"+([6,9,3][i]));
      await shot(name+"-last");
    }
    await pick("tab-2"); await shot("times"); await pick("points"); await shot("points");
    if(!/Dody/.test(await p.locator(".logbook tbody tr").first().innerText()))throw Error("Points order");
    await pick("tab-3"); await shot("achievements"); await pick("filter-1");
    if(await p.locator(".achievement.earned").count()!==6)throw Error("Check achievement filter "+await p.locator(".earned-total").innerText());
    await pick("filter-2");
    if(await p.locator(".achievement.earned").count())throw Error("Bad filter");
    await p.locator(".logbook .back").click();
    await p.reload(); await p.waitForFunction("window.cabinRacer && !document.getElementById('load')",null,{timeout:90000});
    await pick("book-0"); await pick("rod-1");
    if(!await js("(()=>{const p=JSON.parse(localStorage.getItem('cabin-racer-logbook')).packs[0];return p.rod===1&&p.light&&p.balance===2450})()"))throw Error("Gear not saved");
    await p.keyboard.press("m"); await pick("map-book-0"); await p.keyboard.press("m");
    if(await p.locator(".logbook,#map-screen").count())throw Error("Center didn't close from inventory");
    await js("localStorage.removeItem('cabin-racer-logbook')"); await p.reload(); await p.waitForFunction("window.cabinRacer",null,{timeout:90000});
    console.log("Inventory reload, rod rack, 21 portraits, times, points, milestones and return OK");
  },
  async kit() {
    if (!phone) await pick("players-1"); await pick("go-ride"); await wait(500);
    await js(`(()=>{const g=cabinRacer,q=g.players[0];window.me=q;
      window.journal=()=>JSON.parse(localStorage.getItem('cabin-racer-logbook'));
      for(const b of g.birds.all) if(g.birds.found.size<2)g.spot(0,b);
      const T=g.world.trees;let i=T.x.findIndex((x,i)=>T.size[i]>0 && x>100 && !g.birds.all.some(b=>b.tree===i));
      q.sled.parked=true;q.walker.put(T.x[i],T.z[i]+2,0)})()`);
    await wait(600); console.log("forest",await p.locator(".prompt").innerText());
    const use=async()=>phone?p.tap("#t-act"):p.keyboard.press("e",{delay:90});
    for(let j=0;j<6;j++){await use();await wait(120);}
    await p.waitForFunction("me.logs===1");
    await p.keyboard.press("Escape"); await pick("book-0");
    const balance = await js("journal().packs[0].balance") as number;
    await pick("gear-flashlight"); await pick("use-item"); await pick("rod-1"); await pic(phone?"inventory-phone":"inventory");
    const pack = await js("journal().packs[0]") as {light:boolean;balance:number;rod:number};
    console.log("Lake rod purchase",balance,pack.balance);
    if(!pack.light || pack.balance!==balance-750 || pack.rod!==1) throw Error("Inventory purchase");
    await p.locator(".logbook .back").click(); await pick("resume"); await wait(300); await pic("lamp");
    if (phone) return;
    await js(`(()=>{const c=cabinRacer.camps[0],h=c.camp.holes[0],[x,z]=c.toWorld(h.x,h.z);me.walker.put(x,z+1,0)})()`);
    await wait(500);console.log("hole",await p.locator(".prompt").innerText());
    for(let attempt=0;attempt<4;attempt++){
      await use(); await p.waitForFunction("me.line?.line.game.phase==='bite'",null,{timeout:12000});
      await use(); await p.waitForFunction("me.line?.line.game.phase==='fight'");
      await js(`(()=>{let down=false;function follow(){
        const g=me.line?.line.game,hold=!!g && g.depth+.1*g.velocity<g.fish;
        if(hold!==down)window.dispatchEvent(new KeyboardEvent(hold?'keydown':'keyup',{code:'KeyE',bubbles:true}));
        down=hold;if(g)requestAnimationFrame(follow)
      }follow()})()`);
      await wait(950);await pic("fishing-skill");
      await p.waitForFunction("!me.line",null,{timeout:20000});
      if(await js("journal().finds.some(f=>f.inches)")) break;
      await wait(4000);
    }
    await p.keyboard.press("Escape");await pick("book-1");await pic("field-guide");
    console.log("guide",await p.locator(".species").innerText());
    if(!await js("journal().finds.some(f=>f.inches)"))throw Error("Fish missing");
    await p.reload(); await p.waitForFunction("window.cabinRacer",null,{timeout:60000});await pick("book-0");
    if((await p.locator("#rod-1").innerText())!=="Equipped")throw Error("Lost rod after reload");
    await p.locator(".logbook .back").click();
  },
  async blasttow() {
    await pick("players-2");await pick("boom-1");await pick("go-ride");await wait(700);
    await js(`(()=>{const g=cabinRacer,[a,b]=g.players.map(p=>p.sled);
      g.sim.place(a,300,0);g.sim.place(b,306,0);a.safe=b.safe=0;window.victim=b;window.attacker=a;})()`);
    await p.keyboard.press("f",{delay:90});
    await p.waitForFunction("victim.dead>0"); await wait(420); await pic("blast-throw");
    await p.waitForFunction("cabinRacer.tom.helping(victim)",null,{timeout:10000}); await pic("blast-tow");
    await p.waitForFunction("!victim.parked",null,{timeout:10000});
    console.log("blast scores",await js("[attacker.score,victim.score]"));
    if(!await js("victim.score===-500 && attacker.score===500"))throw Error("Hit/crash/rescue accounting");
  },
  async blasts() {
    await pick("players-1"); await pick("boom-1"); await pick("go-ride"); await wait(700);
    await placeMe(300, 0, 0);
    await js(`(()=>{const g=cabinRacer,s=g.sim,dig=s.crater;s.crater=(x,z,r)=>{const y=g.height(x,z);dig(x,z,r);window.hole={x,z,r,y,after:g.height(x,z)}}})()`);
    await p.keyboard.press("f",{delay:100});
    await p.waitForFunction("window.hole");
    console.log("blast", await js("hole"));
    await js("cabinRacer.pose={from:[hole.x+10,hole.y+8,hole.z+12],at:[hole.x,hole.y,hole.z],fov:60}");
    await pic("blast-debris"); await wait(2200); await pic("blast-bowl");
    if (!await js("hole.after < hole.y && hole.r===6")) throw Error("No crater");
    await p.keyboard.press("Escape"); await pick("boom-0"); await pick("resume");
    if (await js("cabinRacer.sim.boom")) throw Error("Pause did not disarm");
    await home();
    if (!await js("cabinRacer.height(hole.x,hole.z)===hole.y")) throw Error("Crater left in menu");
  },
  async wickets() {
    await pick("players-1"); await pick("rivals-0"); await pick("laps-1"); await pick("go-race");
    await green();
    await robot();
    const s = "cabinRacer.players[0].sled";
    await p.waitForFunction(s + ".passed===1");
    await js(`(()=>{const g=cabinRacer,t=g.world.track,k=t.gates[1],x=t.x[k],z=t.z[k],y=g.height(x,z);
      g.pose={from:[x-t.tx[k]*50,y+6,z-t.tz[k]*50],at:[x,y+7,z],fov:48}})()`);
    await wait(500); await pic("wicket-gold");
    await p.waitForFunction(s + ".passed===2", null, { timeout: 30000 });
    await wait(300); await pic("wicket-green");
    if (!await js(s + ".score>=100 && cabinRacer.gates.of(" + s + ")===2")) throw Error("Wicket did not advance");
    await js("cabinRacer.pose=null"); await skip(105);
    await p.waitForSelector("#again",{timeout:15000}); await pic("wicket-board");
    console.log("trail results", await p.locator(".sheet table").innerText());
    await p.keyboard.press("m"); await p.waitForSelector("#map-screen");
    await p.keyboard.press("Escape"); await p.waitForSelector("#again");
    await home(); await pick("book-2"); await pic("wicket-times");
    await p.getByText("Most points",{exact:true}).click(); await pic("wicket-rank");
    console.log("points board", await p.locator(".logbook table").innerText());
    await p.locator(".logbook .back").click();
  },
  async gates() { await pick("players-1"); await p.click("#go-race"); await green(); await js("cabinRacer.players[0].sled.laps=0;window.G=cabinRacer.world.track.gates"); const g = await js("G") as number[]; for (const [n, i] of [["far", g[2] - 150], ["near", g[2] - 38], ["past", g[2] + 6]] as const) { await placeMe(i, 0, 30); await p.keyboard.down("w"); await wait(500); await pic(`gate-${n}`); console.log(n, (await p.locator(".next").innerText()).replaceAll("\n", " "), "of", g.length); } await p.keyboard.up("w"); await js("(()=>{const q=cabinRacer.players[0];q.sled.yaw+=2.2;q.sled.vx=q.sled.vz=0;q.chase.reset()})()"); await wait(300); await pic("gate-behind"); await placeMe(await js("cabinRacer.world.track.n-120") as number, 0, 30); await wait(400); await pic("gate-finish"); console.log((await p.locator(".next").innerText()).replaceAll("\n", " ")); },
  /** Thumbs on glass; needs PHONE=1. */
  async touch() { const cdp = await p.context().newCDPSession(p), mid = async (id: string) => { const r = (await p.locator(id).boundingBox())!; return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, send = (type: string, touchPoints: { x: number; y: number; id: number }[]) => cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints }); await pic("touch-menu"); console.log("picked", await controls(), "two players offered", await p.locator("#players-2").count()); await p.locator("#go-race").tap(); await green(); const go = { ...(await mid("#t-go")), id: 1 }, s = { ...(await mid("#stick")), id: 2 }, toss = await mid("#t-toss"); await send("touchStart", [go]); await wait(1200); await send("touchStart", [go, s]); await send("touchMove", [go, { ...s, x: s.x + 40 }]); await wait(400); console.log("steer", await js("cabinRacer.players[0].sled.turn.toFixed(2)")); await pic("touch-drive"); await send("touchMove", [go, s]); await send("touchMove", [{ ...go, ...toss }, s]); await wait(120); await pic("touch-throw"); console.log("balls left", await js("cabinRacer.players[0].sled.balls.toFixed(1)"), await state()); await send("touchEnd", []); await wait(200);
    /* A thumb that lands between the buttons, slides onto Boost and lifts. */ const boost = { ...(await mid("#t-boost")), id: 3 }, gap = await js(`(()=>{for(let r=20;r<300;r+=6)for(let a=0;a<6.3;a+=.3){const x=${boost.x}+Math.cos(a)*r,y=${boost.y}+Math.sin(a)*r;if(x>0&&y>0&&x<innerWidth&&y<innerHeight&&!document.elementFromPoint(x,y)?.closest("#pad"))return{x,y}}})()`) as { x: number; y: number }, lit = () => js("[...document.querySelectorAll('#pad .on')].map(e=>e.id).join()||'none'"); await send("touchStart", [{ ...gap, id: 3 }]); await wait(60); const a = await lit(); await send("touchMove", [boost]); await wait(200); const m = await lit(), on = await js("cabinRacer.players[0].sled.mode"); await send("touchEnd", []); await wait(60); console.log("from a gap:", a, ">", m, "boosting", on, "> lifted:", await lit(), "boosting", await js("cabinRacer.players[0].sled.mode")); await p.locator("#t-pause").tap(); await wait(400); await pic("touch-pause"); console.log("paused", await p.locator(".sheet").count(), "buttons hidden", await p.locator("#pad").isHidden()); },
  async builder() {
    await p.evaluate("(()=>{const g=cabinRacer;g.set.riders.forEach(r=>{r.built=false});g.set.met=false;g.home()})()"); await pick("players-1"); await wait(300); await pic("menu-new"); await p.click("#go-race"); await wait(900); await pic("build-start"); await p.fill("#name", "Sam the Quick One"); await p.click("#hat-cowboy"); await p.click("#face-shades"); await p.click("#outfit-flannel"); await p.click("#extra-backpack"); await p.click("#part-legs"); await p.click("#c-8014636"); await wait(900); await pic("build-rider");
    await p.click("#tab-sled"); for (const s of ["Aspen", "Summit", "Comet", "Drifter"]) { await p.click(`#sled-${s}`); await wait(900); await pic(`build-${s}`); } await p.click("#surprise"); await p.click("#tab-rider"); await wait(700); await pic("build-surprise"); for (const f of ["kid", "robot", "bones", "bear"]) { await p.click(`#figure-${f}`); await wait(500); await pic(`figure-${f}`); }
    await p.locator("#own").evaluate(e => { (e as HTMLInputElement).value = "#00ff88"; e.dispatchEvent(new Event("input", { bubbles: true })); }); await p.press("#name", "Enter"); await wait(500); await pic("tom-card"); console.log("card", (await p.locator(".card").innerText()).replaceAll("\n", " | ")); await p.click("#yes"); await wait(900); await pic("school-start"); console.log("school", await state(), await p.evaluate("localStorage.getItem('cabin-racer')"));
  },
  async school() { await pick("players-1"); await pick("go-school"); await wait(300); await p.evaluate("(()=>{window.said=[];const o=document.querySelector('.words');new MutationObserver(()=>said.push(o.textContent)).observe(o,{childList:true,characterData:true,subtree:true})})()"); await p.keyboard.down("w"); await wait(2500); await pic("school-steer"); for (const k of ["a", "d"]) { await p.keyboard.down(k); await wait(600); await p.keyboard.up(k); } await wait(400); await p.keyboard.up("w"); await p.keyboard.down("s"); await wait(1600); await p.keyboard.up("s"); console.log("school", await state(), await p.evaluate("said.join(' | ')")); },
  async rescue() { await pick("players-1"); await p.click("#go-race"); await green(); await p.evaluate("(()=>{const g=cabinRacer,s=g.players[0].sled,t=g.world.track;const i=150,k=t.half[i]+9;g.sim.put(s,t.x[i]-t.tz[i]*k,t.z[i]+t.tx[i]*k,Math.atan2(t.tx[i],-t.tz[i]));s.along=i*g.STEP;s.buried=true;g.players[0].chase.reset()})()"); await wait(500); await pic("rescue-stuck"); await p.waitForFunction("cabinRacer.tom.busy"); /* He holds the rope and waits for the digging. */ await js("window.digging=setInterval(()=>cabinRacer.sim.dig(cabinRacer.players[0].sled,.03),60)"); for (const t of [0.95, 1.7, 2.35, 3]) { await p.waitForFunction(`cabinRacer.tom.time>${t}`, null, { polling: "raf" }); await pic(`rescue-${t}`); } await js("clearInterval(window.digging)"); await wait(1500); console.log("rescued", await state(), await p.locator(".words").first().textContent()); },
  async deck() { await pick("players-1"); await p.click("#go-ride"); await wait(400); await bare(true); await pose("[4,c+7.4,-15]", "[4,c+6.2,-4]"); await wait(400); await pic("deck"); await pose("[13,c+7,-9]", "[4,c+6,-4.5]", 30); await wait(400); await pic("deck-side"); await pose("h(-10,-34,4)", "[0,c+6,0]", 44); await wait(400); await pic("deck-far");
    await bare(false); await p.evaluate("(()=>{const g=cabinRacer,w=g.players[0].walker;g.pose=null;g.players[0].sled.parked=true;w.put(4,-6.6,Math.PI,g.cabin.y+5.2)})()"); await wait(700); console.log("deck", await p.locator(".prompt").textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(400); console.log("said", await p.locator(".toast").textContent()); await pic("deck-hello"); },
  async referee() { await pick("players-1"); await p.click("#go-race"); await wait(700); const spot = "g.tom.spot"; for (const n of ["up", "down"]) { await p.evaluate(`(()=>{const g=cabinRacer,s=${spot},t=g.world.track,x=t.x[6]-s.x,z=t.z[6]-s.z,l=Math.hypot(x,z);g.pose={from:[s.x+x/l*7-t.tx[6]*4,g.height(s.x,s.z)+3.4,s.z+z/l*7-t.tz[6]*4],at:[s.x,g.height(s.x,s.z)+2.6,s.z],fov:44}})()`); await wait(400); await pic(`referee-${n}`); await wait(4200); } },
  async art() { await pick("players-1"); await p.click("#go-race"); await wait(500); await bare(true); const file = (n: string) => ({ path: `${shots}/../assets/${n}.jpg`, type: "jpeg" as const, quality: 82 });
    await p.evaluate(`(()=>{const g=cabinRacer,t=g.world.track,n=t.n;window.at=(i,k,up)=>{i=(i+n)%n;const x=t.x[i]-t.tz[i]*k,z=t.z[i]+t.tx[i]*k;return [x,g.height(x,z)+up,z]};g.sim.count=1e6;g.tom.referee.rotation.y+=Math.PI-.35;const s=g.tom.spot,y=g.height(s.x,s.z)+.95,tx=t.tx[6],tz=t.tz[6];g.tom.flag="down";g.pose={from:[s.x+tx*5.6+tz*1.2,y+3,s.z+tz*5.6-tx*1.2],at:[s.x,y+2.75,s.z],fov:30}})()`); await wait(900); await p.screenshot({ ...file("tom"), clip: { x: 390, y: 75, width: 660, height: 660 } });
    await p.evaluate(`(()=>{const g=cabinRacer,t=g.world.track,n=t.n;g.tom.referee.rotation.y-=Math.PI-.35;[[7,-4.5],[5.5,.3],[4,5],[2.2,-2.2],[1,2.8],[-1,-6]].forEach(([i,k],j)=>{const s=g.sim.sleds[j],q=Math.round(i+n)%n,[x,,z]=at(q,k,0);g.sim.put(s,x,z,Math.atan2(t.tx[q],-t.tz[q]))});g.tom.flag="up";g.pose={from:at(17,-1.5,1.5),at:at(0,.5,4.2),fov:46}})()`); await wait(900); await p.screenshot(file("loading")); await bare(false); },
  async menu() {
    await wait(1800); await pic("menu"); await p.click("#lobby-settings"); await p.click("#how > summary"); await p.locator("#how p").first().waitFor(); await wait(200); await pic("menu-how");
    await p.click("#how + details > summary"); await p.locator("#how + details a").first().waitFor(); await p.click("#audio-options > summary"); await p.locator("#audio-options input").first().waitFor(); await p.locator("#station-next").waitFor(); await p.click("#lobby-play");
    const assist = () => js("+!!cabinRacer.set.steerAssist[0]") as Promise<number>, was = await assist(); await pick(`assist0-${1 - was}`); if (await assist() === was) throw Error("Steer assist did not change"); await pick(`assist0-${was}`);
    await p.locator("#go-race").waitFor(); await wait(10500); await pic("menu-race");
  },
  async solo() { await pick("players-1"); await p.click("#go-race"); await wait(1500); await pic("solo-count"); await p.keyboard.down("w"); await wait(4400); await p.keyboard.down("Shift"); await wait(700); await pic("solo-boost"); console.log("solo", await state(), await fps()); await p.keyboard.up("Shift"); await p.keyboard.down("d"); await wait(900); await p.keyboard.up("d"); await pic("solo-turn"); await p.keyboard.up("w"); await p.keyboard.press("Escape"); await wait(200); await pic("pause"); console.log("paused", await state()); },
  async split() { await pick("players-2"); await p.click("#go-race"); await green(); await p.keyboard.down("w"); await p.keyboard.down("ArrowUp"); await wait(2200); await p.keyboard.down("ShiftLeft"); await p.keyboard.down("ShiftRight"); await wait(900); await pic("split"); console.log("split", await state(), await fps()); await p.keyboard.up("ShiftLeft"); await p.keyboard.up("ShiftRight"); await p.keyboard.down("a"); await p.keyboard.down("ArrowRight"); await wait(700); console.log("steer", await p.evaluate("cabinRacer.players.map(q=>+q.sled.turn.toFixed(2)).join()")); for (const k of ["a", "ArrowRight", "w", "ArrowUp"]) await p.keyboard.up(k); },
  async ride() { await pick("players-1"); await p.click("#go-ride"); await wait(900); await pic("ride-start"); await p.keyboard.down("w"); await wait(2500); await p.keyboard.up("w"); await jump(1); await wait(300); await pic("camp-near"); await p.keyboard.down("w"); await wait(2600); await pic("camp-hit"); await p.keyboard.up("w"); await p.keyboard.down("s"); await wait(1200); await p.keyboard.up("s"); console.log("ride", await state());
    await p.evaluate("(()=>{const g=cabinRacer,q=g.players[0];q.sled.vx=q.sled.vz=0})()"); await p.keyboard.press("e", { delay: 80 }); await wait(500); await pic("on-foot"); console.log("off", await state()); const c = await p.evaluate("(()=>{const g=cabinRacer,c=g.camps[0],i=c.camp.colliders.findIndex(k=>k.kind==='fisher'&&k.r>0),k=c.camp.colliders[i],[x,z]=c.toWorld(k.x+1.8,k.z+1);g.players[0].walker.put(x,z,Math.atan2(k.x-0,0)+1);return i})()"); await wait(900); console.log("fisher", c, await p.locator(".prompt").textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(500); console.log("said", await p.locator(".toast").textContent()); await pic("fisher"); },
  async cabin() { await pick("players-1"); await pick("go-cabin"); await wait(700); await p.click("text=Front door"); await wait(1200); await pic("cabin"); await p.click("text=Pull apart"); await wait(1900); await pic("cabin-apart"); await p.click("text=Pull apart"); await p.click("text=Build it"); await wait(6500); await pic("cabin-build"); await p.locator("input[type=range]").fill(String(83)); await p.click("text=Walk inside"); await wait(700); await pic("walk-porch");
    const at = () => p.evaluate("(()=>{const w=cabinRacer.players[0].walker;return [w.x,w.y-cabinRacer.cabin.y,w.z,w.yaw].map(v=>v.toFixed(1)).join()})()"), hold = async (k: string, ms: number) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); }; console.log("porch", await at()); await pic("walk-stairs"); await hold("w", 1500); console.log("stairs", await at()); await wait(300); await pic("walk-top");
    await p.evaluate("(()=>{const w=cabinRacer.players[0].walker;w.put(-3.2,-5.5,Math.PI,cabinRacer.cabin.y+5.2)})()"); await wait(300); console.log("deck", await at(), await p.locator(".prompt").textContent()); await pic("walk-door"); await hold("w", 550); console.log("in", await at(), await p.locator(".prompt").textContent()); await wait(500); await pic("walk-in"); await hold("a", 580); await wait(500); console.log("room", await at(), await p.locator(".prompt").textContent()); await pic("walk-in2"); await hold("w", 900); console.log("across", await at(), await p.locator(".lap").textContent()); await pic("walk-in3"); },
  async night() { await pick("players-2"); await pick("split-columns"); await pick("night-1"); await wait(500); await pic("night-menu"); await p.click("#go-race"); await green(); await p.keyboard.down("w"); await p.keyboard.down("ArrowUp"); await wait(2400); await pic("night-side"); await p.keyboard.up("w"); await p.keyboard.up("ArrowUp"); await home(); await pick("night-0"); await pick("players-1"); },
  async extras() { await pick("players-2"); await p.click("#go-ride"); await wait(700); const put = (i: number, x: number, z: number, yaw: number) => p.evaluate(`cabinRacer.sim.put(cabinRacer.players[${i}].sled,${x},${z},${yaw})`), toast = (i: number) => p.locator(".toast").nth(i).textContent();
    await put(0, -32, 3.1, Math.PI / 2); await put(1, 26, -48, Math.PI); await p.keyboard.down("w"); await p.keyboard.down("ArrowUp"); await wait(1100); await p.keyboard.up("ArrowUp"); console.log("baby moose P2:", await toast(1), "|", await p.locator(".lap").first().textContent()); await wait(500); await p.keyboard.up("w"); await wait(300); await pic("garage"); console.log("garage", await state());
    await p.evaluate("(()=>{for(const q of cabinRacer.players)q.sled.vx=q.sled.vz=0})()"); await p.keyboard.press(".", { delay: 80 }); await wait(400); const off = await state(); await p.keyboard.press(".", { delay: 80 }); await wait(400); console.log("P2 off", off.includes('"foot":true'), "back on", !(await state()).includes('"foot":true')); await p.keyboard.down("s"); await wait(1500); await p.keyboard.up("s"); console.log("backed out", await state());
    await p.evaluate("(()=>{const g=cabinRacer,c=g.camps[0],k=c.camp.colliders.find(k=>k.kind==='hut'&&k.r>0),[x,z]=c.toWorld(k.x,k.z);g.players[0].sled.parked=true;g.players[0].walker.put(x+k.r+1,z,-Math.PI/2);window.hut=[x,z,k.r]})()"); await p.keyboard.down("w"); await wait(900); await p.keyboard.up("w"); await p.keyboard.down("a"); await wait(1100); await p.keyboard.up("a"); await wait(400); await pic("hut"); console.log("hut gap", await p.evaluate("(()=>{const w=cabinRacer.players[0].walker;return (Math.hypot(w.x-hut[0],w.z-hut[1])-hut[2]).toFixed(2)})()")); await home(); await pick("players-1"); },
  async animals() { await pick("players-1"); await p.click("#go-ride"); await wait(600); const list = await p.evaluate("cabinRacer.level.animals.map(a=>[a.kind,...(a.at??a.run[Math.floor(a.run.length/2)])])") as [string, number, number][], seen = new Set<string>();
    for (const [kind, e, n] of list) { if (seen.has(kind)) continue; seen.add(kind); await p.evaluate(`(()=>{const g=cabinRacer,t=g.world.track,s=g.players[0].sled,i=(()=>{let b=0,d=1e9;for(let k=0;k<t.n;k++){const q=Math.hypot(t.x[k]-(${e}),t.z[k]+(${n}));if(q<d){d=q;b=k}}return b})(),near="${kind}"==="moose"||"${kind}"==="bear",x=near?t.x[(i-22+t.n)%t.n]:(${e})-38,z=near?t.z[(i-22+t.n)%t.n]:(${-n})+14;g.sim.put(s,x,z,Math.atan2((${e})-x,z+(${n})));s.vx=s.vz=0;g.players[0].chase.reset()})()`); await wait(2500); await pic(`see-${kind}`); console.log(kind, await p.locator(".toast").textContent().catch(() => ""), await state()); } },
  /** On foot: walk, run, one jump per press, and Tom Collins bringing the sled. Then too far off the map. */
  async garage() {
    await pick("players-1"); await p.click("#go-ride"); await wait(650); await bare(true);
    await pose("[-40,c+5,3]", "[-10,c+6,3]", 47); await wait(450); await pic("garage-aspen"); await bare(false);
  },
  async jumps() {
    await pick("players-1");
    for (const pad of [false,true]) {
      await js(`padOn(${pad})`); await p.click("#go-ride"); await wait(650);
      const walk = "cabinRacer.players[0].walker";
      await js(`(()=>{const g=cabinRacer,q=g.players[0];q.sled.parked=true;const h=g.height;
        for(let x=-170;x<=170;x+=5) for(let z=-120;z<=110;z+=5) {
          const slope=(h(x,z-18)-h(x,z))/18;
          if(slope<.17||slope>.24||Math.hypot(x,z)<60)continue;
          if(Array.from({length:23},(_,j)=>h(x,z-j-1)-h(x,z-j)).some(v=>v<.1||v>.31))continue;
          const t=g.world.trees;if(t.x.some((X,k)=>Math.abs(X-x)<3&&t.z[k]>z-26&&t.z[k]<z+3))continue;
          window.rise=[x,z,0];return;
        }throw Error("No uphill test strip")})()`);
      const results=[];
      for (const gait of ["still","walking","running"]) {
        await js(`${walk}.put(...rise)`); await wait(300);
        if(pad) await js(`tilt(1,${gait==="still"?0:-1});hold(1,${gait==="running"?1:0})`);
        else { if (gait!=="still") await p.keyboard.down("w"); if (gait==="running") await p.keyboard.down("Shift"); }
        await wait(480);
        await js(`(()=>{const w=${walk};window.startZ=w.z;window.hops=0;window.peak=0;window.before=[w.speed.toFixed(1),(w.y-cabinRacer.height(w.x,w.z)).toFixed(3)];const step=w.step.bind(w);w.step=(i,dt)=>{const up=w.flying;step(i,dt);if(!up&&w.flying)hops++;peak=Math.max(peak,w.y-cabinRacer.height(w.x,w.z))}})()`);
        if(pad) await js("hold(0,1)"); else await p.keyboard.down("Space");
        await wait(390);
        const delta = await js(`startZ-${walk}.z`) as number;
        await wait(560);
        if(pad) await js("hold(0,0);hold(1,0);tilt(1,0)"); else {await p.keyboard.up("Space");await p.keyboard.up("Shift");await p.keyboard.up("w");}
        const result = await js(`(()=>{const w=${walk};delete w.step;return {before,hops,height:+peak.toFixed(2),landed:!w.flying}})()`) as {hops:number,height:number,landed:boolean};
        console.log(pad?"pad":"keys",gait,JSON.stringify(result),"forward",delta.toFixed(1));
        results.push(result.hops===1 && result.height>.6 && result.landed && (gait==="still"?Math.abs(delta)<.1:delta>(gait==="running"?3.5:2)));
      }
      if (results.includes(false)) bad.push("Jumps failed on "+(pad?"pad":"keys"));
      await home();
    }
    await js("padOn(false)");
  },
  async walk() {
    await pick("players-1"); await p.click("#go-ride"); await wait(700); await placeMe(300, 0, 0); await wait(300); await p.keyboard.press("e", { delay: 80 }); await wait(500); const w = "cabinRacer.players[0].walker", s = "cabinRacer.players[0].sled"; await p.keyboard.down("w"); await wait(1200); await pic("walk-go"); await p.keyboard.down("Space"); await wait(180); console.log("jumping", await js(`${w}.flying`)); await pic("walk-jump"); await wait(1300); console.log("still held, on the ground", !(await js(`${w}.flying`))); await p.keyboard.up("Space"); await p.keyboard.down("Shift"); await wait(2500); await p.keyboard.up("Shift"); await p.keyboard.up("w"); await wait(300);
    const gap = () => js(`Math.hypot(${w}.x-${s}.x,${w}.z-${s}.z).toFixed(1)`); console.log("sled is", await gap(), "m away |", await p.locator(".prompt").textContent()); await p.keyboard.press("r", { delay: 80 }); for (let k = 0; k < 4; k++) { await wait(700); await pic(`bring-${k}`); } await p.waitForFunction(`!cabinRacer.tom.helping(${s})`); await wait(300); await pic("bring-done"); console.log("sled is", await gap(), "m away |", await p.locator(".prompt").textContent(), "| said", await p.locator(".words").first().textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(400); console.log("back on", !(await js(`${w}.onFoot`)));
    await js(`cabinRacer.sim.put(${s},0,1000,Math.PI)`); await wait(900); await pic("too-far"); console.log("edge said", await p.locator(".words").first().textContent());
  },
  /** Skis on, down a hill, a jump, a fall. */
  async resort() {
    await pick("players-1"); await pick("weather-fair"); await pick("go-ski");
    await p.waitForFunction("cabinRacer.players[0]?.walker.skis");
    await wait(600); await pic("park-start");
    await p.keyboard.down("w"); await p.waitForFunction("!!cabinRacer.players[0]?.descent?.target");
    await p.keyboard.up("w");
    const snapshot = () => js(`(()=>{const p=cabinRacer.players[0],w=p.walker;return [w.x,w.y,w.z,w.speed,w.sliding,p.sled.score,p.chair?.lift,p.hud.root.innerText.slice(0,140)]})()`);
    console.log("park start",await snapshot());
    console.log("park time",await js(`(()=>{
      const g=cabinRacer,p=g.players[0],w=p.walker,draw=g.stage.render,read=g.controls.read.bind(g.controls);
      g.stage.render=()=>{};
      g.controls.read=(...args)=>{
        const target=p.descent.target, left=Math.atan2(target.x-w.x,w.z-target.z)-w.yaw;
        const off=Math.atan2(Math.sin(left),Math.cos(left));
        return {...read(...args),throttle:1,steer:w.flying?0:Math.max(-1,Math.min(1,off*3)),boost:Math.abs(off)<.3 && w.speed>11}
      };
      try { for(let i=0;i<2700 && p.descent.target;i++)g.advance(1/30) }
      finally {g.stage.render=draw;g.controls.read=read}
      const result=JSON.parse(localStorage.getItem("cabin-racer-logbook")||"{}").runs?.find(r=>r.route==="Rabbit Ears Park");
      if(!result?.time || result.time>90)throw Error("Park run did not post "+[w.x,w.z,w.speed,w.down]);
      return result;
    })()`));
    await wait(220); await pic("park-finish");
    await js(`(()=>{const g=cabinRacer,p=g.players[0],w=p.walker,r=w.rails[0];
      w.put(r.x-r.fx*9,r.z-r.fz*9,Math.atan2(r.fx,-r.fz));w.ski(true);w.vx=12*r.fx;w.vz=12*r.fz})()`);
    await p.waitForFunction("cabinRacer.players[0]?.walker.sliding");
    await pic("park-grind");
    await p.waitForFunction("cabinRacer.players[0].sled.score>0");
    console.log("box",await snapshot()); await pic("park-points");
    await js(`(()=>{const g=cabinRacer,p=g.players[0],w=p.walker; const {start,chair}=g.lifts.board(0,0),at=g.lifts.seat(0,chair,start);w.put(at.x-1,at.z,at.yaw)})()`);
    await wait(500); await pic("village-board");
    const use = async (i:number) => {
      await p.keyboard.down("e");
      await p.waitForFunction("cabinRacer.players[0]?.chair?.lift==="+i,null,{timeout:4500});
      await p.keyboard.up("e");
      await p.waitForFunction("cabinRacer.players[0].walker.y>cabinRacer.height(cabinRacer.players[0].walker.x,cabinRacer.players[0].walker.z)+4",null,{timeout:17000});
    };
    await use(0);
    await pic("village-lift"); console.log("village",await snapshot());
    await js(`(()=>{const g=cabinRacer,p=g.players[0];const render=g.stage.render;g.stage.render=()=>{};
      try{for(let i=0;i<1250&&p.chair;i++) g.advance(.1)} finally{g.stage.render=render}})()`);
    await wait(440); await pic("village-air");
    await p.keyboard.down("e"); await p.waitForFunction("!cabinRacer.players[0]?.chair"); await p.keyboard.up("e");
    await wait(200); await pic("bowl-exit");
    await js(`(()=>{const g=cabinRacer,p=g.players[0],w=p.walker;if(!w.skis||Math.hypot(w.x-4140,w.z+5600)>40)throw Error("Bowl exit");
      if(g.lifts.near(w.x,w.z)!==1 && !p.hud.root.innerText.includes("Lookout Chair")) throw Error("No transfer guide")})()`);
    await p.keyboard.down("w");
    await p.waitForFunction("cabinRacer.lifts.near(cabinRacer.players[0].walker.x,cabinRacer.players[0].walker.z)===1",null,{timeout:5000});
    await p.keyboard.up("w"); await p.keyboard.down("s");
    await p.waitForFunction("cabinRacer.players[0].walker.speed < 4",null,{timeout:3000});
    await p.keyboard.up("s");
    await use(1); await pic("lookout-chair");
    await js(`(()=>{const g=cabinRacer,p=g.players[0];const render=g.stage.render;g.stage.render=()=>{};
      try{for(let i=0;i<1200&&p.chair;i++)g.advance(.1)}finally{g.stage.render=render}
      const w=p.walker;if(p.chair||!w.skis||Math.hypot(w.x-3960,w.z+6200)>30)throw Error("summit exit")})()`);
    await wait(600); console.log("summit",await snapshot()); await pic("lookout-exit");
    await bare(true);
    for (const [id,from,to] of [
      ["village-chair","h(3402,-3194,42)","h(3362,-3245,4)"],
      ["bowl-transfer","h(4119,-5549,35)","h(4162,-5594,5)"],
      ["lookout-station","h(4001,-6167,47)","h(3952,-6206,5)"],
      ["park-kickers","h(3062,-3792,49)","h(3062,-3698,0)"]
    ]) { await pose(from,to,52); await wait(300); await pic(id); }
    await bare(false); await js("cabinRacer.pose=null");
    await js(`(()=>{const g=cabinRacer;g.set.players=2;g.start('ski');const {start,chair}=g.lifts.board(0,0),at=g.lifts.seat(0,chair,start);
       for(const p of g.players)p.walker.put(at.x-1,at.z,at.yaw)})()`);
    await p.keyboard.down("e"); await p.keyboard.down("Period");
    await p.waitForFunction("cabinRacer.players.every(p=>p.chair?.lift===0)");
    await p.keyboard.up("Period"); await p.keyboard.up("e"); await wait(4400); await pic("lift-two");
    await p.keyboard.down("e"); await p.waitForFunction("!cabinRacer.players[0].chair"); await p.keyboard.up("e");
    if(!await js("cabinRacer.players[0].walker.skis && !!cabinRacer.players[1].chair"))throw Error("independent arrivals");
    console.log("pair boarded and exited independently");
  },
  async freestyle() {
    if (!phone) await pick("players-1");
    await pick("go-ride"); await wait(600);
    await js(`(()=>{
      const g=cabinRacer,p=g.players[0],w=p.walker;
      p.sled.parked=true; w.put(1000,-1480,0); w.ski(true); w.vz=-15;
      window.jumpResult=()=>({down:w.down,combo:w.tricks.combo,points:p.sled.score,skis:w.skis,
        switched:w.tricks.switched,name:w.tricks.name,bank:JSON.parse(localStorage.getItem('cabin-racer-logbook'))?.packs[0].balance});
    })()`);
    await p.keyboard.down("Space"); await wait(70); await p.keyboard.up("Space");
    await p.keyboard.down("d"); await wait(205); await p.keyboard.up("d"); await wait(95);
    await pic("ski-spin");
    await p.waitForFunction("jumpResult().switched && jumpResult().points>0",null,{timeout:4000});
    console.log("180",await js("jumpResult()")); await pic("ski-landing");
    await p.keyboard.down("Space"); await wait(55); await p.keyboard.up("Space");
    await p.keyboard.down("s"); await wait(220); await p.keyboard.up("s");
    await pic("ski-flip");
    await p.waitForFunction("jumpResult().combo===2&&jumpResult().bank>400",null,{timeout:4000});
    console.log("Switch backflip",await js("jumpResult()")); await pic("ski-combo");
  },
  async ski() {
    await pick("players-1"); await p.click("#go-ride"); await wait(700); await js(`(()=>{const g=cabinRacer,h=g.height;let b={f:0};for(let x=-600;x<=600;x+=40)for(let z=-600;z<=600;z+=40)for(let k=0;k<8;k++){const y=k*Math.PI/4,at=d=>[x+Math.sin(y)*d,z-Math.cos(y)*d],[q,r]=at(110),f=h(x,z)-h(q,r);if(f>b.f&&f<42&&![0,20,40,60,80,100].some(d=>{const [q,r]=at(d);return g.world.trees.x.some((t,i)=>Math.hypot(t-q,g.world.trees.z[i]-r)<7)}))b={x,z,y,f}}const w=g.players[0].walker;g.players[0].sled.parked=true;w.put(b.x,b.z,b.y);window.hill=b})()`); await wait(500); console.log("hill", await js("JSON.stringify(hill)"), "|", await p.locator(".prompt").textContent()); await p.keyboard.press("f", { delay: 80 }); await wait(500); await pic("ski-on"); await p.keyboard.down("w"); await wait(1800); await pic("ski-go"); await p.keyboard.down("Shift"); await wait(900); await pic("ski-tuck"); console.log("speed", await js("cabinRacer.players[0].walker.speed.toFixed(1)"), await fps()); await p.keyboard.up("Shift"); await p.keyboard.down("d"); await wait(500); await pic("ski-turn"); await p.keyboard.up("d"); await p.keyboard.press("Space", { delay: 80 }); await wait(200); await pic("ski-jump"); await p.keyboard.up("w"); await p.keyboard.down("s"); await wait(3500); await p.keyboard.up("s"); console.log("stopped", await js("cabinRacer.players[0].walker.speed.toFixed(1)"), await p.locator(".prompt").textContent());
  },
  /** What stands about for the free ride: Eric's hut, the horses, Santa's trees, a baby moose, an eagle on its nest. */
  async places() {
    if (!phone) await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); await bare(true); const see = async (n: string, o: string, d: number, up: number, fov = 45, turn = 0) => { await js(`(()=>{const g=cabinRacer,o=${o},y=(o.yaw??0)+${turn};window.at={x:o.x+Math.sin(y)*${d},z:o.z-Math.cos(y)*${d},o}})()`); await pose(`h(at.x,at.z,${up})`, "[at.o.x,Math.max(at.o.y??-99,g.height(at.o.x,at.o.z))+1,at.o.z]", fov); await wait(500); await pic(n); };
    await see("place-eric", "g.eric", 13, 3, 45, 0.5); await see("place-santa", "g.santa", 17, 5, 50, 0.4); await see("place-horses", "g.herd.all[1]", 11, 3, 50, 0.6); await see("place-horse", "g.herd.all[0]", 5, 1.8, 45, 1.2); await see("place-moose", "g.calves.spots[3]", 7, 2, 45); await see("place-eagle", "g.birds.all.find(b=>b.kind===1)", 16, 14, 40); await js("cabinRacer.pose=null"); await bare(false); console.log("places", await state(), await fps());
  },
  /** Eric Young's birds: a hello, the binoculars, a mark, his hint. */
  async birds() {
    if (!phone) await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); const w = "cabinRacer.players[0].walker", use = () => phone ? p.locator("#t-act").tap() : p.keyboard.press("e", { delay: 80 }), look = () => phone ? p.locator("#t-look").tap() : p.keyboard.press("q", { delay: 80 }), prompt = () => p.locator(".prompt").textContent(), said = () => p.locator(".words").first().textContent();
    await js(`(()=>{const g=cabinRacer,e=g.eric,x=e.x+Math.sin(e.yaw)*3.6,z=e.z-Math.cos(e.yaw)*3.6;g.players[0].sled.parked=true;${w}.put(x,z,Math.atan2(e.x-x,z-e.z))})()`); await wait(700); console.log("at Eric:", await prompt()); await use(); await wait(900); await pic("birds-eric"); console.log("said:", await said()); await wait(2500); await use(); await wait(700); console.log("again:", await said());
    await js(`(()=>{const g=cabinRacer,b=g.birds.all.filter(b=>!b.round).sort((a,c)=>Math.hypot(a.x,a.z)-Math.hypot(c.x,c.z))[0];window.bird=b;const d=26,a=.6,x=b.x+Math.cos(a)*d,z=b.z+Math.sin(a)*d;${w}.put(x,z,Math.atan2(b.x-x,z-b.z))})()`); await wait(700); await pic("birds-far"); console.log("walking:", await prompt()); await look(); await wait(900); await pic("birds-glass"); console.log("in the glass:", await prompt(), "| lens:", (await p.locator(".lens").first().textContent())?.slice(0, 160)); await use(); await wait(700); await pic("birds-marked"); console.log("found", await js("[...cabinRacer.birds.found].join()"), "said:", await said(), await fps()); await look(); await wait(500); console.log("put away:", await prompt());
  },
  /** On a horse: up, a walk, a canter, a jump, down. */
  async horse() {
    if (!phone) await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); const w = "cabinRacer.players[0].walker"; await js(`(()=>{const g=cabinRacer,o=g.herd.all[1],x=o.x+Math.cos(o.yaw)*2,z=o.z+Math.sin(o.yaw)*2;g.players[0].sled.parked=true;${w}.put(x,z,Math.atan2(o.x-x,z-o.z))})()`); await wait(700); console.log("beside:", await p.locator(".prompt").textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(900); await pic("horse-up"); await p.keyboard.down("w"); await wait(1500); await pic("horse-walk"); await p.keyboard.down("Shift"); await wait(1500); await pic("horse-run"); console.log("speed", await js(`${w}.speed.toFixed(1)`), await fps()); await p.keyboard.press("Space", { delay: 80 }); await wait(180); await pic("horse-jump"); await p.keyboard.up("Shift"); await p.keyboard.up("w"); await wait(1500); console.log("standing:", await p.locator(".prompt").textContent()); await p.keyboard.press("e", { delay: 80 }); await wait(500); console.log("off", !(await js(`!!${w}.mount`))); await pic("horse-off");
  },
  async ground() {
    if (level!=="valley") throw Error("Use LEVEL=valley");
    await pick("players-1"); await pick("rivals-3"); await pick("laps-1");
    await pick("weather-fair"); await pick("go-race");
    await green();
    if (await js("!!cabinRacer.sim.course")) throw Error("Ground race selected rings");
    await js(`(()=>{
      const g=cabinRacer, sim=g.sim, me=g.players[0].sled, step=sim.step.bind(sim);
      window.lap={rescues:0,high:0};
      let towing=false;
      sim.step=()=>{
        if (g.tom.helping(me) && !towing) lap.rescues++;
        towing=g.tom.helping(me);
        for(let k=0;k<32&&sim.phase==="run";k++) {
          step([sim.autopilot(me)]);
          lap.high=Math.max(lap.high,me.passed);
          if (me.parked || me.buried || me.lost) break;
        }
      };
    })()`);
    await p.waitForFunction("cabinRacer.sim.phase==='over'||cabinRacer.sim.time>2200",null,{timeout:140000});
    const result=await js(`(()=>{const g=cabinRacer,s=g.players[0].sled,t=g.world.track;
      return {...lap,done:s.done,km:t.length/1000,laps:s.laps,of:t.gates.length,score:s.score}})()`) as {done:number;laps:number;of:number;high:number};
    console.log("Fantasy lap",result);
    if (!result.done || result.laps<1 || result.high<result.of) throw Error("Incomplete ground race");
    await p.waitForSelector("#again",{timeout:15000}); await pic("ground-results");
    await js("delete cabinRacer.sim.step");
  },
  async routes() {
    if (level!=="real") throw Error("Use LEVEL=real");
    for (const route of ["circuit","road","trail"]) {
      await pick("route-"+route);
      await pick("rivals-3");
      await pick("weather-fair");
      await pick("go-race");
      await p.waitForFunction(`window.cabinRacer?.level.route==="${route}"&&cabinRacer.players.length===1`,null,{timeout:120000});
      await green();
      await pic(route+"-grid");
      await js(`(()=>{
        const g=cabinRacer, sim=g.sim, me=g.players[0].sled, step=sim.step.bind(sim);
        window.roadRun={lost:0,time:0};
        sim.step=()=>{
          for(let k=0;k<38&&sim.phase==="run";k++){
            step([sim.autopilot(me)]);
            if (me.lost||me.parked||me.buried) { roadRun.lost++;break; }
            roadRun.time=sim.time;
          }
        }
      })()`);
      await p.waitForFunction("cabinRacer.sim.phase==='over'||roadRun.time>cabinRacer.world.track.length/14",null,{timeout:125000});
      const result=await js(`(()=>{const g=cabinRacer,s=g.players[0].sled;return {passed:s.passed,of:g.world.track.gates.length,done:s.done,score:s.score,...roadRun}})()`) as {done:number;passed:number;of:number};
      console.log(route,result);
      if (!result.done || result.passed!==result.of) throw Error(route+" failed");
      await p.waitForSelector("#again",{timeout:12000});
      await pic(route+"-results");
      if (!await p.getByRole("columnheader",{name:"Gates"}).count()) throw Error("No checkpoints column");
      await p.getByRole("button",{name:"Menu",exact:true}).click();
      await p.waitForSelector("#go-race");
      await js("delete cabinRacer.sim.step");
    }
    await pick("book-2"); await pic("road-records");
    for (const title of ["Park circuit","SLO by road","SLO single-track"]) {
      await p.locator(".logbook").getByText(title,{exact:true}).first().waitFor();
    }
  },
  async roads() {
    if (level!=="real") throw Error("Use LEVEL=real");
    await pick("go-ride"); await wait(850);
    console.log("map",await js(`(()=>{const g=cabinRacer,w=g.world,r=g.stage.renderer;
      if (!g.calves.spots.every(c=>Number.isFinite(c.x+c.y+c.z)))throw Error("Missing moose");
      return {surface:w.beds.length,houses:w.houses.length,moose:g.calves.spots.length,maxTexture:r.capabilities.maxTextureSize,trees:w.trees.n}
    })()`));
    await p.keyboard.press("m");
    await pick("map-key"); await p.getByRole("button",{name:"Lake & cabin"}).click(); await pic("atlas-lake");
    await pick("map-fit"); await pick("map-key"); await p.getByRole("button",{name:"Hahns Peak",exact:true}).last().click();
    await pic("atlas-peak"); await pick("close-map");
    await bare(true);
    const views = [
      ["visitor",2027,17,-2606,1979,4,-2622,50],
      ["marina",221,16,-2306,218,4,-2264,52],
      ["quay",-98,14,73,-21,4,85,52],
      ["summit",4160,140,-6365,3910,5,-6415,50],
      ["clark",4789,35,8537,4848,0,8610,59],
      ["outpost",3405,22,-1799,3456,6,-1875,55],
      ["cabin-road",-19,3,38,-18,2,97,65],
    ] as const;
    for(const [label,x,y,z,u,v,q,fov] of views){
      await pose(`h(${x},${z},${y})`,`h(${u},${q},${v})`,fov);
      await wait(400); await pic(label);
    }
    for(const [label,road] of [["packed","County roads 62 and 129"],["ruts","Lake single-track"],["climb","Lookout switchbacks"]]){
      await js(`(()=>{const g=cabinRacer,b=g.world.beds.find(p=>p.road.name===${JSON.stringify(road)}),i=Math.floor(b.x.length*.45),at=(j,k)=>[b.x[j],g.height(b.x[j],b.z[j])+k,b.z[j]];
        g.pose={from:at(i,4.5),at:at(i+7,1),fov:66};
      })()`);
      await wait(450); await pic(label);
    }
    await bare(false);
    await js("cabinRacer.pose=null");
  },
  /** Walk from the west corner up the stairs to the door. */
  async entrance() {
    const at = () => js("(()=>{const w=cabinRacer.players[0].walker;return [w.x,w.y-cabinRacer.cabin.y,w.z].map(v=>v.toFixed(1)).join()+(w.indoors?' inside':'')})()"); await pick("players-1"); await p.click("#go-ride"); await wait(900); await js("cabinRacer.players[0].sled.parked=true;cabinRacer.players[0].walker.put(-17,-8.9,Math.PI/2)"); await bare(true);
    for (const [n, from, to] of [["front", "[-3.2,c+5,-30]", "[-2,c+5,0]"], ["corner", "[-17,c+9,-22]", "[-3,c+4,-6]"], ["door", "[-3.2,c+7.2,-9.5]", "[-3.2,c+6.8,0]"], ["side", "[11,c+7,-14]", "[-3,c+5,-6]"]]) { await pose(from, to, 55); await wait(500); await pic("entrance-" + n); } await js("cabinRacer.pose=null"); await bare(false); await wait(600); await pic("entrance-1");
    const walker="cabinRacer.players[0].walker";
    await p.keyboard.down("w");
    try {
      await p.waitForFunction(walker+".x>-9",{},{timeout:5000}); await pic("entrance-2");
      await p.waitForFunction(walker+".x>-3.5",{},{timeout:5000}); await js(walker+".face(Math.PI)");
      await p.waitForFunction(walker+".indoors",{},{timeout:5000});
    } finally { await p.keyboard.up("w"); }
    await pic("entrance-inside"); console.log(await at(), await fps());
  },
  /** The whole map: on the front page, over the ride, on a controller, and when paused. */
  async chart() {
    const up = () => js("!!document.querySelector('#map-screen .whole')"), check = async (open: boolean) => {
      if ((await up()) !== open) throw Error(open ? "Map did not open" : "Map stuck open");
    };
    await wait(400); await pic(phone ? "chart-phone-menu" : "chart-menu");
    for (const page of ["race-setup", "lobby-logbook", "lobby-settings", "lobby-play"]) {
      await p.click(`#${page}`);
      if (await js("(()=>{const map=document.querySelector('.home .map-preview'),m=map.getBoundingClientRect();return [...document.querySelectorAll('.home :is(h1,h2,button,label,summary,section)')].some(e=>{const a=e.getBoundingClientRect();return !map.contains(e)&&!e.contains(map)&&a.width&&a.left<m.right&&a.right>m.left&&a.top<m.bottom&&a.bottom>m.top})})()")) throw Error("Map covers part of " + page);
    }
    await p.locator(".map-preview").click(); await check(true);
    await pick("map-plus");
    await p.waitForFunction("document.querySelector('.map-paper').scrollHeight>document.querySelector('.map-paper').clientHeight");
    await pick("map-fit");
    await pick("map-book-3"); await p.getByText(/of [0-9]+ earned/).waitFor(); await pic("milestones");
    await p.locator(".logbook .back").click(); await pick("map-book-0");
    await p.getByText("Hand saw", {exact: true}).waitFor(); await pic("belongings");
    await p.locator(".logbook .back").click(); await p.locator(".map-drawer .back").click(); await pick("close-map"); await check(false);
    if (!phone) await pick("players-1"); await p.click("#go-ride"); await wait(750);
    if (phone) await p.locator("#map-button").tap(); else await p.keyboard.press("m");
    await check(true); const t = await js("cabinRacer.sim.time"); await wait(300);
    if (await js("cabinRacer.sim.time") !== t) throw Error("Map failed to freeze the game");
    await pic(phone ? "chart-phone-ride" : "chart-ride");
    if (phone) { await p.locator("#close-map").tap(); await check(false); return; }
    await p.keyboard.press("m"); await check(false); await js("padOn(true)"); await wait(300);
    for (const k of [17,8,16]) { await press(k,160); await check(true); await press(k,160); await check(false); }
    await pick("map-button"); await check(true); await wait(550); await press(1); await check(false);
    await p.keyboard.press("Escape"); await wait(400); await pic("chart-pause");
    await p.locator(".map-preview").click(); await check(true); await p.keyboard.press("Escape"); await check(false);
    await pick("resume"); await p.waitForFunction(`cabinRacer.sim.time > ${t}`); console.log("Map, inventory and achievements OK");
  },
  /** The race through the rings: the start, a good and a missed ring, a crash, and the finish; with a pilot that flies from ring to ring. */
  async circuit() {
    const two = !phone && !process.env.HORSES;
    if (!phone) await pick(two ? "players-2" : "players-1");
    await pick("go-rings");
    await green();
    const s = "cabinRacer.players[0].sled";
    if (phone) {
      const session = await p.context().newCDPSession(p);
      const button = async (id:string) => {
        const box = (await p.locator(id).boundingBox())!;
        return {x:box.x+box.width/2, y:box.y+box.height/2};
      };
      const power = { ...await button("#t-go"), id:1 };
      const stick = { ...await button("#stick"), id:2 };
      if (await p.locator("#t-go").textContent() !== "Power") throw Error("No flight throttle");
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[power,stick]});
      await p.waitForFunction(s+".flight?.v > 43");
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[power,{...stick,y:stick.y+42}]});
      await p.waitForFunction(s+".flight?.pitch > .45");
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[power,{...stick,y:stick.y-44}]});
      await p.waitForFunction(s+".flight?.pitch < -.25");
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      const speed = await js(s+".flight.v") as number;
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[await button("#t-brake")]});
      await p.waitForFunction(s+".flight?.v < "+(speed-3));
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      console.log("Touch throttle, pull, push and air brake verified");
      await pic("circuit-touch");
    }
    await js(`(()=>{const g=cabinRacer,sim=g.sim,step=sim.step.bind(sim),s=g.players[0].sled;
      window.proof={wreck:-1,back:-1,between:false};
      sim.step=()=>{for(let j=0;j<12&&sim.phase==='run';j++){
        const inputs=g.players.map(p=>sim.autopilot(p.sled));
        if(s.ring>=2&&proof.wreck<0) inputs[0]={...inputs[0],ahead:-1,throttle:1};
        step(inputs);
        if(s.dead>0 && proof.wreck<0)proof.wreck=s.ring;
        if(proof.wreck>=0 && proof.back<0 && s.dead<=0 && s.flight)proof.back=s.ring;
        if(sim.phase==='run'&&g.players.some(p=>p.sled.done))proof.between=true;
      }}
    })()`);
    await p.waitForFunction("proof.back>=0", null, {timeout:20000});
    await pic("circuit-relaunch");
    await p.waitForFunction("cabinRacer.sim.phase==='over'", null, {timeout:90000});
    await p.waitForSelector("#again", {timeout:15000});
    console.log("circuit", await js("JSON.stringify({...proof,rings:cabinRacer.sim.course.rings.length,riders:cabinRacer.players.map(p=>[p.sled.ring,p.sled.done,p.sled.missed])})"));
    if (!await js("proof.wreck>=0 && proof.back===proof.wreck && (cabinRacer.players.length===1 || proof.between) && cabinRacer.players.every(p=>p.sled.done>0 && p.sled.ring>=cabinRacer.sim.course.rings.length)")) throw Error("Ring race failed");
    await pic(phone ? "circuit-phone" : two ? "circuit-two" : "circuit-horse");
    await js("delete cabinRacer.sim.step");
    await pick("again");
    await p.waitForFunction("cabinRacer.sim.course && cabinRacer.players.every(p=>p.sled.ring===0 && !p.sled.done)");
  },
  async rings() {
    await js("padOn(true)"); for (const two of [false, true]) { await pick(two ? "players-2" : "players-1"); await wait(200); await pick("go-rings"); await wait(1500); await pic(`rings-grid${two ? "-2" : ""}`); await green(); await js("hold(7,1);hold(0,1)"); await wait(700); await pic(`rings-off${two ? "-2" : ""}`);
      await js(`(()=>{const g=cabinRacer,s=g.players[0].sled;window.fly1=()=>{const c=g.sim.course,r=c.rings[s.ring%c.rings.length],f=s.flight;if(!f)return;const dx=r.x-s.x,dy=r.y-s.y,dz=r.z-s.z,d=Math.hypot(dx,dz);let a=Math.atan2(dx,-dz)-s.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));tilt(0,Math.max(-1,Math.min(1,a*2.2)));tilt(1,Math.max(-1,Math.min(1,(Math.atan2(dy,d)-f.pitch)*3)))};window.pilot=setInterval(fly1,16)})()`);
      for (let i = 0; i < 5; i++) { await wait(two ? 1500 : 5000); await pic(`rings-${two ? "two" : "fly"}-${i}`); console.log(await js("(()=>{const g=cabinRacer,s=g.players[0].sled;return `ring ${s.ring} of ${g.sim.course.rings.length}, ${Math.round(s.flight?.v??0)} m/s, ${Math.round(s.y-g.height(s.x,s.z))} m up, others ${g.sim.sleds.slice(0,4).map(q=>q.ring)}`})()"), await fps()); }
      if (!two) { await js("clearInterval(pilot);tilt(0,0);tilt(1,-1)"); await wait(2500); await pic("rings-crash"); await wait(3000); await pic("rings-back"); console.log("after the crash", await js("cabinRacer.players[0].sled.ring"), await js("!!cabinRacer.players[0].sled.flight")); await js("tilt(1,0)"); await js("(()=>{const g=cabinRacer,s=g.players[0].sled;s.ring=g.sim.course.rings.length-2;const r=g.sim.course.rings[s.ring];s.x=r.x-r.nx*60;s.y=r.y-r.ny*60;s.z=r.z-r.nz*60;s.yaw=Math.atan2(r.nx,-r.nz);window.pilot=setInterval(fly1,16)})()"); await wait(9000); await pic("rings-finish"); console.log("end", await js("cabinRacer.sim.phase"), await js("cabinRacer.players[0].sled.done")); }
      await js("clearInterval(pilot);tilt(0,0);tilt(1,0);hold(7,0);hold(0,0)"); await home(); } await js("padOn(false)");
  },
  /** The Christmas tree, from Santa to the star. */
  async tree() {
    if (!phone) await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); const G = "cabinRacer", q = `${G}.players[0]`, w = `${q}.walker`, use = () => phone ? p.locator("#t-act").tap() : p.keyboard.press("e", { delay: 25 }), step = () => js(`${G}.hunt.step`), prompt = () => p.locator(".prompt").textContent(), tell = async (n: string) => { await pic(n); console.log(n, await step(), "|", await prompt(), "|", await p.locator(".words").first().textContent()); };
    /** Player 1 on foot, `d` metres from a thing and facing it. */ const by = (o: string, d: number, a = 2) => js(`(()=>{const g=${G},o=${o},x=o.x+Math.cos(${a})*${d},z=o.z+Math.sin(${a})*${d};${q}.sled.parked=true;${w}.put(x,z,Math.atan2(o.x-x,z-o.z))})()`);
    await js(`(()=>{const g=${G},s=g.santa,x=s.x+Math.sin(s.yaw)*4,z=s.z-Math.cos(s.yaw)*4;${q}.sled.parked=true;${w}.put(x,z,Math.atan2(s.x-x,z-s.z))})()`); await wait(700); await use(); await wait(700); await tell("tree-santa"); await by("g.santa.samples[1]", 2.6, 1.2); await wait(500); await tell("tree-choose"); await use(); await wait(600); await tell("tree-chosen");
    await by("g.places.tree", 16); await wait(700); await tell("tree-find"); await by("g.places.tree", 2.4); await wait(400); for (let i = 0; i < 7; i++) { await use(); await wait(70); } await tell("tree-saw"); for (let i = 0; i < 20 && await step() === "saw"; i++) { await use(); await wait(70); } await wait(700); await tell("tree-falls"); await wait(1500);
    await js(`(()=>{const g=${G},t=g.places.tree;${q}.sled.parked=false;g.sim.put(${q}.sled,t.x+5,t.z+3,0)})()`); await wait(500); await tell("tree-down"); await js(`${w}.onFoot`) && await by("g.players[0].sled", 2); await wait(400); for (let i = 0; i < 3 && await step() === "down"; i++) { await use(); await wait(600); } await tell("tree-strapped"); if (await js(`${w}.onFoot`)) { await use(); await wait(500); }
    await p.keyboard.down("w"); await wait(2200); await pic("tree-haul"); console.log("speed", await js(`Math.hypot(${q}.sled.vx,${q}.sled.vz).toFixed(1)`), await fps()); await p.keyboard.up("w"); await js(`${G}.sim.put(${q}.sled,-22,-14,Math.PI/2)`); await wait(1500); await tell("tree-home"); await use(); await wait(600); if (!(await js(`${w}.onFoot`))) console.log("still on the sled"); await js(`(()=>{const h=${G}.hunt.goal(0,{x:0,z:0,y:0,sled:{x:0,z:0}});${w}.put(h.x+2.5,h.z,-Math.PI/2)})()`); await wait(400); await use(); await wait(700); await tell("tree-carry");
    await js(`(()=>{const c=${G}.world.cabinY+5.12;${w}.put(-3,0,Math.PI);${w}.y=c})()`); await wait(700); await tell("tree-inside"); await use(); await wait(600); await tell("tree-up"); for (let i = 0; i < 6; i++) { await use(); await wait(120); } await tell("tree-half"); for (let i = 0; i < 12 && await step() === "trim"; i++) { await use(); await wait(120); } await wait(900); await tell("tree-done"); console.log(await fps());
  },
  /** Two at once: one in the binoculars, one on a horse; then both at the tree. */
  async pair() {
    await pick("players-2"); await p.click("#go-ride"); await wait(700); const q = (i: number) => `cabinRacer.players[${i}].walker`; await js(`(()=>{const g=cabinRacer,b=g.birds.all.filter(b=>!b.round)[4],o=g.herd.all[2];g.players.forEach(p=>{p.sled.parked=true});${q(0)}.put(b.x+20,b.z,-Math.PI/2);${q(1)}.put(o.x+Math.cos(o.yaw)*1.8,o.z+Math.sin(o.yaw)*1.8,o.yaw)})()`); await wait(600); console.log("prompts", await p.locator(".prompt").allTextContents()); await p.keyboard.press("q", { delay: 80 }); await p.keyboard.press("Period", { delay: 80 }); await wait(1200); console.log("on a horse", await js(`!!${q(1)}.mount`), "in the glass", await js("cabinRacer.players[0].zoom")); await pic("pair-spy");
    await js(`(()=>{const g=cabinRacer,t=g.places.tree;g.hunt.step="saw";g.players[0].spy=false;${q(0)}.put(t.x+2.4,t.z,-Math.PI/2);${q(1)}.put(t.x-2.4,t.z,Math.PI/2)})()`); await wait(1200); await p.keyboard.press("e", { delay: 60 }); await p.keyboard.press("Period", { delay: 60 }); await wait(300); console.log("cut by both", await js("cabinRacer.hunt.cut.toFixed(2)")); await pic("pair-saw"); console.log(await fps()); await home(); await pick("players-1");
  },
  /** How far the camera is behind a rider who has just got on a horse. */
  async mount() { await pick("players-1"); await p.locator("#go-ride").click(); await wait(700); const w = "cabinRacer.players[0].walker"; await js(`(()=>{const g=cabinRacer,o=g.herd.all[1],x=o.x+Math.cos(o.yaw)*2,z=o.z+Math.sin(o.yaw)*2;g.players[0].sled.parked=true;${w}.put(x,z,Math.atan2(o.x-x,z-o.z))})()`); const far = () => js(`(()=>{const c=cabinRacer.stage.views[0].cam.position,w=${w};return [Math.hypot(c.x-w.x,c.z-w.z).toFixed(1),(c.y-w.y).toFixed(1),w.room.toFixed(1),w.inside(),w.huts.filter(h=>h.r>0&&!h.low&&Math.hypot(h.x-w.x,h.z-w.z)<h.r+12).map(h=>[(h.x-w.x).toFixed(1),(h.z-w.z).toFixed(1),h.r]).join(";")].join(" ")})()`); await wait(700); console.log("before", await far()); await p.keyboard.press("e", { delay: 80 }); for (let k = 0; k < 8; k++) { await wait(250); console.log(k, await far()); } },
  /** A name typed with nothing but a controller. */
  async padname() {
    await js("(()=>{const g=cabinRacer;g.set.riders.forEach(r=>{r.built=false});g.home()})()"); await pick("players-1"); await js("padOn(true)"); await p.click("#go-race"); await wait(900); await p.locator("#name").focus(); await wait(500); await press(0); await wait(500); await pic("padname-board"); const seen = [await focus()]; for (const i of [15, 13, 0, 15, 0, 14, 0]) { await press(i); await wait(120); seen.push(await focus()); } await pic("padname-typed"); console.log("typed", JSON.stringify(await p.locator("#name").inputValue()), "focus", seen.join(" > ")); await press(2); await wait(150); console.log("Square rubs out", JSON.stringify(await p.locator("#name").inputValue())); await press(1); await wait(300); console.log("closed", await p.locator("#board").count() === 0, "focus", await focus()); await js("padOn(false)"); await home();
  },
  /** Every way to share the screen, and the button to press when buried. */
  async layouts() {
    await pick("players-2"); await wait(200); await pic("layout-menu"); for (const [split, swap] of [["rows", 0], ["columns", 0], ["stagger", 0], ["stagger", 1]] as const) { await pick(`split-${split}`); await pick(`swap-${swap}`); await p.click("#go-race"); await green(); await p.keyboard.down("w"); await wait(1500); await p.keyboard.up("w"); await js("cabinRacer.players[1].sled.buried=true"); await wait(400); await pic(`layout-${split}-${swap}`); console.log(split, swap, await fps()); if (split === "stagger" && swap) { await p.keyboard.press("Escape"); await wait(300); await pic("layout-pause"); await pick("split-columns"); await wait(300); await pic("layout-changed"); } await home(); } await pick("players-1");
    await js("padOn(true)"); await p.click("#go-ride"); await wait(700); await placeMe(300, 0, 0);
    const buried = "cabinRacer.players[0].sled.buried";
    await js(buried + "=true"); await wait(500); await pic("button-pad");
    for (let k = 0; k < 40 && await js(buried); k++) await press(3, 50);
    if (await js(buried)) throw Error("Triangle did not dig the sled out");
    await p.locator(".prompt").filter({ hasText: "Get off" }).waitFor();
    await tap(3, 0, "cabinRacer.players[0].walker.onFoot");
    await tap(0, 0, "cabinRacer.players[0].walker.flying");
    console.log("Triangle dug out and dismounted, Cross jumped");
    await js("tilt(1,-1)"); await wait(1500); await js("tilt(1,0)"); await pic("foot-pad"); console.log(await p.locator(".prompt").textContent()); await js("padOn(false)");
  },
  async tour() { await pick("players-1"); await p.click("#go-race"); await robot(); await skip(5); for (let i = 0; i < 6; i++) { await skip(9); await wait(250); await pic(`tour-${i}`); } console.log("tour", await state(), await fps()); },
  async finish() { await pick("players-1"); await pick("laps-1"); await p.click("#go-race"); await robot(); await skip(26); await pic("race-a"); await skip(16); await pic("race-b"); await skip(20); await pic("race-c"); await skip(35); console.log("finish", await state()); await wait(4200); await pic("results"); console.log(await p.locator(".sheet").innerText().catch(() => "no results")); },
};
const jump = (i: number) => p.evaluate(`(()=>{const g=cabinRacer,c=g.camps[${i}]??g.camps[0],[x,z]=c.toWorld(-60,8),[a,b]=c.toWorld(0,8);g.sim.put(g.players[0].sled,x,z,Math.atan2(a-x,z-b));})()`);
/** Which way the picture looks, in degrees from straight ahead, and a push of the right stick. */
const view = () => js("(()=>{const q=cabinRacer.players[0],m=q.chase.cam.matrixWorld.elements,yaw=q.walker.onFoot?q.walker.yaw:q.sled.yaw,d=Math.atan2(-m[8],m[10])-yaw;return `${Math.round((d-2*Math.PI*Math.round(d/2/Math.PI))*57.3)} across, ${Math.round(-Math.asin(m[9])*57.3)} up`})()"), aim = async (x: number, y: number, ms: number) => { await js(`tilt(2,${x});tilt(3,${y})`); await wait(ms); await js("tilt(2,0);tilt(3,0)"); await wait(80); };
/** Let the rivals' own driver steer the human sleds, and run the game faster than real time. */
const robot = () => p.evaluate("(()=>{const s=cabinRacer.sim,o=s.step.bind(s);s.step=()=>o(s.sleds.filter(q=>q.human>=0).sort((a,b)=>a.human-b.human).map(q=>s.autopilot(q)))})()"), skip = (sec: number) => p.evaluate(`(async()=>{for(let i=0;i<${sec}*10;i++){cabinRacer.advance(.1);if(i%8===0)await new Promise(r=>setTimeout(r))}})()`);
const layout = await js("({split:cabinRacer.set.split,swap:cabinRacer.set.swap})");
for (const n of want.length ? want : Object.keys(scenes).filter(n => n !== "touch")) {
  await js(`Object.assign(cabinRacer.set,${JSON.stringify(layout)})`);
  await home(); await scenes[n](p);
}
await b.close();
if (bad.length) throw Error("PROBLEMS\n" + [...new Set(bad)].join("\n"));
console.log("no page errors");
