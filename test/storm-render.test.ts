import { expect, test } from "bun:test";
import * as THREE from "three";
import { panes, type Pane } from "../src/split";
import { Stage } from "../src/stage";
import { levelOf } from "../src/valley";
import type { World } from "../src/world";

const SOLO = panes(1, "columns", false), SPLIT = panes(2, "columns", false);

function makeWorld(): World {
  const cols = 32, rows = 32, cell = 1.6, size = cols * rows;
  const empty = new Float32Array(0);
  return {
    cell, cols, rows, x0: -cols * cell * 0.5, z0: -rows * cell * 0.5, cx: 0, cz: 0,
    level: levelOf("lake"),
    top: 100, iceY: 0,
    beds: [],
    nearbyHouses: () => [],
    h: new Float32Array(size),
    kind: new Uint8Array(size),
    far: new Float32Array(512 * 512),
    track: {
      open: true, n: 1, x: new Float32Array(1), y: new Float32Array(1), z: new Float32Array(1),
      tx: new Float32Array([0]), tz: new Float32Array([-1]), half: new Float32Array([8]),
      curve: new Float32Array(1), line: new Float32Array(1), jumps: [], pads: [], gates: [0], wide: 1, length: 10,
    },
    trees: { n: 0, x: empty, z: empty, y: empty, size: empty, kind: new Uint8Array(0), gone: empty, now: 0 },
    houses: [], cabinY: 0, roads: [], creek: [],
    grid: new Map(), cut: new Float32Array(1), wet: [false],
    bank: new Float32Array(1), near: new Float32Array([100]), twin: new Int32Array([-1]),
  };
}

interface Draw {
  castShadow: boolean;
  shadowIntensity: number;
  shadowPass: boolean;
  mapSize: [number, number] | null;
  target: THREE.Vector3;
  sunIntensity: number;
  hemiIntensity: number;
  envIntensity: number;
}

const world = makeWorld();

function makeStage() {
  let target: THREE.WebGLRenderTarget | null = null;
  const clearColor = new THREE.Color();
  const draws: Draw[] = [], scenes: THREE.Scene[] = [];
  let stage!: Stage;

  const renderer = {
    toneMapping: THREE.NoToneMapping,
    autoClear: true,
    shadowMap: { enabled: false, autoUpdate: true, needsUpdate: false, type: THREE.PCFShadowMap },
    info: { autoReset: true, reset() {} },
    extensions: { has: () => true },
    xr: { enabled: false },
    state: { buffers: { depth: { getReversed: () => false } } },
    getRenderTarget: () => target,
    setRenderTarget: (t: THREE.WebGLRenderTarget | null) => { target = t; },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor: (out: THREE.Color) => out.copy(clearColor),
    setClearColor: (c: THREE.ColorRepresentation) => { clearColor.set(c); },
    clear() {},
    clearDepth() {},
    setSize() {},
    setPixelRatio() {},
    getPixelRatio: () => 1,
    setScissorTest() {},
    setScissor() {},
    compile() {},
    render(scene: THREE.Scene) {
      scenes.push(scene);
      if (!stage || scene !== stage.scene) return;
      const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!;
      const hemi = scene.children.find((o): o is THREE.HemisphereLight => o instanceof THREE.HemisphereLight)!;
      const shadowPass =
        renderer.shadowMap.enabled &&
        (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate) &&
        sun.castShadow &&
        (sun.shadow.autoUpdate || sun.shadow.needsUpdate);
      if (shadowPass) {
        sun.shadow.map ??= new THREE.WebGLRenderTarget(sun.shadow.mapSize.x, sun.shadow.mapSize.y);
        sun.shadow.needsUpdate = false;
        renderer.shadowMap.needsUpdate = false;
      }
      draws.push({
        castShadow: sun.castShadow,
        shadowIntensity: sun.shadow.intensity,
        shadowPass,
        mapSize: sun.shadow.map ? [sun.shadow.map.width, sun.shadow.map.height] : null,
        target: sun.target.position.clone(),
        sunIntensity: sun.intensity,
        hemiIntensity: hemi.intensity,
        envIntensity: scene.environmentIntensity,
      });
    },
  };

  stage = new Stage(renderer as unknown as THREE.WebGLRenderer, world);
  stage.resize(640, 360);
  const place = (i: number, x: number, z = 0) => {
    const v = stage.views[i];
    v.focus.set(x, 0, z);
    v.cam.position.set(x, 6, z + 14);
    v.cam.lookAt(x, 0, z);
  };
  const frame = (rects: Pane[], storm: number, apart = false) => {
    stage.weather(storm);
    draws.length = 0;
    stage.render(rects, 0, 1, () => {}, apart);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    expect(draws).toHaveLength(rects.length);
    for (const d of draws) {
      expect(d.castShadow).toBe(true);
      expect(d.mapSize).toEqual(rects.length === 1 ? [1536, 1536] : [1024, 1024]);
    }
    return draws.slice();
  };
  place(0, 0);
  place(1, 100);
  return { stage, place, frame, draws, scenes };
}

const passes = (draws: Draw[]) => draws.map(d => d.shadowPass);

test("a room replaces only its rider’s outdoor view, air and shadow pass", () => {
  const { stage, place, frame, draws, scenes } = makeStage(), room = new THREE.Scene();
  place(1, 10);
  frame(SPLIT, 0);
  for (const inside of [[0], [1], [0, 1]]) {
    draws.length = scenes.length = 0;
    stage.render(SPLIT, 0, 1, i => inside.includes(i) ? room : undefined);
    expect(scenes.filter(s => s === room)).toHaveLength(inside.length);
    expect(passes(draws)).toEqual(inside.length === 1 ? [true] : []);
    stage.views.forEach((v, i) => expect(scenes.includes(v.air)).toBe(!inside.includes(i)));
  }
  scenes.length = 0;
  expect(passes(frame(SPLIT, 0))).toEqual([true, false]);
  expect(scenes).not.toContain(room);
  expect(scenes).toContain(stage.views[0].air);
});

test("a blizzard hides shadows without changing the light, then restores them by day or night", () => {
  const { stage, frame } = makeStage();
  for (const night of [0, 1]) {
    stage.time(night);
    const fair = frame(SPLIT, 0)[0];
    for (const storm of [0.84, 0.85, 1, 0.2]) {
      const draws = frame(SPLIT, storm), visible = storm < 0.85;
      expect(passes(draws)).toEqual([visible, visible]);
      for (const d of draws) {
        expect(d.shadowIntensity).toBe(visible ? 1 : 0);
        expect(d.sunIntensity).toBeCloseTo(fair.sunIntensity * (1 - 0.93 * storm), 6);
        expect(d.hemiIntensity).toBeCloseTo(fair.hemiIntensity * (1 + 0.1 * storm), 6);
        expect(d.envIntensity).toBeCloseTo(fair.envIntensity * (1 - 0.45 * storm), 6);
      }
    }
  }
});

test("only nearby riders in the same scene share a shadow pass", () => {
  const { place, frame } = makeStage();
  place(1, 10);
  const near = frame(SPLIT, 0);
  expect(passes(near)).toEqual([true, false]);
  expect(near[1].target.equals(near[0].target)).toBe(true);
  const apart = frame(SPLIT, 0, true);
  expect(passes(apart)).toEqual([true, true]);
  expect(apart[1].target.equals(apart[0].target)).toBe(false);
  place(1, 80);
  const far = frame(SPLIT, 0);
  expect(passes(far)).toEqual([true, true]);
  expect(far[1].target.equals(far[0].target)).toBe(false);
});

test("a blizzard draws the shadow map once on startup and each time the split changes", () => {
  const { frame } = makeStage();
  for (const rects of [SPLIT, SOLO, SPLIT]) {
    const first = frame(rects, 0.95);
    expect(passes(first)).toEqual(rects.map((_, i) => i === 0));
    expect(first.every(d => d.shadowIntensity === 0)).toBe(true);
    expect(passes(frame(rects, 0.95))).toEqual(rects.map(() => false));
  }
});
