import * as THREE from "three";
import { bakeLand, shared, SUN } from "./light";
import { Post } from "./post";
import { scatterSets } from "./props";
import type { Scatter } from "./scatter";
import { Terrain, type TerrainView } from "./terrain";
import { clamp, smooth } from "./util";
import type { World } from "./world";

const FLAKES = 1500, THICK = 6500, BOX = 46;
let shadowPatched = false;
/** Hardware 2x2 bilinear PCF in one lookup instead of five Vogel-disk taps per fragment. */
function fastShadow() {
  if (shadowPatched) return; shadowPatched = true;
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
    /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;[\s\S]*?\) \* 0\.2;/,
    "shadow = texture( shadowMap, shadowCoord.xyz );",
  );
}
/** Snow in the air. Each flake is stretched along the camera's own motion, which is most of what makes speed readable. */
function snowfall(depth: THREE.Texture) {
  const g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(THICK * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = FLAKES;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { tD: { value: depth }, wind: { value: new THREE.Vector3() }, blown: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, time: { value: 0 }, glow: { value: 1 }, px: { value: 1 } },
    vertexShader: `attribute vec4 seed; uniform vec3 eye, vel, wind, blown; uniform float time, px; varying float a; varying vec2 q;
      void main(){ vec3 p = seed.xyz*${BOX}.; p.y -= time*(2.2+seed.w*2.); p.x += sin(time*.7+seed.w*40.)*1.4+time*1.5; p += blown*(.7+seed.w*.6); p = mod(p-eye, vec3(${BOX}.))-${BOX / 2}.+eye;
        vec3 tail = p+(vel+wind+vec3(1.5,-3.,0.))*.016; vec4 A = projectionMatrix*viewMatrix*vec4(p,1.), B = projectionMatrix*viewMatrix*vec4(tail,1.); if(A.w<.6||B.w<.6){ gl_Position = vec4(2.,2.,2.,1.); return; }
        vec2 s = vec2(projectionMatrix[1][1]/projectionMatrix[0][0],1.), d = (B.xy/B.w-A.xy/A.w)*s; float l = length(d); vec2 u = l>1e-5 ? d/l : vec2(1.,0.), n = vec2(-u.y,u.x); float r = max(.045*projectionMatrix[1][1]/A.w, px);
        vec4 c = position.x<.5 ? A : B; vec2 o = (n*position.y+u*(position.x*2.-1.))*r; c.xy += o/s*c.w; gl_Position = c; q = vec2(position.x*2.-1.,position.y); float e = distance(p,eye); a = smoothstep(1.2,4.,e)*(1.-smoothstep(${BOX * 0.3}.,${BOX / 2}.,e))*mix(1.,.45,smoothstep(0.,.3,l)); }`.replace(/(\d+\.\d+)\./g, "$1"),
    fragmentShader: "uniform float glow; uniform highp sampler2D tD; varying float a; varying vec2 q; void main(){ if(texelFetch(tD,ivec2(gl_FragCoord.xy),0).r<gl_FragCoord.z) discard; gl_FragColor = vec4(vec3(.75,.85,1.)*glow*a*(1.-q.y*q.y),1.); }" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return { mesh, m, g };
}

export class View {
  indoor = false;
  readonly cam = new THREE.PerspectiveCamera(62, 1, 0.4, 16000); readonly group = new THREE.Group(); readonly land: TerrainView; readonly sets: Scatter[]; /** Snow is drawn over the haze, or a storm would swallow its own flakes. */ readonly air = new THREE.Scene(); private flakes: ReturnType<typeof snowfall>; private before = 0; readonly focus = new THREE.Vector3(); /** Leave out the trees that stand between the camera and `focus`. */ clear = false; readonly vel = new THREE.Vector3(); rush = 0; heat = 0; flash = 0; sonic = 0; snow = 1; /** Snow on the glass, 0 to 1, and which pattern. */ splash = 0; seed = 0;
  constructor(land: TerrainView, w: World, depth: THREE.Texture) { this.land = land; this.flakes = snowfall(depth); this.air.add(this.flakes.mesh); this.sets = scatterSets(w); this.group.add(land.mesh, land.studs, ...this.sets.map(s => s.group)); this.group.visible = false; }
  prepare(sim: number, clock: number, detail: number, h: number, night: number, storm: number, multi = false) {
    this.cam.updateMatrixWorld();
    const far = storm > 0.55 ? 2400 - smooth(0.55, 0.95, storm) * 2120 : Infinity;
    const wide = smooth(.12,.94,this.rush);
    const nearby = detail * (multi ? .82 : 1) * (1-.12*wide);
    this.land.update(this.cam, Math.max(.56,nearby*(multi ? .82 : 1)), far, multi ? smooth(.55,.85,this.rush) : 0);
    for (const s of this.sets) { s.update(this.cam, sim, nearby, far); s.reveal(this.cam.position, this.clear ? this.focus : null); }
    const u = this.flakes.m.uniforms; u.eye.value.copy(this.cam.position); u.vel.value.copy(this.vel); u.time.value = clock; u.glow.value = (night > 0.5 ? 0.35 : 0.7 - storm * 0.25) * this.snow; const wind = u.wind.value as THREE.Vector3; wind.set(26, -2, 11).multiplyScalar(storm * (0.8 + 0.3 * Math.sin(clock * 0.9))); (u.blown.value as THREE.Vector3).addScaledVector(wind, clamp(clock - this.before, 0, 0.1)); this.before = clock; this.flakes.g.instanceCount = Math.round(FLAKES + (THICK - FLAKES) * storm * detail); u.px.value = 1.1 / h;
  }
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly wake = new THREE.Group(); readonly post: Post; readonly views: View[]; readonly land: Terrain; private sun = new THREE.DirectionalLight(); private hemi = new THREE.HemisphereLight(); private env: THREE.Texture[]; private power = { env: 0, sun: 0, hemi: 0 }; night = 0; storm = 0; scale = 1; detail = 1; private size = [0, 0]; private fwd = new THREE.Vector3(); private shadowSize = 1536;
  constructor(renderer: THREE.WebGLRenderer, world: World) {
    fastShadow();
    const r = this.renderer = renderer; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setPixelRatio(1);
    this.post = new Post(r, 0); bakeLand(world); const land = (this.land = new Terrain(world)); this.views = [0, 1].map(() => new View(land.view(), world, this.post.depth)); this.scene.add(...this.views.map(v => v.group));
    this.env = [0, 1].map(n => this.sky(n)); const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(1536, 1536); const c = s.shadow.camera; c.left = c.bottom = -60; c.right = c.top = 60; c.near = 1; c.far = 360; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.05; this.scene.add(s, s.target, this.hemi); this.time(0);
  }
  /** What the shiny plastic reflects. */
  private sky(night: number) {
    const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { sun: { value: SUN }, night: { value: night }, clear: shared.clear }, vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec3 d; uniform vec3 sun; uniform float night, clear; void main(){ vec3 e = normalize(d); float s = max(dot(e,sun),0.); vec3 day = mix(vec3(.95,.62,.42),vec3(.22,.36,.62),smoothstep(0.,.5,e.y))+vec3(1.,.6,.3)*pow(s,6.)*1.2; day = mix(day,mix(vec3(.62,.76,.95),vec3(.14,.32,.70),smoothstep(0.,.5,e.y))+vec3(1.,.9,.75)*pow(s,8.),clear); if(e.y<0.) day = vec3(.50,.55,.68); vec3 n = mix(vec3(.05,.08,.16),vec3(.015,.025,.07),smoothstep(0.,.5,e.y))+vec3(.5,.6,.9)*pow(s,30.); if(e.y<0.) n = vec3(.05,.07,.13); gl_FragColor = vec4(mix(day,n,night),1.); }" });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m)); const p = new THREE.PMREMGenerator(this.renderer), t = p.fromScene(s, 0.02).texture; p.dispose(); return t;
  }
  time(night: number) {
    const day = shared.clear.value ? { sun: 0xfff0dc, power: 4.3, sky: 0x86b0ff, floor: 0xc4d2ec } : { sun: 0xffb06a, power: 4.1, sky: 0x7396ea, floor: 0x9aa3c4 };
    this.night = night; shared.night.value = night; this.scene.environment = this.env[night > 0.5 ? 1 : 0];
    this.sun.color.set(night > 0.5 ? 0x9db8ff : day.sun); this.hemi.color.set(night > 0.5 ? 0x4a66b0 : day.sky); this.hemi.groundColor.set(night > 0.5 ? 0x1a2546 : day.floor); this.power = night > 0.5 ? { env: 0.9, sun: 0.75, hemi: 0.5 } : { env: 0.42, sun: day.power, hemi: 0.62 }; this.weather(this.storm);
  }
  /** A storm takes the sun away; what is left comes from everywhere. */
  weather(storm: number) { const { env, sun, hemi } = this.power; this.storm = shared.storm.value = storm; this.scene.environmentIntensity = env * (1 - 0.45 * storm); this.sun.intensity = sun * (1 - 0.93 * storm); this.hemi.intensity = hemi * (1 + 0.1 * storm); }
  resize(w: number, h: number) { const a = Math.max(2, Math.round(w * this.scale)), b = Math.max(2, Math.round(h * this.scale)); if (a === this.size[0] && b === this.size[1]) return; this.size = [a, b]; this.renderer.setSize(a, b, false); this.post.resize(a, b); }
  /** `rects` are [x, y, w, h] from the bottom left, one per active view. `apart` when they show different things in the same place, so one must not cast the other's shadows. */
  render(rects: [number, number, number, number][], sim: number, clock: number, before: (i: number) => THREE.Scene | void, apart = false) {
    const { renderer: r, post, scene, sun, fwd } = this, [W, H] = this.size, t = post.scene, multi = rects.length > 1;
    this.land.flush(r);
    const wantShadow = multi ? 1024 : 1536;
    if (wantShadow !== this.shadowSize) { this.shadowSize = wantShadow; sun.shadow.mapSize.set(wantShadow, wantShadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    const shadows = this.storm < 0.85;
    sun.shadow.intensity = shadows ? 1 : 0;
    r.info.reset(); shared.clock.value = clock; r.setRenderTarget(t); t.scissorTest = false; t.viewport.set(0, 0, W, H); r.setClearColor(0x000000, 1); r.clear(); r.autoClear = false;
    let shareShadow = multi && !apart && shadows && this.views[0].focus.distanceToSquared(this.views[1].focus) < 35 * 35;
    rects.forEach((q, i) => {
      const v = this.views[i];
      this.views.forEach((o, k) => (o.group.visible = k === i));
      const room = before(i);
      v.indoor = !!room;
      t.viewport.set(q[0] * W, q[1] * H, q[2] * W, q[3] * H);
      if (multi) { t.scissor.set(q[0] * W, q[1] * H, q[2] * W, q[3] * H); t.scissorTest = true; }
      if (room) {
        shareShadow = false;
        r.shadowMap.autoUpdate = false;
        r.setRenderTarget(t);
        r.render(room, v.cam);
        return;
      }
      v.prepare(sim, clock, this.detail, H * q[3], this.night, this.storm, multi);
      (shared.focus.value as THREE.Vector3).copy(v.focus);
      const updateShadow = shadows ? !shareShadow || i === 0 : !sun.shadow.map;
      if (shadows && updateShadow) {
        v.cam.getWorldDirection(fwd); const texel = 120 / this.shadowSize;
        const fx = shareShadow ? (this.views[0].focus.x + this.views[1].focus.x) * 0.5 + fwd.x * 22 : v.focus.x + fwd.x * 30;
        const fz = shareShadow ? (this.views[0].focus.z + this.views[1].focus.z) * 0.5 + fwd.z * 22 : v.focus.z + fwd.z * 30;
        sun.target.position.set(Math.round(fx / texel) * texel, v.focus.y, Math.round(fz / texel) * texel); sun.position.copy(sun.target.position).addScaledVector(SUN, 190); sun.target.updateMatrixWorld();
      }
      r.shadowMap.autoUpdate = updateShadow;
      r.setRenderTarget(t); r.render(scene, v.cam);
    });
    r.shadowMap.autoUpdate = true;
    t.scissorTest = false; t.viewport.set(0, 0, W, H);
    post.finish(rects.map((rect, i) => ({ rect, indoor: this.views[i].indoor, cam: this.views[i].cam, rush: this.views[i].rush, heat: this.views[i].heat, flash: this.views[i].flash, splash: this.views[i].splash, sonic: this.views[i].sonic, wake: this.wake, seed: this.views[i].seed, air: this.views[i].air })), this.night, clock); r.setRenderTarget(null);
  }
}
