/** Isolate the boost bus in the real mixer by leaving out all motor and surface recordings. */
import { strict as assert } from "node:assert";
import { chromium, webkit } from "playwright-core";
const build = await Bun.build({entrypoints:["src/audio.ts"], target:"browser", minify:true});
if (!build.success) throw Error(build.logs.join("\n"));
const code = Buffer.from(await build.outputs[0].arrayBuffer()).toString("base64");
const {audio} = await Bun.file("assets/recordings.json").json();
const browser = process.env.BROWSER === "webkit" ? await webkit.launch() : await chromium.launch({channel:"chrome",args:["--mute-audio"]});
try {
  const page = await browser.newPage();
  const report = await page.evaluate(async ({code,prior}) => {
    const {Audio3} = await import("data:text/javascript;base64,"+code);
    const rate=48000, duration=11.5, ctx=new OfflineAudioContext(2,rate*duration,rate);
    const create=ctx.createOscillator.bind(ctx);
    let started=0, stopped=0;
    ctx.createOscillator=()=>{
      started++;
      const o=create(); o.addEventListener("ended",()=>stopped++); return o;
    };
    const old=await ctx.decodeAudioData(Uint8Array.from(atob(prior),v=>v.charCodeAt(0)).buffer);
    const game=new Audio3(()=>{},ctx);
    game.volume(1,0); game.start();
    let n=0;
    const update=()=>{
      const t=ctx.currentTime;
      const boost=t>=.3&&t<1.5 ? 1 : t>=1.6&&t<5.6&&n%12<6 ? 2 : t>=9.8&&t<10.5 ? 1 : 0;
      game.horses=t<.3;
      game.engines([{alive:true,boost:t<.3?1:boost,speed:.75,throttle:1,heat:0,surface:"track",slip:0,airborne:false},null]);
      game.pause(t>=5.65&&t<6.7);
      n++;
    };
    update();
    for(let i=1;i<duration*60;i++)ctx.suspend(i/60).then(()=>{update();return ctx.resume()});
    const mix=await ctx.startRendering();
    const left=mix.getChannelData(0), right=mix.getChannelData(1);
    const rms=(data,from=0,to=data.length/rate,hp=false)=>{
      let a=0,s=0;
      for(let i=Math.round(from*rate);i<Math.min(data.length,Math.round(to*rate));i++){
        a+=.069*(data[i]-a);s+=(hp?data[i]-a:data[i])**2;
      }
      return Math.sqrt(s/Math.max(1,Math.round((to-from)*rate)));
    };
    const peak=data=>data.reduce((x,v)=>Math.max(x,Math.abs(v)),0);
    const priorL=old.getChannelData(0), gain=.8*.8*1.1*.9;
    return {
      priorPeak:peak(priorL)*gain,priorRms:rms(priorL,0,.45)*gain,
      peak:peak(left), first:rms(left,.32,.77), taps:rms(left,2,5.6),
      hissStart:rms(left,.32,.77,true),hissTap:rms(left,2,5.6,true),hissRest:rms(left,9.82,10.27,true),
      horse:rms(left,0,.29),paused:rms(left,6,6.5),silence:rms(left,9.3,9.7),
      pan:rms(left)/rms(right),started,stopped,
      audio:btoa(Array.from(new Uint8Array(Int16Array.from(left,v=>Math.round(v*32767)).buffer),v=>String.fromCharCode(v)).join(""))
    };
  },{code,prior:audio.boost});
  const {audio:pcm,...stats}=report;
  console.table(stats);
  const data=Buffer.from(pcm,"base64");
  const hdr=Buffer.alloc(44);
  hdr.write("RIFF");hdr.writeUInt32LE(data.length+36,4);hdr.write("WAVEfmt ",8);
  hdr.writeUInt32LE(16,16);hdr.writeUInt16LE(1,20);hdr.writeUInt16LE(1,22);
  hdr.writeUInt32LE(48000,24);hdr.writeUInt32LE(96000,28);hdr.writeUInt16LE(2,32);hdr.writeUInt16LE(16,34);
  hdr.write("data",36);hdr.writeUInt32LE(data.length,40);
  await Bun.write("shots/boost.wav",Buffer.concat([hdr,data]));
  assert(stats.started===4,"repeated taps started more than one set of oscillators per burst");
  assert(stats.hissStart>stats.hissTap*1.6&&stats.hissRest>stats.hissTap*1.6,"excessive repeat whoosh");
  assert(stats.first>0.005&&stats.taps>.003&&stats.first<stats.priorRms*1.16&&stats.taps<stats.first&&stats.peak<stats.priorPeak,"unexpected gain");
  assert(stats.silence<.0001&&stats.horse===0&&stats.paused<.0001&&stats.pan>1.15,"mute, release and pan");
} finally { await browser.close(); }
