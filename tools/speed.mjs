/** Median and tail intervals delivered by the browser while a pack accelerates through a race. */
import { chromium, webkit } from "playwright-core";
import { silence } from "./silence.ts";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const files=process.argv.slice(2);
if (!files.length) files.push("Cabin Racer.html");
const runs = Number(process.env.RUNS ?? 3), frames = Number(process.env.FRAMES ?? 180);
const scenes = (process.env.SCENES || "race,rainbow,split,rainbow2").split(",");
const level = process.env.LEVEL ?? "valley", unlocked = !!process.env.UNLOCK;
const args = ["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--mute-audio","--autoplay-policy=no-user-gesture-required"];
if (unlocked) args.push("--disable-frame-rate-limit","--disable-gpu-vsync");
const browser=process.env.BROWSER==="webkit"?await webkit.launch():await chromium.launch({channel:"chrome",args});
const quantile = (values,q) => +values.slice().sort((a,b)=>a-b)[Math.floor(values.length*q)].toFixed(2);
try {
  for(let run=1;run<=runs;run++) for (const file of (run%2?files:files.slice().reverse())) {
    const page=await browser.newPage({viewport:{width:1440,height:810},deviceScaleFactor:2});
    const errors=[];
    page.on("pageerror",e=>{ if (!errors.length) console.error(e.message); errors.push(e.message); });
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,300))});
    await silence(page);
    await page.addInitScript(()=>{
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame = f=>raf(t=>{
        const now=performance.now();
        f(t);
        const m=window.timing;
        if(!m?.rendered)return;
        m.rendered=false;
        if (m.last!=null) m.cadence.push(t-m.last);
        m.last=t;
        m.cpu.push(performance.now()-now);
      });
    });
    try {
      await page.goto(pathToFileURL(resolve(file)).href + "?scene=1#"+level,{timeout:90000});
      await page.waitForFunction("window.cabinRacer && !document.getElementById('load')",null,{timeout:90000});
      for (const scene of scenes) {
        if (!process.env.SCALE && scene!==scenes[0]) {
          // Each adaptive run learns the screen independently.
          await page.reload({timeout:90000});
          await page.waitForFunction("window.cabinRacer && !document.getElementById('load')",null,{timeout:90000});
        }
        const sample=await page.evaluate(async ({scene,frames,run,scale,profile})=>{
          const g=cabinRacer, {stage,sim}=g;
          if(scale) for (const key of ["scale","detail"]) {
            Object.defineProperty(stage,key,{configurable:true,get:()=>key==="scale"?scale:1,set(){}});
          }
          Object.assign(g.set,{rivals:6,level:2,players:["split","rainbow2","both"].includes(scene)?2:1,
            horses:scene.startsWith("rainbow"),weather:["blizzard","both"].includes(scene)?"blizzard":"fair",night:scene==="night"});
          g.start(scene==="air"?"rings":scene==="ride"?"ride":scene==="ski"?"ski":"race");
          sim.count=0;
          if(scene!=="air"&&scene!=="ride"&&scene!=="ski") {
            sim.phase="run";
            // Separate fast sections. A bend at 27% of Fantasy stops the pack before the sample begins.
            const sections = g.world.track.open ? [.38,.66,.28] : [.10,.40,.44];
            const at = Math.round(g.world.track.n*sections[(run-1)%sections.length]);
            sim.sleds.forEach((s,i)=>{
              const n = g.world.track.n;
              sim.place(s, (at+(s.human>=0 ? -s.human*6 : 8+i*4)+n)%n,(i%2?1:-1)*1.5);
              s.vx=Math.sin(s.yaw)*55; s.vz=-Math.cos(s.yaw)*55; s.charge=1;
              s.safe=0; s.mode=1; s.passed=g.world.track.gates.filter(k=>k<at).length;
            });
            for(const p of g.players)p.chase.reset();
          }
          g.blow=30;
          const step=sim.step.bind(sim), draw=stage.render.bind(stage);
          sim.step=()=>step(g.players.map(p=>({...sim.autopilot(p.sled),boost:true})));
          const data={cadence:[],cpu:[],speed:[],calls:[],tris:[],scale:[]};
          stage.render=(...args)=>{
            draw(...args);
            if(!window.timing)return;
            const {sled:s,walker:w}=g.players[0];
            data.rendered=true;
            data.speed.push(w.onFoot?w.speed:Math.hypot(s.vx,s.vz));
            data.calls.push(stage.renderer.info.render.calls);
            data.tris.push(stage.renderer.info.render.triangles);
            data.scale.push(stage.renderer.getContext().drawingBufferWidth/innerWidth);
          };
          const frame = () => new Promise(ok=>requestAnimationFrame(ok));
          for(let j=0;j<(scale?55:180);j++) await frame();
          window.timing=data;
          for (let i=0;data.cpu.length<frames;i++) {
            if (i > frames + 240) throw Error("No game frames for "+scene+" in "+g.mode+" with "+g.players.length+" players");
            await frame();
          }
          window.timing=null;
          if (profile) {
            const renderer=stage.renderer, direct=renderer.renderBufferDirect;
            const groups=new Map(), totals={};
            for(const view of stage.views) {
              groups.set(view.land.mesh,"terrain");
              groups.set(view.land.studs,"studs");
              view.sets.forEach((s,i)=>s.group.children.forEach((mesh,j)=>groups.set(mesh,"scenery"+i+"."+j)));
            }
            renderer.renderBufferDirect=function(...args) {
              const [, , ,mat,o]=args;
              const group= (mat.isMeshDepthMaterial ? "shadow/" : "")+(groups.get(o) || "other");
              const before=renderer.info.render.triangles;
              direct.apply(this,args);
              totals[group]=(totals[group]||0)+renderer.info.render.triangles-before;
            };
            await frame();
            renderer.renderBufferDirect=direct;
            data.byGroup=totals;
          }
          data.err=stage.renderer.getContext().getError();
          delete sim.step; delete stage.render;
          return data;
        },{scene,frames,run,scale:Number(process.env.SCALE)||0,profile:!!process.env.PROFILE});
        const q=(name,k=.5)=>quantile(sample[name],k);
        const fps=1000*sample.cadence.length/sample.cadence.reduce((a,b)=>a+b,0);
        console.log(JSON.stringify({run,file,level,scene,unlocked,frames,fps:+fps.toFixed(1),
          frameMs:q("cadence"),p95:q("cadence",.95),cpu:q("cpu"),cpu95:q("cpu",.95),
          speed:q("speed"),maxSpeed:q("speed",.99),scale:q("scale"),minScale:q("scale",0),maxScale:q("scale",.99),calls:q("calls"),triangles:q("tris"),
          byGroup:sample.byGroup,glError:sample.err,errors}));
        if (process.env.SCALE && sample.scale.some(s=>Math.abs(s-Number(process.env.SCALE))>.001)) throw Error("Render size changed");
        if(sample.err||errors.length) throw Error("Invalid frame sample");
        if(process.env.MIN_SPEED && q("speed")<Number(process.env.MIN_SPEED))
          throw Error("Below requested speed in "+scene+" run "+run);
      }
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
