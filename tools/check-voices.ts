/** Who speaks over whom, on the real page: rides, waits, and reads back what the speech player did. `bun tools/check-voices.ts` */
import { chromium } from "playwright-core";
import { strict as assert } from "node:assert";
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] }), p = await b.newPage({ viewport: { width: 1152, height: 720 } }), errors: string[] = [];
p.on("pageerror", e => errors.push(e.message));
await p.addInitScript(`(()=>{navigator.getGamepads=()=>[];/* Somebody may be playing on a real controller meanwhile. */window.said=[];const names=new WeakMap(),d=BaseAudioContext.prototype.decodeAudioData,s=AudioBufferSourceNode.prototype.start,x=AudioBufferSourceNode.prototype.stop;let all;
BaseAudioContext.prototype.decodeAudioData=async function(q){all??=JSON.parse(document.getElementById("voices").textContent);const h=btoa(String.fromCharCode(...new Uint8Array(q).subarray(0,1536))).replace(/=+$/,""),k=Object.keys(all).find(k=>all[k].startsWith(h)),r=await d.call(this,q);if(k)names.set(r,k);return r};
AudioBufferSourceNode.prototype.start=function(...a){const id=names.get(this.buffer);if(id){const e={id,from:this.context.currentTime,to:this.context.currentTime+this.buffer.duration};said.push(e);this.said=e}return s.apply(this,a)};
AudioBufferSourceNode.prototype.stop=function(...a){if(this.said)this.said.to=Math.min(this.said.to,a[0]||this.context.currentTime);return x.apply(this,a)}})()`);
// Use the Quay start line for consistent countdown and tow positions.
const game = new URL(process.env.URL || new URL("../Cabin Racer.html", import.meta.url));
game.searchParams.set("scene","1"); if (!game.hash) game.hash = "quay";
await p.goto(game.href, { timeout: 90000 }); await p.waitForFunction("window.cabinRacer && !document.getElementById('load')", null, { timeout: 90000 });
const js = (s: string) => p.evaluate(s), said = () => js("said.splice(0)") as Promise<{ id: string; from: number; to: number }[]>, wait = (ms: number) => p.waitForTimeout(ms);
/** Nobody talks over anybody. A line that is cut off fades for 0.06 s. */
const alone = (l: { id: string; from: number; to: number }[]) => l.forEach((e, i) => { if (i) assert(e.from >= l[i - 1].to - 0.08, `${e.id} over ${l[i - 1].id}`); });
try {
  await js("cabinRacer.set.riders.forEach(r=>r.built=true);cabinRacer.set.met=true;cabinRacer.set.players=1;cabinRacer.home()"); await p.click("#go-race"); await p.waitForFunction("cabinRacer.sim.phase==='run'", null, { timeout: 15000 }); await wait(900);
  const grid = await said(); console.log("grid", grid.map(e => `${e.id} ${(e.to - e.from).toFixed(1)}s`).join(", ")); alone(grid); assert.deepEqual(grid.slice(-4).map(e => e.id), ["tom.three.1", "tom.two.1", "tom.one.1", "tom.go.1"]); assert(grid[0].id.startsWith("tom.ready")); assert(grid[1].from - grid[0].from > 2.4, "the start line is cut off");
  await js("(()=>{const s=cabinRacer.sim,o=s.constructor.prototype.step.bind(s);s.step=()=>o(s.sleds.filter(q=>q.human>=0).map(q=>s.autopilot(q)))})()"); await wait(24000);
  const race = await said(); console.log("race", race.map(e => e.id).join(", ")); alone(race); assert(race.length > 1 && race.length < 16, `${race.length} lines in 24 s`);
  await js("cabinRacer.home()"); await wait(300); await said(); await p.click("#go-ride"); await wait(1500); await js("(()=>{const g=cabinRacer,s=g.players[0].sled;s.stuck=0;g.sim.put(s,300,40,0)})()"); await wait(400); await p.keyboard.press("r", { delay: 120 }); await wait(5000);
  const tow = await said(); console.log("free ride and a tow", tow.map(e => e.id).join(", ")); alone(tow); assert(tow.some(e => /^tom\.(rescue|dig)/.test(e.id)), "nobody came");
  await p.keyboard.press("Escape"); await wait(500); await said(); await wait(1500); assert.equal((await said()).length, 0, "talks in a pause"); assert.deepEqual(errors, []); console.log("one voice at a time, quiet in a pause");
} finally { console.log("errors", errors.slice(0, 3)); await b.close(); }
