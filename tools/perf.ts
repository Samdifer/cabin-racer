/** Measures honest per-frame CPU ms, GPU ms, draw calls and triangles across gameplay scenes.
 * Usage: bun tools/perf.ts [scene ...]
 * Env: LEVEL=quay|creek|timber|sand|park|all  SIZE=1728x1117|1920x1080  RUNS=3  FRAMES=40  GPU_FRAMES=20 */
import { chromium, type Page } from "playwright-core";

interface Sample {
  cpu: number[];
  gpu: number[];
  calls: number[];
  tris: number[];
  scale: number;
  w: number;
  h: number;
}

interface Stats {
  cpuMed: number;
  cpuP90: number;
  gpuMed: number;
  gpuP90: number;
  calls: number;
  ktri: number;
  scale: number;
  w: number;
  h: number;
}

const ALL_SCENES = ["race", "ride", "split", "blizzard", "night", "both", "rainbow", "rainbow2"] as const;
type SceneName = (typeof ALL_SCENES)[number];
const ALL_LEVELS = ["quay", "creek", "timber", "sand", "park"] as const;

const wantArgs = process.argv.slice(2);
const wantScenes = (wantArgs.length ? wantArgs : [...ALL_SCENES]) as SceneName[];
const sizeArg = process.env.SIZE ?? "1728x1117";
const [vw, vh] = sizeArg.split("x").map(Number);
const runs = Number(process.env.RUNS ?? 3);
const cpuFrames = Number(process.env.FRAMES ?? 40);
const gpuFrames = Number(process.env.GPU_FRAMES ?? 18);
const levelEnv = process.env.LEVEL ?? "quay";
const levelsToRun = levelEnv === "all" ? [...ALL_LEVELS] : levelEnv.split(",");
const htmlUrl = process.env.URL ?? "file://" + encodeURI(`${import.meta.dir}/../Cabin Racer.html`);

function pct(sorted: number[], p: number): number {
  if (!sorted.length) return NaN;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

function summarize(samples: Sample[]): Stats {
  const cpu = samples.flatMap(s => s.cpu).sort((a, b) => a - b);
  const gpu = samples.flatMap(s => s.gpu).sort((a, b) => a - b);
  const calls = samples.flatMap(s => s.calls).sort((a, b) => a - b);
  const tris = samples.flatMap(s => s.tris).sort((a, b) => a - b);
  const last = samples[samples.length - 1];
  return {
    cpuMed: pct(cpu, 0.5),
    cpuP90: pct(cpu, 0.9),
    gpuMed: pct(gpu, 0.5),
    gpuP90: pct(gpu, 0.9),
    calls: Math.round(pct(calls, 0.5)),
    ktri: Math.round(pct(tris, 0.5) / 1000),
    scale: last?.scale ?? 0,
    w: last?.w ?? 0,
    h: last?.h ?? 0,
  };
}

async function installHooks(p: Page) {
  await p.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const perf = {
      phase: 0, // 0 = idle, 1 = cpu pass, 2 = gpu sync pass
      cpu: [] as number[],
      gpu: [] as number[],
      calls: [] as number[],
      tris: [] as number[],
      renderedThisTick: false,
    };
    w.__perf = perf;
    const origRAF = window.requestAnimationFrame.bind(window);
    w.__origRAF = origRAF;
    window.requestAnimationFrame = (cb: FrameRequestCallback) =>
      origRAF((ts: number) => {
        if (perf.phase !== 1) return cb(ts);
        perf.renderedThisTick = false;
        const t0 = performance.now();
        cb(ts);
        const dt = performance.now() - t0;
        if (perf.renderedThisTick) perf.cpu.push(dt);
      });
  });
}

async function attachRenderHook(p: Page) {
  await p.evaluate(() => {
    const w = window as unknown as {
      __perf: {
        phase: number;
        cpu: number[];
        gpu: number[];
        calls: number[];
        tris: number[];
        renderedThisTick: boolean;
      };
      cabinRacer: {
        stage: {
          scale: number;
          detail: number;
          renderer: {
            getContext: () => WebGL2RenderingContext;
            setRenderTarget: (t: null) => void;
            info: { render: { calls: number; triangles: number } };
            domElement: HTMLCanvasElement;
          };
          render: (...args: unknown[]) => void;
        };
      };
    };
    const perf = w.__perf;
    const stage = w.cabinRacer.stage;
    const r = stage.renderer;
    const gl = r.getContext();
    const px = new Uint8Array(4);
    const origRender = stage.render.bind(stage);

    stage.render = (...args: unknown[]) => {
      if (perf.phase === 1) {
        perf.renderedThisTick = true;
        origRender(...args);
        perf.calls.push(r.info.render.calls);
        perf.tris.push(r.info.render.triangles);
        return;
      }
      if (perf.phase === 2) {
        r.setRenderTarget(null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const t0 = performance.now();
        origRender(...args);
        r.setRenderTarget(null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        perf.gpu.push(performance.now() - t0);
        return;
      }
      origRender(...args);
    };
  });
}

async function collect(p: Page, nCpu: number, nGpu: number): Promise<Sample> {
  return p.evaluate(({ cFrames, gFrames }: { cFrames: number; gFrames: number }) => {
    return new Promise<Sample>(resolve => {
      const w = window as unknown as {
        __origRAF: typeof window.requestAnimationFrame;
        __perf: {
          phase: number;
          cpu: number[];
          gpu: number[];
          calls: number[];
          tris: number[];
        };
        cabinRacer: {
          stage: {
            scale: number;
            renderer: { domElement: HTMLCanvasElement };
          };
        };
      };
      const perf = w.__perf;
      perf.cpu = [];
      perf.gpu = [];
      perf.calls = [];
      perf.tris = [];
      perf.phase = 1;

      const waitPass = () => {
        if (perf.phase === 1 && perf.cpu.length < cFrames) {
          w.__origRAF(waitPass);
          return;
        }
        if (perf.phase === 1) {
          perf.phase = 2;
          w.__origRAF(waitPass);
          return;
        }
        if (perf.phase === 2 && perf.gpu.length < gFrames) {
          w.__origRAF(waitPass);
          return;
        }
        perf.phase = 0;
        const canvas = w.cabinRacer.stage.renderer.domElement;
        resolve({
          cpu: perf.cpu.slice(),
          gpu: perf.gpu.slice(),
          calls: perf.calls.slice(),
          tris: perf.tris.slice(),
          scale: w.cabinRacer.stage.scale,
          w: canvas.width,
          h: canvas.height,
        });
      };
      w.__origRAF(waitPass);
    });
  }, { cFrames: nCpu, gFrames: nGpu });
}

async function setupScene(p: Page, name: SceneName, runIdx: number) {
  await p.evaluate(({ scene, run }: { scene: SceneName; run: number }) => {
    const win = window as unknown as {
      __origStep?: (a: unknown[]) => void;
      cabinRacer: {
        pose: unknown;
        blow: number;
        STEP: number;
        set: {
          riders: { built: boolean }[];
          met: boolean;
          players: number;
          rivals: number;
          night: boolean;
          weather: string;
          horses: boolean;
          split: string;
        };
        start: (m: string) => void;
        stage: { scale: number; detail: number };
        sim: {
          count: number;
          phase: string;
          sleds: { human: number; vx: number; vz: number; yaw: number; safe: number; charge: number; mode: number }[];
          place: (s: unknown, i: number, side: number) => void;
          step: (a: unknown[]) => void;
          autopilot: (s: unknown) => Record<string, unknown>;
        };
        kitty: { along: number };
        world: { track: { n: number } };
        players: {
          sled: { human: number; vx: number; vz: number; yaw: number; safe: number; charge: number; mode: number };
          chase: { reset: () => void };
          visor: number;
        }[];
      };
    };
    const g = win.cabinRacer;
    if (!win.__origStep) win.__origStep = g.sim.step.bind(g.sim);
    g.sim.step = win.__origStep;

    g.pose = null;
    for (const r of g.set.riders) r.built = true;
    g.set.met = true;
    g.set.rivals = 6;
    g.set.players = scene === "split" || scene === "both" || scene === "rainbow2" ? 2 : 1;
    g.set.night = scene === "night";
    g.set.weather = scene === "blizzard" || scene === "both" ? "blizzard" : "fair";
    g.set.horses = scene === "rainbow" || scene === "rainbow2";
    g.set.split = "rows";

    // Pin target scale (1.5x cap) during measurement so adaptive resolution doesn't mask GPU cost.
    const targetScale = Math.min(devicePixelRatio, 1.5);
    Object.defineProperties(g.stage, {
      scale:{configurable:true,get:()=>targetScale,set(){}},
      detail:{configurable:true,get:()=>1,set(){}},
    });

    g.start(scene === "ride" ? "ride" : "race");
    if (scene !== "ride") {
      g.sim.count = 0;
      g.sim.phase = "run";
    }

    const n = g.world.track.n;
    const spots = [Math.round(n * 0.12), Math.round(n * 0.42), Math.round(n * 0.72)];
    const spot = spots[run % spots.length];

    if (scene === "ride") {
      const rideSpots = [
        [20, -2, 20],
        [Math.round(n * 0.08), 0, 35],
        [Math.round(n * 0.25), 0, 40],
      ] as const;
      const [ri, rs, rv] = rideSpots[run % rideSpots.length];
      const s = g.players[0].sled;
      g.sim.place(s, ri, rs);
      s.vx = Math.sin(s.yaw) * rv;
      s.vz = -Math.cos(s.yaw) * rv;
      g.players[0].chase.reset();
    } else {
      const rivals = g.sim.sleds.filter(s => s.human < 0);
      rivals.forEach((r, idx) => {
        g.sim.place(r, (spot + 8 + idx * 4) % n, ((idx % 3) - 1) * 3);
        r.vx = Math.sin(r.yaw) * 44;
        r.vz = -Math.cos(r.yaw) * 44;
        r.safe = 0;
      });
      g.players.forEach((p, idx) => {
        const s = p.sled;
        g.sim.place(s, (spot - idx * 8 + n) % n, idx ? 2.5 : -2.5);
        s.vx = Math.sin(s.yaw) * 48;
        s.vz = -Math.cos(s.yaw) * 48;
        s.safe = 0;
        s.charge = 1;
        s.mode = 1;
        p.chase.reset();
      });
      if (scene === "both") {
        g.kitty.along = ((spot + 14) % n) * g.STEP;
      }
    }

    if (scene === "blizzard" || scene === "both") {
      g.blow = 30;
      if (g.players[0]) g.players[0].visor = 0.55;
    }

    const orig = win.__origStep!;
    g.sim.step = () => {
      const inputs = g.players.map(p => ({ ...g.sim.autopilot(p.sled), boost: true }));
      orig(inputs);
    };
  }, { scene: name, run: runIdx });

  await p.waitForTimeout(350);
}

const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--use-angle=metal",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--autoplay-policy=no-user-gesture-required",
  ],
});

const bad: string[] = [];
const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await installHooks(p);
p.on("pageerror", e => bad.push(`PAGE ${e.message}`));
p.on("console", m => {
  if (m.type() === "error") bad.push(`CONSOLE ${m.text()}`);
});

const results: { label: string; stats: Stats }[] = [];

for (const level of levelsToRun) {
  await p.goto(`${htmlUrl}?scene=1#${level}`);
  await p.waitForFunction("window.cabinRacer && !document.getElementById('load')", null, { timeout: 90000 });
  if (level === levelsToRun[0]) {
    const gpuName = await p.evaluate(() => {
      const g = document.createElement("canvas").getContext("webgl2");
      const e = g?.getExtension("WEBGL_debug_renderer_info");
      return e && g ? (g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string) : "unknown";
    });
    console.log(`GPU: ${gpuName} | viewport ${vw}x${vh} @2x | runs=${runs} cpuFrames=${cpuFrames} gpuFrames=${gpuFrames}`);
  }
  await attachRenderHook(p);

  const scenesForLevel: SceneName[] =
    levelEnv === "all" && level !== "quay" && wantArgs.length === 0
      ? ["race", "split", "blizzard"]
      : wantScenes;

  for (const sc of scenesForLevel) {
    const runSamples: Sample[] = [];
    for (let r = 0; r < runs; r++) {
      await setupScene(p, sc, r);
      const s = await collect(p, cpuFrames, gpuFrames);
      runSamples.push(s);
    }
    const st = summarize(runSamples);
    const label = level === "quay" && levelsToRun.length === 1 ? sc : `${level}/${sc}`;
    results.push({ label, stats: st });
    console.log(
      `${label.padEnd(16)} CPU ${st.cpuMed.toFixed(2)}ms (p90 ${st.cpuP90.toFixed(2)}) | GPU ${st.gpuMed.toFixed(2)}ms (p90 ${st.gpuP90.toFixed(2)}) | ${String(st.calls).padStart(3)} calls | ${String(st.ktri).padStart(4)}k tris | ${st.w}x${st.h} (scale ${st.scale.toFixed(2)})`
    );
  }
}

console.log("\n| Scene | CPU med (p90) ms | GPU med (p90) ms | Calls | kTris | Size |");
console.log("|---|---:|---:|---:|---:|---|");
for (const { label, stats: s } of results) {
  console.log(
    `| ${label} | ${s.cpuMed.toFixed(2)} (${s.cpuP90.toFixed(2)}) | ${s.gpuMed.toFixed(2)} (${s.gpuP90.toFixed(2)}) | ${s.calls} | ${s.ktri} | ${s.w}x${s.h} |`
  );
}

await b.close();
if (bad.length) {
  console.error("ERRORS:", bad.join("\n"));
  process.exit(1);
}
