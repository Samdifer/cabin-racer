import * as THREE from "three";
import { LAMP, plastic, shared } from "./light";
import { brickGeo } from "./props";
import { height, type World } from "./world";
import { clamp } from "./util";

export const snowball = () => new THREE.IcosahedronGeometry(.42, 1);
const BRICKS = 640, PUFFS = 2600;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
/** Loose bricks that bounce, and the powder that hangs in the air behind a sled. */
export class Fx {
  readonly group = new THREE.Group(); private mesh: THREE.InstancedMesh; private b = Array.from({ length: BRICKS }, () => ({ life: 0, s: 1, r: 1, g: 1, b: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3() })); private live = 0;
  /** Snowballs in the air. */ private snow = new THREE.InstancedMesh(snowball(), plastic({ vertexColors: false, color: 0xf4f8ff, roughness: 0.6 }), 48);
  private P = new Float32Array(PUFFS * 3); private A = new Float32Array(PUFFS * 4); private V = new Float32Array(PUFFS * 6); private np = 0; private points: THREE.Points; readonly px = { value: 700 };
  private puffData = [
    new THREE.BufferAttribute(this.P,3).setUsage(THREE.DynamicDrawUsage),
    new THREE.BufferAttribute(this.A,4).setUsage(THREE.DynamicDrawUsage)
  ];
  private pulses: {x:number; y:number; z:number; r:number; age:number}[] = [];
  private waves = new THREE.InstancedMesh(
    new THREE.RingGeometry(.72,1,40).rotateX(-Math.PI/2),
    new THREE.ShaderMaterial({
      transparent:true, depthWrite:false, side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending,
      vertexShader:`varying vec3 light; varying vec2 ring;
        void main(){ light=instanceColor; ring=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader:`varying vec3 light; varying vec2 ring;
        void main(){ float radius=length(ring);
          gl_FragColor=vec4(light,smoothstep(.72,.94,radius)*(1.-smoothstep(.94,1.,radius))); }`
    }),16);
  constructor(private w: World) {
    this.waves.visible = false; this.waves.frustumCulled = false;
    this.group.add(this.waves);
    this.mesh = new THREE.InstancedMesh(brickGeo(1.56, 0.92, 0.78), plastic({ roughness: 0.25 }), BRICKS); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BRICKS * 3), 3); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.visible = false;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", this.puffData[0]); g.setAttribute("info", this.puffData[1]);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: this.px, night: shared.night, lampPos: shared.lampPos, lampDir: shared.lampDir },
      vertexShader: `${LAMP} attribute vec4 info; uniform float px, night; varying vec4 c; varying float dust; vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.); } void main(){ dust = step(2.5,info.z); vec4 m = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m;
        float alpha = info.y*(dust>.5 ? smoothstep(3.,11.,gl_Position.w) : smoothstep(1.2,5.,gl_Position.w));
        if(alpha < .004) { gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
        float cap = (dust>.5 ? .115 : (info.z>1.5 ? .35 : .23))*min(px,1000.);
        gl_PointSize = clamp(info.x*projectionMatrix[1][1]*px/gl_Position.w,1.,max(1.,cap)); if(dust>.5){ c=vec4(mix(vec3(1.),hue(fract(info.z)),.82)*2.6,alpha); return; } vec3 snow = mix(vec3(.80,.80,.94),vec3(.07,.11,.24),night)+lampLight(position,vec3(0.,1.,0.))*.6; vec3 smoke = mix(vec3(.34,.33,.38),vec3(.05,.06,.10),night); c = vec4(info.z>1.5 ? vec3(3.4,1.1,.18) : mix(snow,smoke,info.z), alpha); }`,
      fragmentShader: "varying vec4 c; varying float dust; void main(){ vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q); if(r>1.) discard; if(dust>.5){ vec2 k = abs(q); if(r>.25 && min(k.x,k.y)>.167) discard; float core = max(0.,1.-r*4.); vec2 arm = max(vec2(0.),1.-k*6.); float s = core*core*core + max(arm.x*arm.x*(1.-k.y),arm.y*arm.y*(1.-k.x))*.72; gl_FragColor = vec4(c.rgb+core*core*1.5,min(1.,c.a*s*1.5)); return; } float a = c.a*(1.-r)*(1.-r*.4); gl_FragColor = vec4(c.rgb*(1.+.18*(-q.y-q.x)),a); }" }));
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.points.visible = false; this.snow.frustumCulled = false; this.snow.castShadow = true; this.snow.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.snow.count = 0; this.snow.visible = false; this.group.add(this.mesh, this.points, this.snow);
  }
  bricks(x: number, y: number, z: number, vx: number, vy: number, vz: number, n: number, colors: number[], spread = 9) {
    for (let k = 0; k < n; k++) {
      const i = this.live < BRICKS ? this.live++ : Math.floor(Math.random() * BRICKS), o = this.b[i], r = () => Math.random() - 0.5;
      o.life = 2.2 + Math.random() * 1.6; o.s = 0.4 + Math.random() * 0.5;
      o.p.set(x + r() * 1.6, y + 0.4 + Math.random() * 2, z + r() * 1.6);
      o.v.set(vx + r() * spread * 2, vy + Math.random() * spread, vz + r() * spread * 2);
      o.w.set(r() * 22, r() * 22, r() * 22); o.q.random();
      C.set(colors[k % colors.length]); o.r = C.r; o.g = C.g; o.b = C.b;
    }
  }
  /** tint: 0 snow, 1 smoke, 2 spark, 3 to 4 fairy dust, through the colours of the rainbow */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, tint = 0, alpha = 0.5) {
    const i = this.np < PUFFS ? this.np++ : Math.floor(Math.random()*PUFFS), i3 = i * 3, i4 = i * 4, i6 = i * 6;
    this.P[i3] = x; this.P[i3 + 1] = y; this.P[i3 + 2] = z;
    this.V[i6] = vx; this.V[i6 + 1] = vy; this.V[i6 + 2] = vz; this.V[i6 + 3] = life; this.V[i6 + 4] = life; this.V[i6 + 5] = size;
    this.A[i4] = size; this.A[i4 + 1] = alpha; this.A[i4 + 2] = tint; this.A[i4 + 3] = alpha;
  }
  burst(x:number, y:number, z:number, r:number, near:number) {
    if (this.pulses.length === this.waves.instanceMatrix.count) this.pulses.shift();
    this.pulses.push({x,y,z,r,age:0});
    const count = near > .35 ? 22 : near > 0 ? 14 : 6;
    this.puff(x, y+r*.2, z, 0, 4, 0, r*.92, .24, 2, 1);
    this.puff(x, y+r*.07, z, 0, 2, 0, r*1.25, .35, 2, .68);
    this.bricks(x,y+1,z,0,8+r*.7,0,count,[0xf4f8ff,0xdfe9f8,0xc4d3ea,0x5b4a3c,0x2b2622],8+r);
    for (let k=0;k<count;k++) {
      const a = (k+Math.random()) * Math.PI*2/count, v = r*(.8+Math.random()*1.25);
      const bank = k%3 === 0;
      this.puff(x,y+.5,z,Math.cos(a)*v,bank ? 1.4 : 3+Math.random()*(5+r),Math.sin(a)*v,
        r*(bank ? .34 : .19+Math.random()*.1),.85+Math.random()*.65,k%5 ? 0 : 1,.8);
    }
  }
  balls(list: { x: number; y: number; z: number }[]) {
    const cnt = Math.min(48, list.length); this.snow.count = cnt; this.snow.visible = cnt > 0;
    if (!cnt) return;
    for (let i = 0; i < cnt; i++) { const b = list[i]; this.snow.setMatrixAt(i, M.makeTranslation(b.x, b.y, b.z)); this.puff(b.x, b.y, b.z, 0, 0, 0, 0.35, 0.3, 0, 0.35); }
    this.snow.instanceMatrix.needsUpdate = true;
  }
  update(dt: number) {
    if (this.pulses.length) {
      const waves = this.waves;
      let live = 0;
      for (const p of this.pulses) {
        p.age += dt;
        if (p.age >= .46) continue;
        const t = p.age/.46, size = p.r*(.35+1.18*t*(2-t));
        waves.setMatrixAt(live,M.makeScale(size,1,size).setPosition(p.x,p.y+.25+.6*t,p.z));
        waves.setColorAt(live,C.setRGB(2.4,1.25+t,.42+2*t).multiplyScalar(1-t));
        this.pulses[live++] = p;
      }
      waves.count = this.pulses.length = live;
      waves.visible = live>0;
      if (live) waves.instanceMatrix.needsUpdate = waves.instanceColor!.needsUpdate = true;
    }
    if (this.live > 0) {
      const ca = this.mesh.instanceColor!.array as Float32Array;
      let i = 0;
      while (i < this.live) {
        const o = this.b[i]; o.life -= dt;
        if (o.life <= 0) { const last = --this.live; this.b[i] = this.b[last]; this.b[last] = o; continue; }
        o.v.y -= 25 * dt; o.p.addScaledVector(o.v, dt);
        const g = height(this.w, o.p.x, o.p.z) + 0.3 * o.s;
        if (o.p.y < g) { o.p.y = g; o.v.y = Math.abs(o.v.y) * 0.42; o.v.x *= 0.7; o.v.z *= 0.7; o.w.multiplyScalar(0.6); }
        o.q.multiply(Q.setFromEuler(E.set(o.w.x * dt, o.w.y * dt, o.w.z * dt)));
        this.mesh.setMatrixAt(i, M.compose(o.p, o.q, S.setScalar(o.s * clamp(o.life * 2.5, 0, 1))));
        const i3 = i * 3; ca[i3] = o.r; ca[i3 + 1] = o.g; ca[i3 + 2] = o.b;
        i++;
      }
      this.mesh.count = this.live; this.mesh.visible = this.live > 0;
      if (this.live > 0) {
        const im = this.mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, this.live * 16); im.needsUpdate = true;
        const ic = this.mesh.instanceColor!; ic.clearUpdateRanges(); ic.addUpdateRange(0, this.live * 3); ic.needsUpdate = true;
      }
    }
    if (!this.np) return;
    const { P, A, V } = this, k = Math.exp(-1.8 * dt);
    for (let i = 0; i < this.np;) {
      const o = i*6, i3 = i*3, i4 = i*4;
      V[o+3] -= dt;
      if (V[o+3] <= 0) {
        const last = --this.np;
        if (last !== i) {
          V.copyWithin(o,last*6,last*6+6);
          P.copyWithin(i3,last*3,last*3+3);
          A.copyWithin(i4,last*4,last*4+4);
        }
        continue;
      }
      const t = V[o+3]/V[o+4];
      V[o] *= k; V[o+2] *= k;
      if (A[i4+2] !== 1) V[o+1] = V[o+1]*k - 1.6*dt;
      P[i3] += V[o]*dt; P[i3+1] += V[o+1]*dt; P[i3+2] += V[o+2]*dt;
      A[i4] = V[o+5] * (A[i4+2] >= 3 ? (1+1.6*t)*(.65+.35*Math.sin(V[o+3]*24 + V[o+4]*43)) : 2.4-1.6*t);
      A[i4+1] = A[i4+3]*Math.min(1,t*1.6);
      i++;
    }
    const g = this.points.geometry;
    this.points.visible = this.np > 0;
    g.setDrawRange(0,this.np);
    if (this.np) for (const a of this.puffData) {
      a.clearUpdateRanges(); a.addUpdateRange(0,this.np*a.itemSize); a.needsUpdate=true;
    }
  }
}

/** The two grooves a sled leaves. Old segments fade out as new ones overwrite them. */
export class Tracks {
  readonly mesh: THREE.Mesh; private n = 0; private last = new THREE.Vector3(1e9); private side = new THREE.Vector3(); private p: THREE.BufferAttribute; private b: THREE.BufferAttribute;
  constructor(private w: World, private cap = 260, private gauge = 0.72) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; for (let i = 0; i < cap * 2; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    this.p = new THREE.BufferAttribute(new Float32Array(cap * 24), 3); this.b = new THREE.BufferAttribute(new Float32Array(cap * 8).fill(-99), 1); g.setAttribute("position", this.p); g.setAttribute("born", this.b); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { clock: shared.clock, night: shared.night }, vertexShader: "attribute float born; varying float b; void main(){ b = born; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform float clock, night; varying float b; void main(){ gl_FragColor = vec4(mix(vec3(.24,.34,.62),vec3(.015,.03,.10),night), .55*(1.-smoothstep(3.,8.,clock-b))); }" })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  add(x: number, y: number, z: number, rx: number, rz: number, clock: number, down: boolean) {
    const d = Math.hypot(x - this.last.x, z - this.last.z); if (d < 1.3) return; const jump = d > 12 || !down, o = this.n * 8, lift = (a: number, b: number) => { const h = height(this.w, a, b); return Math.max(h, y - 0.1) + 0.1; };
    if (!jump) for (let s = 0; s < 2; s++) { const c = s ? this.gauge : -this.gauge, q = o + s * 4; [[this.last.x + this.side.x * (c - 0.2), this.last.z + this.side.z * (c - 0.2)], [this.last.x + this.side.x * (c + 0.2), this.last.z + this.side.z * (c + 0.2)], [x + rx * (c - 0.2), z + rz * (c - 0.2)], [x + rx * (c + 0.2), z + rz * (c + 0.2)]].forEach(([a, b], k) => { this.p.setXYZ(q + k, a, lift(a, b), b); this.b.setX(q + k, clock); }); }
    this.last.set(x, y, z); this.side.set(rx, 0, rz); if (jump) return; this.n = (this.n + 1) % this.cap;
    this.p.addUpdateRange(o*3,24); this.b.addUpdateRange(o,8);
    this.p.needsUpdate = this.b.needsUpdate = true;
  }
}
