import { existsSync } from "node:fs";
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { type Browser, chromium, type Page } from "playwright-core";
setDefaultTimeout(60_000);

const CHROME = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find(existsSync);
interface Shot { away: number; fov?: number; rush?: number; split?: boolean; strong?: boolean }
declare const shoot: (o: Shot) => number[];
const SIZE = 256, MIDDLE = 128;

const PAGE = `
import * as THREE from "three"; import { Post } from "${import.meta.dir}/../src/post";
const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), errors = []; r.setPixelRatio(1); r.setSize(${SIZE}, ${SIZE}, false); r.info.autoReset = false;
r.debug.onShaderError = (gl, p, v, f) => { errors.push(gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f)); };
const post = new Post(r, 0); post.resize(${SIZE}, ${SIZE});
const wall = (color, amp) => new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(...color) }, amp: { value: amp } }, vertexShader: "void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform vec3 color; uniform float amp; void main(){ gl_FragColor = vec4(color*(1.+amp*(step(2.,mod(gl_FragCoord.x,4.))*2.-1.)),1.); }" }));
window.shoot = ({ away, fov = 58, rush = 0, split = false, strong = false }) => {
  const rects = split ? [[0, 0, .5, 1], [.5, 0, .5, 1]] : [[0, 0, 1, 1]], wake = new THREE.Object3D(); r.autoClear = false; r.setRenderTarget(post.scene); r.setClearColor(0, 1); r.clear();
  const views = rects.map((rect, i) => {
    const cam = new THREE.PerspectiveCamera(fov, split ? .5 : 1, .4, 16000), s = new THREE.Scene(), m = wall(split ? (i ? [0, 0, .5] : [.5, 0, 0]) : [.3, .3, .3], split ? 0 : strong ? .55 : .1); m.position.z = -away; s.add(m); cam.updateMatrixWorld();
    post.scene.viewport.set(rect[0] * ${SIZE}, 0, rect[2] * ${SIZE}, ${SIZE}); r.setRenderTarget(post.scene); r.render(s, cam);
    return { rect, cam, rush, heat: 0, flash: 0, splash: 0, seed: 0, sonic: 0, air: new THREE.Scene(), wake };
  });
  post.scene.viewport.set(0, 0, ${SIZE}, ${SIZE}); post.finish(views, 0, 1); if (errors.length) throw new Error(errors.join());
  const gl = r.getContext(), px = new Uint8Array(${SIZE} * 4); r.setRenderTarget(null); gl.readPixels(0, 100, ${SIZE}, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return [...px];
};`;

let browser: Browser, page: Page;
beforeAll(async () => {
  if (!CHROME) return;
  const entry = `${import.meta.dir}/near-view.page.js`, built = await Bun.build({ entrypoints: [entry], files: { [entry]: PAGE }, target: "browser" });
  browser = await chromium.launch({ executablePath: CHROME, args: ["--enable-gpu", "--ignore-gpu-blocklist"] }); page = await browser.newPage();
  await page.addScriptTag({ content: await built.outputs[0].text(), type: "module" }); await page.waitForFunction("window.shoot");
});
afterAll(() => browser?.close());

const row = (o: Shot) => page.evaluate(shot => shoot(shot), o);
const contrast = (px: number[], x = MIDDLE) => { const g = Array.from({ length: 12 }, (_, i) => px[(x + i) * 4 + 1]); return Math.max(...g) - Math.min(...g); };
const gpu = test.skipIf(!CHROME);

gpu("the same faint detail is crisper close by and softer far away, step by step", async () => {
  const seen: number[] = []; for (const away of [12, 50, 150, 400]) seen.push(contrast(await row({ away })));
  const [near, plain, soft, softest] = seen;
  expect(near).toBeGreaterThan(plain * 1.05); expect(soft).toBeLessThan(plain); expect(softest).toBeLessThan(soft); expect(softest).toBeLessThan(plain * 0.75);
  let was = near; for (let away = 14; away <= 340; away *= 1.08) { const now = contrast(await row({ away })); expect(Math.abs(now - was)).toBeLessThanOrEqual(4); was = now; }
});

gpu("a strong edge up close gets no halo", async () => {
  const levels = (px: number[]) => { const g = Array.from({ length: 12 }, (_, i) => px[(MIDDLE + i) * 4 + 1]); return [Math.min(...g), Math.max(...g)]; };
  const [low, high] = levels(await row({ away: 50, strong: true })), [lower, higher] = levels(await row({ away: 12, strong: true }));
  expect(higher - lower).toBeGreaterThan(60); expect(lower).toBeGreaterThanOrEqual(low - 2); expect(higher).toBeLessThanOrEqual(high + 2);
});

gpu("binoculars keep far things sharp", async () => {
  expect(contrast(await row({ away: 250, fov: 12 }))).toBeGreaterThan(contrast(await row({ away: 250 })) * 1.2);
});

gpu("speed smears the edges of the view but not the rider in the middle", async () => {
  const still = await row({ away: 12 }), fast = await row({ away: 12, rush: 1.3 });
  expect(contrast(fast, 196)).toBeGreaterThan(contrast(still, 196) * 0.75); expect(contrast(fast, 8)).toBeLessThan(contrast(still, 8) * 0.5);
});

gpu("nothing leaks from one half of a split screen into the other", async () => {
  for (const away of [12, 400]) for (const rush of [0, 1.3]) {
    const px = await row({ away, rush, split: true }), at = (x: number) => px.slice(x * 4, x * 4 + 3), gap = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    expect(at(60)[0]).toBeGreaterThan(at(60)[2] + 60); expect(at(196)[2]).toBeGreaterThan(at(196)[0] + 60);
    expect(gap(at(127), at(123))).toBeLessThanOrEqual(12); expect(gap(at(128), at(132))).toBeLessThanOrEqual(12);
  }
});
