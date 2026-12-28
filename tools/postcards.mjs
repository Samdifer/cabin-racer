/** Capture the packed game's own terrain and chart. Run again when a route or the scenery changes. */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const poses = {
  quay:[[-37,22,30,6,7,1,47],[-29,11,16,-3,7,1,55]],
  creek:[[320,85,326,510,4,580,54],[-224,105,518,74,20,705,49]],
  timber:[[-290,215,430,261,8,-370,53],[450,147,200,550,65,-450,52]],
  sand:[[10,158,493,402,36,-243,60],[-365,83,215,-617,9,-170,64]],
  park:[[285,106,446,-48,0,19,52],[158,89,-163,-208,9,350,64]],
  valley:[[-368,520,840,1470,40,-1640,56],[3080,104,-1767,3510,8,-1913,48]],
  real:[[3506,14,-1832,3466,6,-1892,41],[2010,270,-2015,3360,50,-4150,50]],
};
/** Stills from a real race, `at` metres into the lap. The camera stands ahead, side and up from the sled, and looks at a point `aim` metres ahead of it and above it. */
const rides = {
  lake:{at:935,ahead:11,side:3,up:1,aim:[-5,1],fov:55},
  iceway:{at:3637,ahead:-11,side:-2.65,up:1.6,aim:[7.25,3.05],fov:56},
  canyon:{at:6365,ahead:-12.1,side:-2.5,up:3.15,aim:[6.45,1],fov:54},
};
const folder="src/previews", all=[...Object.keys(poses),...Object.keys(rides)], name=process.argv.slice(2);
const unknown=name.filter(id=>!all.includes(id));
if (unknown.length) throw Error("No such track: "+unknown.join(", ")+". Choose from "+all.join(", "));
process.chdir(import.meta.dir+"/..");
const index = {quay:0, creek:0, timber:0, sand:1, park:1, valley:0, real:0};
const meta = Bun.file(folder + "/bounds.json"), bounds=await meta.exists()?await meta.json():{};
mkdirSync(folder,{recursive:true}); mkdirSync("shots",{recursive:true});
const save=(file,url)=>{
  const [type,data]=url.split(",");
  if(type!=="data:image/webp;base64") throw Error(file+" came back as "+type);
  return Bun.write(folder+"/"+file+".webp",Buffer.from(data,"base64"));
};
/** Runs in the page. Rides the first lap without drawing it, then leaves the race standing still in front of the camera. */
async function ride({at,ahead,side,up,aim,fov}) {
  const g=cabinRacer, frame=requestAnimationFrame;
  // The frame already on its way would ride on past the shot.
  window.requestAnimationFrame=()=>0;
  await new Promise(done=>frame(done));
  Object.assign(g.set,{rivals:3,laps:1,speed:{}});
  g.start("race"); g.sim.count=.01;
  document.getElementById("ui").style.visibility="hidden";
  const {sim}=g, sled=g.players[0].sled, step=sim.step.bind(sim);
  sim.step=()=>step([sim.autopilot(sled)]);
  g.stage.render=()=>{};
  for(let n=0;n<9000 && !sled.done && (sled.laps<0 || sled.along<at);n++) g.advance(sled.laps>=0 && sled.along+30>at ? 1/120 : .055);
  delete g.stage.render;
  if(sled.done || sled.laps!==0 || Math.abs(sled.along-at)>4 || sled.dead>0 || sled.buried || sled.fell>0)
    throw Error("No shot of "+g.level.id+" at "+at+" m: "+JSON.stringify({metres:sled.along,lap:sled.laps,done:sled.done,dead:sled.dead,buried:sled.buried,fell:sled.fell,seconds:sim.time}));
  const x=Math.sin(sled.yaw), z=-Math.cos(sled.yaw), spot=(f,s,h)=>[sled.x+x*f-z*s,sled.y+h,sled.z+z*f+x*s];
  g.pose={from:spot(ahead,side,up),at:spot(aim[0],0,aim[1]),fov};
  g.stage.scale=1;
}
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio","--disable-background-networking"]});
try {
  for(const id of name.length?name:all) {
    const p=await browser.newPage({viewport:{width:1600,height:900}});
    await p.route(/^https?:/, r=>r.abort());
    await p.addInitScript(()=>Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>[]}));
    p.on("pageerror",e=>console.warn(e.stack.slice(0,360)));
    p.on("console",m=>{if (m.type()==="error") console.warn(m.text().slice(0,460))});
    if(rides[id]) await p.addInitScript(()=>{let n=1; Math.random=()=>(n=n*16807%2147483647)/2147483647});
    await p.goto(new URL("../Cabin Racer.html?scene=1#"+id,import.meta.url).href,{timeout:90000});
    await p.waitForFunction("window.cabinRacer && !document.getElementById('load')",null,{timeout:90000});
    const view=await p.evaluate(id=>{
      const g=cabinRacer;
      if(g.level.id!==id) throw Error("Expected "+id+" loaded "+g.level.id);
      g.set.players=1; g.set.night=false; g.set.weather="fair"; g.set.met=true; g.set.horses=false;
      g.home();
      const chart=(route)=>{
      g.map.full([],g.map.whole,route);
      const map=g.map.whole;
      const copy=document.createElement("canvas");
      const s=Math.min(1,1800/Math.max(map.width,map.height)); copy.width=Math.round(map.width*s); copy.height=Math.round(map.height*s);
      const c=copy.getContext("2d");c.imageSmoothingQuality="high";c.drawImage(map,0,0,copy.width,copy.height);
      return copy.toDataURL("image/webp",.92);
      };
      const images={"map":chart()};
      if (id==="real") for(const route of ["road","trail"]) images[route]=chart(route);
      return {images,bounds:g.map.bounds};
    },id);
    for(const [suffix,url] of Object.entries(view.images)) await save(id+"-"+suffix,url);
    bounds[id]=Object.fromEntries(Object.entries(view.bounds).map(([key,value])=>[key,+value.toFixed(3)]));
    await Bun.write(meta,JSON.stringify(bounds,null,2)+"\n");
    let shot="shots/"+id+"-poster"+index[id]+".jpg";
    if(rides[id]) {
      shot="shots/"+id+"-poster.png";
      await p.evaluate(ride,rides[id]);
      for(let i=0;i<2;i++) { await p.evaluate(()=>cabinRacer.advance(0)); await p.waitForTimeout(120); }
      await p.screenshot({path:shot,timeout:30000});
    } else {
      await p.evaluate(()=>{const g=cabinRacer;g.start("ride",g.level.id==="real" ? "slo" : "cabin");document.getElementById("ui").style.visibility="hidden";g.stage.scale=1});
      for(const [i,params] of poses[id].entries()) {
        await p.evaluate(([x,h,z,a,b,c,fov])=>{
          const g=cabinRacer;
          g.pose={from:[x,g.height(x,z)+h,z],at:[a,g.height(a,c)+b,c],fov};
        },params);
        await p.waitForTimeout(650);
        await p.screenshot({path:"shots/"+id+"-poster"+i+".jpg",type:"jpeg",quality:88,timeout:30000});
      }
    }
    const picture=Bun.file(shot);
    const poster=await p.evaluate(async url=>{
      const image=new Image(); image.src=url; await image.decode();
      const c=document.createElement("canvas");c.width=image.naturalWidth;c.height=image.naturalHeight;
      c.getContext("2d").drawImage(image,0,0);
      return c.toDataURL("image/webp",.84);
    },"data:"+picture.type+";base64,"+Buffer.from(await picture.arrayBuffer()).toString("base64"));
    await save(id,poster);
    console.log(id,bounds[id]);await p.close();
  }
} finally {await browser.close()}
