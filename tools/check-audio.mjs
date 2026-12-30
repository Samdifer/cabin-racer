import { chromium, webkit } from "playwright-core";
import { silence } from "./silence.ts";
import { strict as assert } from "node:assert";
import { writeFileSync, mkdirSync } from "node:fs";
const mobile = process.env.BROWSER === "webkit";
const browser = mobile ? await webkit.launch() : await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio"]});
const page = await browser.newPage(mobile ? {isMobile:true, hasTouch:true, viewport:{width:932,height:430}} : {viewport:{width:1152,height:720}});
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", e => errors.push(e.message));
page.on("console", m => {if(m.type()==="error" || /No recording|Recordings unreadable/.test(m.text())) errors.push(m.text().slice(0,200))});
await silence(page);
await page.addInitScript(() => {
  const probe = window.probe = {played:[], live:[], chunks:[],oscillators:0};
  const oscillator = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function() { probe.oscillators++; return oscillator.call(this); };
  const names = new WeakMap(), connect = AudioNode.prototype.connect, decode = BaseAudioContext.prototype.decodeAudioData, start = AudioBufferSourceNode.prototype.start;
  AudioNode.prototype.connect = function(target,...args) {
    if(target===this.context.destination && !probe.ctx) {
      const ctx = probe.ctx = this.context;
      const meter = probe.meter = ctx.createAnalyser();
      meter.fftSize = 8192;
      connect.call(this,meter);
      if(ctx.createScriptProcessor) {
        const recorder = ctx.createScriptProcessor(2048,1,1);
        recorder.onaudioprocess = e => {
          if(probe.chunks.length < 900) probe.chunks.push(e.inputBuffer.getChannelData(0).slice());
        };
        connect.call(this,recorder);
        connect.call(recorder,target);
        probe.recorder = recorder;
      }
    }
    return connect.call(this,target,...args);
  };
  BaseAudioContext.prototype.decodeAudioData = async function(bytes) {
    if(!probe.files) { probe.files=JSON.parse(document.getElementById("recordings").textContent); probe.voices=JSON.parse(document.getElementById("voices").textContent); }
    const raw = new Uint8Array(bytes);
    const prefix = btoa(String.fromCharCode(...raw.subarray(0,1536))).replace(/=+$/,"");
    const key = Object.keys(probe.files).find(k=>probe.files[k].startsWith(prefix));
    const voice = key ? null : Object.keys(probe.voices).find(k=>probe.voices[k].startsWith(prefix));
    const buffer = await decode.call(this,bytes);
    names.set(buffer,key ?? "voice:"+voice);
    return buffer;
  };
  AudioBufferSourceNode.prototype.start = function(...args) {
    const name = names.get(this.buffer);
    probe.played.push(name);
    probe.live.push({src:this,name});
    this.addEventListener("ended",()=>{probe.live=probe.live.filter(v=>v.src!==this)});
    return start.apply(this,args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function() {
    probe.radio = this;
    return play.call(this);
  };
  probe.level = () => {
    const a = new Float32Array(probe.meter.fftSize);
    probe.meter.getFloatTimeDomainData(a);
    return Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length);
  };
});
const js = s => page.evaluate(s);
const TRACKS = ["menu","race","ride","cabin","results","night","creek","timber","sand","park","final"];
/** What this build was packed with. The score and the radio are each optional. */
let score = [], songs = 0;
const wait = ms => page.waitForTimeout(ms);
const click = async sel => mobile ? page.locator(sel).tap() : page.locator(sel).click();
/** `muted`: false must be heard, true must be silent, null may be either. */
const check = async (label, expected=[], muted=false) => {
  if (!score.length) expected = expected.filter(name => !TRACKS.includes(name));
  await wait(1050);
  if (muted === false) await page.waitForFunction("probe.ctx?.state==='running' && probe.level()>.0001",null,{timeout:10000});
  const state = await js('({state:probe.ctx?.state,rms:probe.level(),live:probe.live.map(x=>x.name),played:probe.played.splice(0)})');
  console.log(label, JSON.stringify(state));
  assert.equal(state.state,"running");
  if (muted !== null) assert(muted ? state.rms<.0001 : state.rms>.0001,label);
  for(const name of expected) assert([...state.live,...state.played].includes(name),label+" missing "+name);
};
const home = () => js('cabinRacer.set.riders.forEach(r=>r.built=true);cabinRacer.set.met=true;cabinRacer.home()');
const pause = async () => {
  await page.keyboard.press("Escape");
  await page.waitForSelector("#resume");
  await quiet();
};
/** In a pause only music sounds; out of sight nothing does. */
const quiet = async () => {
  await page.waitForFunction(music=>probe.live.length && probe.live.every(x=>music.includes(x.name)),[...TRACKS,"lake","forest","ridge","creekBed","nightBed","room","flakes","fire","blizzard","groomer"]);
  assert.equal(await js('probe.ctx.state'),"running");
};
const seen = on => js(`Object.defineProperty(document,"hidden",{value:${!on},configurable:true});document.dispatchEvent(new Event("visibilitychange"))`);
/** The radio replaces the score, plays on in a pause, and stops out of sight. */
const radio = async () => {
  await click("#station-next");
  await page.waitForFunction('probe.radio && probe.radio.currentTime>.6');
  await page.waitForFunction('!probe.live.some(x=>x.name==="menu")'); // the score is let go once it has faded
  if(url.startsWith("http")) assert(await js('probe.level()')>.0001,"radio unheard");
  else assert(await js('probe.radio.volume')>.02,"radio unheard");
  const song = await js('probe.radio.src'); await click("#song-next");
  await page.waitForFunction(s=>probe.radio.src!==s && probe.radio.currentTime>.3,song);
  await seen(false);
  await page.waitForFunction('probe.ctx.state==="suspended" && probe.radio.paused');
  await seen(true);
  await page.waitForFunction('probe.ctx.state==="running" && !probe.radio.paused');
  await click("#station-back"); await page.waitForFunction('probe.radio.paused');
  console.log("radio", song.split("/").pop());
};
/** The same race on sleds and on horses, both on autopilot: hooves for motors, and about as loud. Runs alone with PART=horses. */
const horses = async () => {
  const loud = {}, ran = {};
  await js('cabinRacer.set.music=0');
  for(const on of [false,true]) {
    await js(`cabinRacer.set.horses=${on};cabinRacer.start("race")`);
    await check(on?"horse":"sled",[on?"neigh":"start"]);
    await js('cabinRacer.sim.count=.05;(()=>{const s=cabinRacer.sim,o=s.constructor.prototype.step.bind(s);s.step=()=>o(s.sleds.filter(q=>q.human>=0).map(q=>s.autopilot(q)))})()');
    await wait(3000); ran[on]=new Set(); let sum=0; for(let i=0;i<30;i++) { await wait(120); sum+=await js('probe.level()')/30; for(const n of await js('probe.live.map(x=>x.name)')) ran[on].add(n); } loud[on]=sum;
    await js('(()=>{const g=cabinRacer,s=g.sim,p=g.players[0].sled,step=s.step;s.step=()=>{step();p.mode=1};s.events.push({name:"boost",sled:p,x:0,y:0,z:0,power:1})})()');
    await check(on?"horse boost":"sled boost",on?["burst"]:[]);
    if (!on) assert(await js("probe.oscillators>=2"),"missing synthesized sled boost");
  }
  const motor = n => /^(motor|rival)/.test(n), hoof = n => /^(gallop|shimmer)$/.test(n);
  assert([...ran.false].some(motor) && ![...ran.false].some(hoof),"sled sounds"); assert(ran.true.has("gallop") && ran.true.has("shimmer") && ![...ran.true].some(motor),"horse sounds");
  console.log("loudness at speed",loud); assert(loud.true>loud.false*.5 && loud.true<loud.false*1.6,"horse too loud or too soft");
};
const url = process.env.URL || new URL("../Cabin Racer.html",import.meta.url).href;
try {
  const game = new URL(url); game.searchParams.set("scene","1"); game.hash=process.env.LEVEL||"quay"; await page.goto(game.href,{timeout:90000});
  await page.waitForFunction('window.cabinRacer && !document.getElementById("load")',null,{timeout:90000});
  assert(await js('!probe.ctx'));
  const packed = await page.evaluate(() => { const read = id => JSON.parse(document.getElementById(id).textContent); return { names:Object.keys(read("recordings")), songs:read("radio").length, sources:new Set(Object.values(read("recording-credits")).map(c=>c.source)).size }; });
  score = TRACKS.filter(id => packed.names.includes(id)); songs = packed.songs;
  assert(!score.length || score.length===TRACKS.length,"part of the score is missing");
  console.log("score",score.length,"songs",songs);
  await home();
  await click("#lobby-settings");
  await click("#audio-options > summary");
  await page.waitForFunction('probe.ctx?.state==="running"');
  if (mobile) assert(await js("probe.ctx.destination instanceof MediaStreamAudioDestinationNode"), "WebKit test audio escaped the silent stream");
  if(process.env.PART==="horses") { await horses(); assert.deepEqual(errors,[]); await browser.close(); process.exit(0); }
  await click("#how > summary");
  await check("menu",["menu","flakes"]);
  if(songs) { await radio(); await check("menu again",["menu"]); }
  else assert.equal(await page.locator("#station-next").count(),0,"dead radio controls");
  await click("#how + details > summary");
  await page.waitForFunction(n=>document.querySelectorAll("#how + details a").length===n,2*packed.sources+songs); // each source has a link and a license
  if(!score.length && !songs) assert(!/Music by|Music and|Epidemic|On the radio/i.test(await page.locator("#how + details").innerText()),"credits for music that is not here");
  await click("#lobby-play"); await click("#go-ride");
  await check("ride",["ride","motorIdle"]);
  if(mobile) {
    await click("#t-pause");
    await quiet();
    await click("#resume");
    await check("touch resume",["resume"]);
  } else {
    await page.keyboard.down("w"); await wait(1100);
    await page.keyboard.down("f"); await wait(215); await page.keyboard.up("f");
    await check("gas and snowball",["motorCruise","toss"]);
    await page.keyboard.up("w");
    await pause();
    const adjust = (i,n) => page.locator(".sheet input[type=range]").nth(i).evaluate((s,x)=>{s.value=x;s.dispatchEvent(new Event("input"))},n);
    await adjust(1,0); await click("#resume"); await check("effects alone");
    await pause(); await adjust(0,0); await click("#resume"); await check("master muted",[],true);
    await pause(); await adjust(0,.8); await adjust(1,.6); await click("#resume"); await check("restored");
  }
  await home(); await click("#more-modes"); await click("#go-cabin"); await check("cabin",["cabin","room"]);
  await click('button:text-is("Front door")'); await click('button:text-is("Lights")');
  if(!await js("cabinRacer.cabin.stove")) await click('button:text-is("Stove")');
  await check("interactions",["fire","lights","door"]);
  await click('button:text-is("Walk inside")'); await wait(320);
  await js('cabinRacer.players[0].walker.put(1,1,0,cabinRacer.cabin.y+5.12)');
  await check("indoors",["room","fire"]);
  await home(); await click("#go-race"); await page.waitForFunction('probe.played.includes("count")'); await check("race",[process.env.LEVEL && process.env.LEVEL!=="quay"?process.env.LEVEL:"race","count"]);
  await page.waitForFunction('probe.played.includes("go")');
  await js('cabinRacer.players[0].sled.laps=cabinRacer.sim.laps-1');
  await check("last lap",["go","final"]);
  await page.evaluate(() => {
    const { sim, players, world } = cabinRacer, s = players[0].sled, t = world.track;
    sim.place(s, t.n - 4, 0);
    if (t.open) s.passed = t.gates.length - 1;
  });
  await page.keyboard.down("w");
  await page.waitForFunction("cabinRacer.players[0].sled.done > 0");
  await page.keyboard.up("w");
  await page.waitForSelector("#again");
  await check("results",["finish","results"],score.length ? false : null); // without a score only the finish and a spoken line sound here
  if(!mobile) {
    await js('cabinRacer.set.players=2;cabinRacer.set.night=true;cabinRacer.start("ride")');
    await check("split screen",["night","nightBed"]);
    assert.equal(await js('probe.live.filter(x=>x.name==="motorIdle").length'),2);
    await js('cabinRacer.set.players=1;cabinRacer.start("ride")'); await wait(450);
    await page.keyboard.down("e"); await wait(200); await page.keyboard.up("e"); await page.keyboard.down("w");
    await check("on foot",["stop","walk.snow"]); await page.keyboard.up("w");
    assert(!await js('probe.live.some(x=>x.name.startsWith("motor"))'));
  }
  if(process.env.CAPTURE) {
    mkdirSync("shots",{recursive:true});
    const pcm = await page.evaluate(()=>{
      let out="";
      for(const a of probe.chunks) {
        const frames=Int16Array.from(a,x=>Math.round(x*32767));
        out+=String.fromCharCode(...new Uint8Array(frames.buffer));
      }
      return {data:btoa(out),rate:probe.ctx.sampleRate};
    });
    writeFileSync("shots/mix-"+pcm.rate+".pcm",Buffer.from(pcm.data,"base64"));
  }
  const count = await page.evaluate(async()=>{
    for(const [name,data] of [...Object.entries(probe.files),...Object.entries(probe.voices)]){
      const bytes = Uint8Array.from(atob(data),c=>c.charCodeAt(0));
      const buf = await probe.ctx.decodeAudioData(bytes.buffer);
      if(!buf.getChannelData(0).some(x=>Math.abs(x)>.005)) throw Error("Silent "+name);
    }
    return Object.keys(probe.files).length;
  });
  console.log("Audible files",count);
  assert.equal(count,97+score.length);
  assert.deepEqual(errors,[]);
} finally {
  console.log("Errors",errors.slice(0,5));
  await browser.close();
}
