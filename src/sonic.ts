import * as THREE from "three";
import { airspeed, REARM, SONIC, type Sled } from "./sim";
import { clamp, damp, smooth } from "./util";

export const CONE = { nose: 3.4, tail: 5.4, wide: 3.7 };
const RING = 1.15, REACH = 17, MIDDLE = new THREE.Vector3(0, 1.3, 0);

function coneShape() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 40, 10, true), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const a = uv.getX(i) * Math.PI * 2, t = 1 - uv.getY(i), r = 0.5 + (CONE.wide - 0.5) * t ** 0.8; uv.setY(i, t); p.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r, -CONE.nose + (CONE.nose + CONE.tail) * t); }
  return g;
}
function ringShape() { const g = new THREE.RingGeometry(0.72, 1, 64, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % 65) / 64, Math.floor(i / 65)); return g; }
const BELL = coneShape(), HOOP = ringShape();
const VERTEX = "varying vec2 q; varying float up; void main(){ q = uv; up = normalize(position.xy+vec2(0.,1e-5)).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }";
const HEAD = `uniform highp sampler2D tD; uniform float power, time; varying vec2 q; varying float up;
  float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float gust(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f); float a = mod(i.x,n), b = mod(i.x+1.,n); return mix(mix(h1(vec2(a,i.y)),h1(vec2(b,i.y)),f.x),mix(h1(vec2(a,i.y+1.)),h1(vec2(b,i.y+1.)),f.x),f.y); }
  void main(){ if(power<.004||texelFetch(tD,ivec2(gl_FragCoord.xy),0).r<gl_FragCoord.z) discard; float x = q.x, t = q.y;`;
const VAPOR = `${HEAD} float s = .6*gust(vec2(x*46.,t*2.2-time*5.),46.)+.4*gust(vec2(x*17.,t*1.4-time*3.),17.);
    float a = smoothstep(.12,.85,t)*(1.-smoothstep(.90+.1*s,1.,t))*mix(.16,.95,s)*mix(1.,.28,smoothstep(.45,.95,up)); gl_FragColor = vec4(mix(vec3(.42,.66,.96),vec3(.94,.98,1.),smoothstep(.3,.75,s)),a*power); }`;
const SHOCK = `${HEAD} float s = gust(vec2(x*60.,t*2.),60.), front = smoothstep(.78,.90,t)*(1.-smoothstep(.95,1.,t)), wake = t*t*(1.-smoothstep(.80,.95,t))*(.35+.4*s);
    gl_FragColor = vec4(mix(vec3(.34,.60,.95),vec3(.96,.99,1.),front),max(front*.95,wake)*power); }`;

export class Shockwave {
  readonly group = new THREE.Group(); power = 0; private age = RING; private was = false; private fresh = 2; private turned = new THREE.Vector3();
  private cone: THREE.ShaderMaterial; private shock: THREE.ShaderMaterial; private hoop: THREE.Mesh; private flat: THREE.Mesh; private bell: THREE.Mesh;
  constructor(depth: THREE.Texture) {
    const mat = (fragmentShader: string) => new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms: { tD: { value: depth }, power: { value: 0 }, time: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.cone = mat(VAPOR); this.shock = mat(SHOCK); this.bell = new THREE.Mesh(BELL, this.cone); this.hoop = new THREE.Mesh(HOOP, this.shock); this.flat = new THREE.Mesh(HOOP, this.shock);
    this.bell.position.y = this.hoop.position.y = 1.2; this.hoop.position.z = 1; this.flat.position.set(0, 0.25, 1); this.flat.rotation.x = -Math.PI / 2; this.group.rotation.order = "YXZ"; this.group.add(this.flat, this.hoop, this.bell); for (const m of [this.flat, this.hoop, this.bell]) m.frustumCulled = false;
  }
  /** `far`: the sled was moved rather than ridden here, so nothing may trail along. */
  sync(s: Sled, at: THREE.Vector3, yaw: number, pitch: number, dt: number, clock: number, far = false) {
    const v = airspeed(s), off = !s.tuned || s.parked || s.buried || s.dead > 0 || far;
    if (s.sonic && !this.was) this.age = 0; else this.age = Math.min(RING, this.age + dt); this.was = s.sonic;
    const want = s.sonic ? 0.55 + 0.45 * smooth(REARM, SONIC * 0.98, v) : 0.4 * smooth(SONIC * 0.76, SONIC, v); this.power += (want - this.power) * damp(6, dt); if (off) { this.power = 0; this.age = RING; }
    const t = this.age / RING, wide = 1.5 + REACH * (1 - (1 - t) ** 2), on = this.age < RING; this.cone.uniforms.power.value = this.power; this.shock.uniforms.power.value = on ? (1 - t) ** 1.4 : 0; this.cone.uniforms.time.value = clock % 1000;
    this.hoop.scale.set(wide, wide, 1); this.flat.scale.set(wide * 1.3, wide * 1.3, 1); this.group.position.copy(at); this.group.rotation.set(s.flight ? pitch : clamp(pitch, -0.6, 0.6), -yaw, 0); if (s.flight) this.group.position.add(MIDDLE).sub(this.turned.copy(MIDDLE).applyEuler(this.group.rotation));
    /* Drawn unseen at first, so the graphics card has the shaders ready long before 500 mph. */ const warm = this.fresh > 0; if (dt > 0) this.fresh--; this.bell.visible = warm || this.power > 0.004; this.hoop.visible = this.flat.visible = warm || on;
  }
  dispose() { this.cone.dispose(); this.shock.dispose(); }
}
