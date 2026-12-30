/** Exercise the packed valley at normal browser cadence. Pass a second HTML file to alternate builds. */
import { chromium, webkit } from "playwright-core";
import { silence } from "./silence.ts";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const builds = process.argv.slice(2);
if (!builds.length) builds.push("Cabin Racer.html");
const scale = Number(process.env.SCALE ?? 1.5);
const runs = Number(process.env.RUNS ?? 5), shots = Number(process.env.SHOTS ?? 16);
const browser = process.env.BROWSER === "webkit" ? await webkit.launch() : await chromium.launch({
  channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio",
    ...(process.env.UNLOCK ? ["--disable-frame-rate-limit","--disable-gpu-vsync"] : [])]
});
const pct = (a, k) => +a.slice().sort((a,b) => a-b)[Math.floor(a.length*k)].toFixed(2);
try {
  for (let run = 1; run <= runs; run++) for (const file of run%2 ? builds : builds.slice().reverse()) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", e => { if (e.type() === "error") errors.push(e.text().slice(0, 300)); });
    await silence(page);
    await page.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = fn => next(t => {
        const start = performance.now();
        fn(t);
        if (window.sample?.rendered) {
          const s = window.sample;
          s.rendered = false;
          if (s.previous) s.intervals.push(t - s.previous);
          s.previous = t;
          const cpu=performance.now()-start;
          s.cpu.push(cpu);
          if(s.impact) { s.hitCpu.push(cpu); s.impact=false; }
        }
      });
    });
    try {
      await page.goto(pathToFileURL(resolve(file)).href + "?scene=1#valley");
      await page.waitForFunction("window.cabinRacer && !document.getElementById('load')", null, {timeout: 90000});
      const result = await page.evaluate(async ({shots,scale,verifyReset}) => {
        const game = window.cabinRacer, { sim, stage } = game;
        Object.defineProperties(stage, {
          scale:{get:()=>scale,set(){}}, detail:{get:()=>1,set(){}}
        });
        game.set.players = 1;
        game.set.boom = ["valley"];
        game.start("ride");
        const by = game.players[0].sled;
        sim.put(by, 1080, -1080, 0);
        const gl = stage.renderer.getContext(), render = stage.render.bind(stage);
        const upload = gl.texSubImage2D.bind(gl), dig = sim.crater;
        let impacts = 0, uploads = 0, cells = 0;
        const crater = [], changes = [], writeMs=[],copyMs=[],drawMs=[],otherMs=[];
        let impactTime=0, writeTime=0, copyTime=0;
        const copy=stage.renderer.copyTextureToTexture.bind(stage.renderer);
        stage.renderer.copyTextureToTexture=(...args)=>{
          const start=performance.now();
          copy(...args);
          copyTime+=performance.now()-start;
        };
        sim.crater = (x,z,r) => {
          const t = performance.now(), y = game.height(x,z);
          dig(x,z,r);
          crater.push(performance.now() - t);
          changes.push(y-game.height(x,z));
          impacts++;
          if(window.sample) { window.sample.impact=true; impactTime=t; }
        };
        gl.texSubImage2D = (...args) => {
          if (args.length >= 9 && args[4] > 0) { uploads++; cells += args[4]*args[5]; }
          const start=performance.now();
          upload(...args);
          writeTime+=performance.now()-start;
        };
        stage.render = (...args) => {
          const start=performance.now();
          writeTime=copyTime=0;
          render(...args);
          if(window.sample?.impact) {
            writeMs.push(writeTime);
            copyMs.push(copyTime);
            drawMs.push(performance.now()-start);
            otherMs.push(start-impactTime);
          }
          if (window.sample) {
            window.sample.rendered = true;
            window.sample.calls.push(stage.renderer.info.render.calls);
            window.sample.tris.push(stage.renderer.info.render.triangles);
          }
        };
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        const shoot = i => {
          const x = by.x - 14 + (i % 4)*9, z = by.z - 31 - (Math.floor(i/4) % 4)*10;
          sim.balls.push({by,x,z,y:game.height(x,z)+.04,vx:0,vy:-24,vz:0,blast:i%2 ? 18 : 6,left:0,aim:null});
        };
        for (let i=0; i<80; i++) { if (i===12) shoot(0); await frame(); }
        async function time(count) {
          const s = window.sample = {cpu:[],intervals:[],calls:[],tris:[],hitCpu:[]};
          const start = sim.time;
          let n = 0;
          while (sim.time-start < (count ? count*.25 : 1)) {
            if (n<count && sim.time-start >= n*.25) shoot(n++);
            await frame();
            if (s.cpu.length>3000) throw Error("Simulation stalled");
          }
          window.sample = null;
          return s;
        }
        const idle = await time(0);
        impacts=uploads=cells=0; crater.length=changes.length=writeMs.length=copyMs.length=drawMs.length=otherMs.length=0;
        const live = await time(shots);
        // Read back the cells under the volley after timing. Both textures must match physics.
        const {world}=game, {renderer,land}=stage, props=renderer.properties;
        const uniforms=props.get(land.material).uniforms, side=64;
        let checked=0;
        function verify(x,z) {
          const col=Math.floor((x-world.x0)/world.cell)-side/2, row=Math.floor((z-world.z0)/world.cell)-side/2;
          const fb=gl.createFramebuffer(), old=gl.getParameter(gl.FRAMEBUFFER_BINDING);
          let holes=0;
          gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
          try {
            for(const [tex,array,type,channel] of [
              [land.height,new Float32Array(side*side*4),gl.FLOAT,world.h],
              [uniforms.tLand.value,new Uint8Array(side*side*4),gl.UNSIGNED_BYTE,world.kind]
            ]) {
              gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,props.get(tex).__webglTexture,0);
              if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error("Unreadable terrain texture");
              gl.readPixels(col,row,side,side,gl.RGBA,type,array);
              for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
                const o=(row+j)*world.cols+col+i;
                if(array[(j*side+i)*4]!==channel[o]) throw Error("CPU/GPU terrain mismatch at "+o);
                if(channel===world.kind && channel[o]===6) holes++;
                checked++;
              }
            }
          } finally {
            gl.bindFramebuffer(gl.FRAMEBUFFER,old);
            gl.deleteFramebuffer(fb);
          }
          return holes;
        }
        const holes=verify(1080,-1126), measured={impacts,uploads,cells};
        if (verifyReset) {
          game.start("ride");
          await frame();
          if (verify(1080,-1126)>0) throw Error("Restart left a crater");
          const {slide}=game, {x,z}=slide.middle;
          const ground=game.height(x,z);
          const rider=game.players[0].sled;
          sim.place(rider,slide.at-240,0);
          rider.vx=Math.sin(rider.yaw)*30;
          rider.vz=-Math.cos(rider.yaw)*30;
          for(let i=0;i<200 && slide.state!=="lying";i++) slide.update(.1,sim,null);
          await frame();
          if(slide.state!=="lying" || game.height(x,z)<=ground) throw Error("No avalanche");
          verify(x,z);
          game.start("ride");
          await frame();
          if(game.height(x,z)!==ground) throw Error("Restart left an avalanche");
          verify(x,z);
        }
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return {idle,live,...measured,holes,checked,crater,copyMs,drawMs,otherMs,writeMs,changed:changes.filter(v=>v>.05).length,glError:gl.getError(),
          renderer:ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown",width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};
      }, {shots,scale,verifyReset:!!process.env.RESET});
      const {idle,live,crater,writeMs,copyMs,drawMs,otherMs,...stats} = result;
      const read = s => ({frames:s.cpu.length,fps:+(s.intervals.length*1000/s.intervals.reduce((a,b)=>a+b,0)).toFixed(1),frameMs:pct(s.intervals,.5),p95Ms:pct(s.intervals,.95),
        cpuMs:pct(s.cpu,.5),cpu95Ms:pct(s.cpu,.95),draws:pct(s.calls,.5),triangles:pct(s.tris,.5)});
      console.log(JSON.stringify({run,file,unlocked:!!process.env.UNLOCK,...stats,idle:read(idle),live:read(live),upload:pct(writeMs,.5),copy:pct(copyMs,.5),render:pct(drawMs,.5),other:pct(otherMs,.5),hitCpuMs:pct(live.hitCpu,.5),hitCpu95Ms:pct(live.hitCpu,.95),digMs:pct(crater,.5),errors}));
      if (stats.width!==Math.round(1440*scale) || stats.impacts !== shots || !stats.holes || !live.hitCpu.length || !stats.changed || !stats.uploads || stats.glError || errors.length) throw Error("Invalid blast run");
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
