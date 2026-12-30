/** Public startup, with no preloaded scene. Each run gets a clean browser profile. */
import { chromium, webkit } from "playwright-core";
import { silence } from "./silence.ts";
import assert from "node:assert/strict";
const safari = process.env.BROWSER==="webkit", phone=!!process.env.PHONE;
const browser=safari?await webkit.launch():await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio",...(process.env.UNLOCK ? ["--disable-frame-rate-limit","--disable-gpu-vsync"] : [])]});
try {
  const errors=[], label="lobby"+(phone?"-phone":"")+(safari?"-webkit":"");
  const p=await browser.newPage({viewport:phone?{width:932,height:430}:{width:1440,height:900},hasTouch:phone,isMobile:phone});
  p.on("pageerror",e=>{console.error(e.stack?.slice(0,500));errors.push(e.message)});
  p.on("console",msg=>{if(msg.type()==="error"||/throttl/i.test(msg.text())) console.log(msg.text().slice(0,130))});
  p.setDefaultTimeout(20000);
  const shot=async n=>p.screenshot({path:"shots/"+label+"-"+n+".jpg",type:"jpeg",quality:91});
  await silence(p);
  await p.addInitScript(()=>{
    window.proof = {gl:0,decodes:0};
    const context=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args) {
      if(type.startsWith("webgl"))proof.gl++;
      return context.call(this,type,...args);
    };
    const base=window.DecompressionStream;
    window.DecompressionStream=class extends base {constructor(format){super(format);proof.decodes++}};
  });
  await p.goto(process.env.URL||new URL("../Cabin Racer.html#valley",import.meta.url).href,{timeout:90000});
  await p.waitForSelector(".postcard img");
  await p.waitForFunction("document.querySelector('.postcard img').naturalWidth>0");
  await shot("home");
  await p.click("#choose-course");
  const initialPage=await p.evaluateHandle(()=>document);
  const sample=await p.evaluate(async ()=>{
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const tracks=Array.from(document.querySelectorAll("input[name=track]"), t=>t.value);
    if(tracks.length<6)throw Error("track count "+tracks.length);
    for(let i=0;i<8;i++)await frame();
    const times=[],cost=[],seen=new Set();
    for(let i=0;i<150;i++){
      const t=await frame(), id=tracks[i%tracks.length], begin=performance.now();
      document.getElementById("track-"+id).click();
      cost.push(performance.now()-begin);
      const card=document.querySelector(".postcard");
      if(card.dataset.track!==id||!document.getElementById("track-"+id).checked||!document.querySelector(".thumbnail img"))throw Error("Wrong preview "+id);
      if(card.firstElementChild.naturalWidth>0)seen.add(id);
      times.push(t);
    }
    const dist=a=>{a.sort((x,y)=>x-y);return [a[Math.floor(a.length*.5)],a[Math.floor(a.length*.95)],a[a.length-1]].map(v=>+v.toFixed(2))};
    return {seen:[...seen],count:tracks.length,frames:times.length,frame_ms:dist(times.slice(1).map((t,i)=>t-times[i])),swap_ms:dist(cost),
      terrain:!!window.cabinRacer,...proof};
  });
  console.log(label,sample);
  assert.equal(sample.seen.length,sample.count);
  assert.equal(sample.terrain,false); assert.equal(sample.decodes,0); assert.equal(sample.gl,0);
  await p.click("#lobby-back");
  const track=async id=>{
    await p.click("#choose-course");
    await p.locator("#track-"+id).click();
    await p.click("#lobby-back");
  };
  await track("quay"); await shot("quay");
  await p.keyboard.press("m"); await p.waitForSelector("#map-screen img"); await shot("map");
  await p.click("#map-journals");
  for (let i=0;i<4;i++) {
    await p.click("#map-book-"+i); await p.waitForSelector(".logbook"); await shot("book"+i);
    await p.click(".logbook .back");
  }
  await p.keyboard.press("m"); await p.waitForSelector("#map-screen",{state:"detached"});
  assert(await p.evaluate(original=>document===original&&!window.cabinRacer&&proof.decodes===0,initialPage));
  if(phone){
    await p.setViewportSize({width:390,height:844}); await shot("portrait");
    await track("real");
    await p.keyboard.press("m");
    const paper = p.locator("#map-screen .map-paper");
    const offset = () => paper.evaluate(e => [e.scrollLeft, e.scrollTop]);
    for (const [stop, width, height] of [["slo",932,430],["sand",390,844]]) {
      const pin = p.locator("#map-" + stop);
      const before = await offset();
      await pin.tap();
      await p.waitForFunction(([x,y]) => {
        const chart = document.querySelector("#map-screen .map-paper");
        return chart.scrollLeft !== x || chart.scrollTop !== y;
      }, before);
      await p.setViewportSize({width,height});
      await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      await shot("rotated-" + stop);
      const turned = await offset();
      await pin.click();
      const centered = await offset();
      assert(turned.every((v,i) => Math.abs(v - centered[i]) < 2), stop + " moved after rotation");
    }
    await p.click("#close-map");
    await shot("real-portrait");
    const start = await p.locator("#go-ride").boundingBox();
    assert(start && start.y >= 0 && start.y + start.height <= 844, "Free ride below the fold");
    await track("quay");
    await p.setViewportSize({width:932,height:430});
  }
  if(process.env.MENU_ONLY)process.exitCode=0;
  else if (process.env.SKI) {
    await p.click("#more-modes");
    await p.click("#go-ski");
    await p.waitForSelector("#name",{timeout:120000});
    await p.waitForSelector("#load",{state:"detached"});
    await p.press("#name","Enter"); await p.getByText("I know how to ride",{exact:true}).click();
    await p.waitForFunction(()=>window.cabinRacer?.players[0]?.walker.skis);
    assert(await p.evaluate(()=>cabinRacer.level.id==="real" && cabinRacer.lifts && cabinRacer.players[0].descent!==undefined));
    await shot("ski");
    console.log("Ski park from Quay opens on skis at Hahns Peak");
  } else {
    await p.click("#go-race");
    await p.waitForSelector("#name",{timeout:120000});
    await p.waitForSelector("#load",{state:"detached"});
    await p.press("#name","Enter"); await p.getByText("I know how to ride",{exact:true}).click();
    await p.waitForSelector("#map-button");
    assert(await p.evaluate(original=>document===original&&cabinRacer.level.id==="quay"&&cabinRacer.sim.phase==="grid"&&proof.decodes>0,initialPage));
    await p.click("#map-button");await p.waitForSelector("#map-screen canvas");await shot("race-map");await p.click("#close-map");
    await p.keyboard.press("Escape");
    await p.getByRole("button",{name:"Menu",exact:true}).click();
    const id=process.env.LEVEL||"valley";
    await track(id);
    assert(await p.evaluate(()=>cabinRacer.level.id==="quay"));
    await p.click("#go-race");
    await p.waitForFunction(id=>window.cabinRacer?.level.id===id&&cabinRacer.players.length===1,id,{timeout:120000});
    assert(await p.evaluate(()=>!cabinRacer.sim.course&&["grid","run"].includes(cabinRacer.sim.phase)));
    await p.waitForTimeout(850); await shot("race");
    console.log("Started",await p.evaluate(()=>[cabinRacer.level.id,cabinRacer.sim.phase,proof]));
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
