import * as THREE from "three";
import { PEAK } from "./buffalo";
import { RIM } from "./canyon";
import { FAR_STEP, farHeight, height, type World } from "./world";
import { LAMP, litChunk, shared } from "./light";
import { lerp } from "./util";

const CELLS = 32, TILES = 420, STUDS = 72, SOLID = 27, FAST_SOLID = 13;
const LAND = /* glsl */ `
uniform float landCell; uniform vec2 real; uniform vec2 farMid; uniform vec4 field; uniform highp sampler2D tHeight; uniform highp sampler2D tFar; uniform sampler2D tLand;
bool inside(vec2 p){ vec2 q = p-field.xy; return min(q.x,q.y)>1. && q.x<field.z-1. && q.y<field.w-1.; }
vec4 land(vec2 p){ return inside(p) ? texelFetch(tLand, ivec2((p-field.xy)/landCell),0) : vec4(0.,1.,1.,1.); }
float farH(vec2 p){ vec2 u = clamp((p-farMid)/${FAR_STEP.toFixed(2)}+255.5, vec2(0.), vec2(510.9)); ivec2 i = ivec2(u); vec2 f = u-vec2(i);
  return mix(mix(texelFetch(tFar,i,0).r,texelFetch(tFar,i+ivec2(1,0),0).r,f.x),mix(texelFetch(tFar,i+ivec2(0,1),0).r,texelFetch(tFar,i+ivec2(1,1),0).r,f.x),f.y); }
float plate(float cs){ return .32*max(1.,cs/3.2); }
float rawH(vec2 p){ return inside(p) ? texelFetch(tHeight, ivec2((p-field.xy)/landCell),0).r : farH(p); }
float landH(vec2 p, float cs){ float h = rawH(p); if(inside(p) && land(p).r>.5) h -= landCell>2. ? .21+cs*.055 : .55+cs*.12; float s = plate(cs); return floor(h/s+.5)*s; }
float h21(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*97.3); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float drift(vec2 p){ vec2 c = floor(p/landCell)*landCell; return vnoise(c*.021)*.62+vnoise(c*.09+7.)*.38; }  // snow lying on the ice
bool studded(vec2 p, vec4 k){ int g = int(k.r*255.+.5); if(g>=128) return false; if(g==2) return drift(p)>.56; return g!=3 && g<7; }
`;

export class Terrain {
  readonly height: THREE.DataTexture; readonly farMap: THREE.DataTexture; readonly material: THREE.MeshStandardMaterial; readonly studMaterial: THREE.MeshStandardMaterial;
  private tile: number; private studRadius = { value: SOLID };
  private patches: THREE.Box2[] = [];
  constructor(private w: World) {
    this.tile = CELLS * w.cell;
    const tex = (a: Float32Array, n: number, m = n) => { const t = new THREE.DataTexture(a as Float32Array<ArrayBuffer>, n, m, THREE.RedFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    this.height = tex(w.h, w.cols, w.rows); this.farMap = tex(w.far, 512);
    const [x,z] = PEAK[w.level.survey];
    const peak = new THREE.Vector4(x,z,farHeight(w,x,z),w.level.exag);
    const uniforms = { landCell: shared.landCell, peak: { value: peak }, tHeight: { value: this.height }, tFar: { value: this.farMap }, tLand: shared.tLand, lampPos: shared.lampPos, lampDir: shared.lampDir, focus: shared.focus, studRadius: this.studRadius, field: shared.field, farMid: { value: new THREE.Vector2(w.cx, w.cz) }, real: { value: new THREE.Vector2(w.iceY, w.level.survey === "valley" ? 1 : 1.8 / w.level.exag) } };
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide });
    this.material.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${LAND}
        attribute vec2 cell; attribute vec3 dir; attribute vec4 tile; varying vec3 vW; varying vec3 vN; varying vec3 vInfo;`)
        .replace("#include <beginnormal_vertex>", `
        float cs = tile.z; vec2 mid = tile.xy+(cell+.5)*cs; float own = landH(mid,cs); float nb = own; vec3 objectNormal = vec3(0.,1.,0.); float drop = 0.;
        if(dir.z>0.){ nb = landH(mid+dir.xy*cs,cs); objectNormal = vec3(dir.x,0.,dir.y); if(dir.z<1.5){ if(nb>own) objectNormal = -objectNormal; drop = abs(own-nb); } else { nb = min(own,nb)-cs*1.6; drop = own-nb; } }
        vN = objectNormal;`)
        .replace("#include <begin_vertex>", `vec3 transformed = vec3(tile.x+(cell.x+position.x)*cs, mix(own,nb,position.y), tile.y+(cell.y+position.z)*cs); vW = transformed; vInfo = vec3(cs, drop, max(own,nb));`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${LAND}${LAMP}
        uniform vec4 peak; uniform vec3 focus; uniform float studRadius; varying vec3 vW; varying vec3 vN; varying vec3 vInfo; vec3 bump = vec3(0.);
        vec3 lin(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }
        float antialiasedSeam(float x, float from, float to, float px){ float wide = 1.-from-to; px = max(0.,px-wide); return smoothstep(from-px,to,x)*wide/(wide+px); }`)
        .replace("#include <color_fragment>", `
        float away = distance(vW,cameraPosition), cs = vInfo.x; bool top = vN.y>.5; vec2 P = vW.xz-vN.xz*.05; if(!top) P -= vN.xz*cs*.4;
        vec4 K = land(P); int g = int(K.r*255.+.5)&127; float fineLine = 1.-smoothstep(30.,110.,away); vec2 px = fwidth(P); float pxUp = fwidth(vW.y);
        vec2 c2 = floor(P/vec2(3.2,1.6)+vec2(.5*mod(floor(P.y/1.6),2.),0.)); float v = h21(c2+3.);
        vec3 snow = lin(.93,.95,.985)*(.93+.07*v); if(v>.93) snow = lin(.80,.87,.96); vec3 col = snow; float rough = .42; float ice = 0.;
        if(!inside(P)){ float y = (vW.y-real.x)*real.y; float wood = vnoise(P*.0011)*.55+vnoise(P*.0047)*.45; float f = smoothstep(.40,.47,wood)*smoothstep(10.,60.,y)*(1.-smoothstep(1050.,1350.,y+wood*250.));
          col = mix(snow, lin(.17,.27,.25)*(.8+.4*v), f*step(.25,h21(floor(P/max(cs,12.))))); if(rawH(P)<real.x+.5) ice = 1.;
          // Winter talus. Long rock ribs radiate from the summit between snowy gullies.
          vec2 slope = P-peak.xy; float r = length(slope);
          if(r < 1050.){
            float below = (peak.z-vW.y)/peak.w, mask = 1.-smoothstep(640.,1050.,r);
            float rib = vnoise(slope/max(r,28.)*14.+slope*.003);
            float rubble = vnoise(P*.065);
            float bare = smoothstep(.42,.66,rib*.65+rubble*.25+v*.10);
            float crown = 1.-smoothstep(135.,270.,below + 110.*(wood-.5));
            vec3 stone = mix(lin(.39,.36,.34),lin(.70,.64,.56),rubble)*(.83+.25*v);
            vec3 fir = mix(snow,lin(.12,.23,.22),smoothstep(.25,.58,wood+.25*rubble)*(.65+.32*v));
            col = mix(col,mix(fir,mix(snow,stone,bare),crown),mask);
          }
        }
        else if(g==4) col = mix(snow, lin(.55,.62,.58), step(.86,v)*.8);
        else if(g==3) { col = lin(.70,.73,.79)*(.94+.06*v); rough=.35; }
        else if(g==5) col = lin(.88,.91,.96)*(.95+.05*v);
        else if(g>=7){ float turn = float(g-7)*.392699, c = dot(P,vec2(cos(turn),sin(turn)))*2.4, sharp = 1.-smoothstep(.25,.7,fwidth(c)); col = lin(.80,.87,.96)*(.97+.03*v)*(1.-mix(.12,.30*smoothstep(.35,.65,abs(fract(c)-.5)*2.),sharp)); }
        else if(g==2) ice = drift(P)>.56 && vW.y>-.4 ? 0. : 1.;
        if(ice>.5){ float d = vnoise(P*.05), deep = vnoise(P*.013+3.); vec2 q = P*.11+vec2(vnoise(P*.05),vnoise(P*.05+9.))*2.2; float crack = min(abs(vnoise(q)-.5),abs(vnoise(q*1.7+4.)-.5));
          col = mix(lin(.40,.68,.83),lin(.16,.40,.60),deep*.9)*(.9+.2*d); col = mix(col, lin(.86,.95,1.), (1.-smoothstep(.004,.018+.0002*away,crack))*.65*(1.-smoothstep(250.,900.,away))); rough = .1; }
        if(!top && vInfo.y>.9){ float band = floor(vW.y/.96), b = h21(vec2(band,floor(dot(P,abs(vN.zx))/3.2+.5*mod(band,2.)))); vec3 rock = b<.4 ? lin(.40,.42,.47) : b<.72 ? lin(.31,.33,.38) : b<.9 ? lin(.50,.41,.35) : lin(.62,.64,.68);
          if(g==2 && vW.y<.1) rock = b<.4 ? lin(.36,.66,.84) : b<.72 ? lin(.26,.55,.76) : b<.9 ? lin(.62,.85,.95) : lin(.80,.93,1.);
          float under = vInfo.z-vW.y; col = mix(col, rock, smoothstep(.3,.34,under)*smoothstep(1.2,2.2,vInfo.y)*(inside(P)?1.:.55)); }
        if(!top){ if(fineLine>0.){ float ly = abs(fract(vW.y/.32)-.5); col *= 1.-.22*antialiasedSeam(ly,.40,.50,pxUp/.32)*fineLine; float lx = abs(fract(dot(P,abs(vN.zx))/1.6)-.5); col *= 1.-.16*antialiasedSeam(lx,.485,.497,dot(px,abs(vN.zx))/1.6)*fineLine; } col *= .93; }
        else { if(fineLine>0. && ice<.5){ vec2 e = abs(fract(P/landCell)-.5); col *= 1.-.13*max(antialiasedSeam(e.x,.480,.496,px.x/landCell),antialiasedSeam(e.y,.480,.496,px.y/landCell))*fineLine; }
          if(away<190. && studded(P,K) && !(g==2 && vW.y<-.4)){ float near = smoothstep(studRadius-7.,studRadius,distance(vW.xz,focus.xz)), vis = near*(1.-smoothstep(70.,190.,away))*(1.-smoothstep(.3,.9,max(px.x,px.y)/.8)); if(vis>.001){ vec2 s = (fract(P/.8)-.5)*.8; float r = length(s);
            float ring = smoothstep(.17,.23,r)*(1.-smoothstep(.24,.29,r)); bump = vec3(s.x,0.,s.y)/max(r,.01)*ring*1.5*vis;
            vec2 sh = s+vec2(-.70,-.40)*.17; col *= 1.-.30*vis*(1.-smoothstep(.20,.26,length(sh)))*smoothstep(.23,.27,r); } } }
        diffuseColor.rgb = col*mix(.62,1.,K.a);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = rough;")
        .replace("#include <normal_fragment_begin>", "vec3 geoN = normalize(vN+bump); vec3 normal = normalize((viewMatrix*vec4(geoN,0.)).xyz); vec3 nonPerturbedNormal = normal;")
        .replace("#include <lights_fragment_begin>", `float bakedTree = mix(1., K.b, smoothstep(58.,72.,distance(vW.xz,focus.xz)));\n` + litChunk(" directLight.color *= K.g*bakedTree;"))
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*lampLight(vW, geoN);");
    };
    this.studMaterial = new THREE.MeshStandardMaterial({ roughness: 0.4, flatShading: false });
    this.studMaterial.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${LAND} attribute vec2 so; uniform vec3 focus; uniform float studRadius; varying vec4 vK; varying vec3 vW; varying float vV;`)
        .replace("#include <begin_vertex>", `vec2 at = (floor(focus.xz/.8)+so+.5)*.8; vK = land(at); vec2 c2 = floor(at/vec2(3.2,1.6)+vec2(.5*mod(floor(at.y/1.6),2.),0.)); vV = h21(c2+3.);
          float show = studded(at,vK) && inside(at) ? 1.-smoothstep(studRadius-5.,studRadius,distance(at,focus.xz)) : 0.; vec3 transformed = vec3(at.x+position.x*step(.01,show), landH(at,landCell)-.02+position.y*show, at.y+position.z*step(.01,show)); vW = transformed;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${LAMP} varying vec4 vK; varying vec3 vW; varying float vV; vec3 lin(float r,float g,float b){ return pow(vec3(r,g,b),vec3(2.2)); }`)
        .replace("#include <color_fragment>", "vec3 col = lin(.93,.95,.985)*(.93+.07*vV); if(vV>.93) col = lin(.80,.87,.96); if((int(vK.r*255.+.5)&127)==4 && vV>.86) col = mix(col,lin(.55,.62,.58),.8); diffuseColor.rgb = col*mix(.62,1.,vK.a);")
        .replace("#include <lights_fragment_begin>", litChunk(" directLight.color *= vK.g;"))
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb*lampLight(vW, vec3(0.,1.,0.));");
    };
  }
  /** One patch per impact or avalanche, even when several rows of the map change. */
  redraw(runs: [number, number][]) {
    const look = (shared.tLand.value as THREE.DataTexture).image.data as Uint8Array, {cols,kind}=this.w;
    for (const [o,n] of runs) {
      for(let i=o; i<o+n; i++) look[i*4]=kind[i];
      const x=o%cols, y=Math.floor(o/cols);
      // Reset can restore distant craters in one call. Leave the ground between them alone.
      const patch = this.patches.find(b => y>=b.min.y-2 && y<=b.max.y+1 && x<=b.max.x+2 && x+n>=b.min.x-2);
      if (patch) {
        patch.min.set(Math.min(x,patch.min.x),Math.min(y,patch.min.y));
        patch.max.set(Math.max(x+n,patch.max.x),Math.max(y+1,patch.max.y));
      } else this.patches.push(new THREE.Box2(new THREE.Vector2(x,y),new THREE.Vector2(x+n,y+1)));
    }
  }
  flush(renderer: THREE.WebGLRenderer) {
    if (!this.patches.length) return;
    const gl = renderer.getContext() as WebGL2RenderingContext, {state}=renderer;
    // Three's general copy path reads back five unpack settings. That waits for the whole GPU queue.
    // Both maps use four bytes per pixel and start in the same corner as the simulation.
    const write=(texture: THREE.DataTexture, format:number, type:number, channels:number) => {
      const handle=(renderer.properties.get(texture) as {__webglTexture?: WebGLTexture}).__webglTexture;
      if (!handle) { texture.needsUpdate=true; return; }
      state.bindTexture(gl.TEXTURE_2D,handle);
      for (const {min,max} of this.patches) {
        gl.texSubImage2D(gl.TEXTURE_2D,0,min.x,min.y,max.x-min.x,max.y-min.y,
          format,type,texture.image.data!,(min.y*this.w.cols+min.x)*channels);
      }
    };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH,this.w.cols);
    try {
      write(this.height,gl.RED,gl.FLOAT,1);
      write(shared.tLand.value as THREE.DataTexture,gl.RGBA,gl.UNSIGNED_BYTE,4);
    } finally {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);
      state.unbindTexture();
    }
    this.patches.length=0;
  }
  view() { return new TerrainView(this.geometry(), this.material, this.studMaterial, this.tile, this.w, this.studRadius); }
  private geometry() {
    const pos: number[] = [], cell: number[] = [], dir: number[] = [], idx: number[] = []; let n = 0;
    const quad = (i: number, j: number, d: [number, number, number], p: number[][]) => { for (const v of p) { pos.push(v[0], v[1], v[2]); cell.push(i, j); dir.push(...d); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; };
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      quad(i, j, [0, 0, 0], [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]]);
      quad(i, j, [1, 0, i === CELLS - 1 ? 2 : 1], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]); quad(i, j, [0, 1, j === CELLS - 1 ? 2 : 1], [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]]);
      if (i === 0) quad(i, j, [-1, 0, 2], [[0, 0, 1], [0, 0, 0], [0, 1, 0], [0, 1, 1]]); if (j === 0) quad(i, j, [0, -1, 2], [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("cell", new THREE.Float32BufferAttribute(cell, 2)); g.setAttribute("dir", new THREE.Float32BufferAttribute(dir, 3)); g.setIndex(idx); return g;
  }
}
/** The tiles one camera sees. Each player owns one, so split screen shares nothing that changes. */
export class TerrainView {
  readonly mesh: THREE.Mesh; readonly studs: THREE.InstancedMesh; private attr: THREE.InstancedBufferAttribute; private offsets: Float32Array; private count = 0; private low = 0; private high = 0; private frustum = new THREE.Frustum(); private box = new THREE.Box3(); private mat = new THREE.Matrix4();
  constructor(private g: THREE.InstancedBufferGeometry, m: THREE.Material, sm: THREE.Material, private tile: number, private w: World, private studRadius: { value: number }) {
    for (const h of w.far) { this.low = Math.min(this.low, h - 30); this.high = Math.max(this.high, h + 30); }
    this.attr = new THREE.InstancedBufferAttribute(new Float32Array(TILES * 4), 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute("tile", this.attr);
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
    const stud = new THREE.CylinderGeometry(0.23, 0.24, 0.19, 8), idx = stud.index!, nrm = stud.attributes.normal, keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3) if (nrm.getY(idx.getX(i)) > -0.5) keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
    stud.setIndex(keep); stud.translate(0, 0.095, 0);
    const offs: [number, number][] = [], half = STUDS / 2, r2 = (half - 0.5) * (half - 0.5);
    for (let j = -half; j < half; j++) for (let i = -half; i < half; i++) if (i * i + j * j <= r2) offs.push([i, j]);
    offs.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2); this.offsets = new Float32Array(offs.flat());
    stud.setAttribute("so", new THREE.InstancedBufferAttribute(this.offsets, 2));
    this.studs = new THREE.InstancedMesh(stud, sm, offs.length); this.studs.frustumCulled = false; this.studs.receiveShadow = true;
  }
  update(cam: THREE.PerspectiveCamera, detail: number, maxFar = Infinity, splitRush = 0) {
    this.trim(lerp(SOLID, FAST_SOLID, splitRush)); if (!this.w.cast) detail *= 1 - 0.32 * splitRush;
    this.frustum.setFromProjectionMatrix(this.mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.count = 0;
    const p = cam.position, up = Math.max(0, p.y - Math.max(height(this.w, p.x, p.z), this.w.cast?.rush ? RIM : -Infinity) - 60), big = this.tile * 2 ** 8;
    const walk = (x: number, z: number, size: number) => {
      this.box.min.set(x, this.low, z); this.box.max.set(x + size, size > 900 || x < this.w.x0 + 24 || z < this.w.z0 + 24 || x + size > this.w.x0 + this.w.cols * this.w.cell - 24 || z + size > this.w.z0 + this.w.rows * this.w.cell - 24 ? this.high : this.w.top + 20, z + size); if (!this.frustum.intersectsBox(this.box)) return;
      const dx = Math.max(x - p.x, 0, p.x - x - size), dz = Math.max(z - p.z, 0, p.z - z - size), d = Math.hypot(dx, dz, up);
      if (d > maxFar) return;
      if (size > this.tile * 1.01 && d < size * detail) { const h = size / 2; walk(x, z, h); walk(x + h, z, h); walk(x, z + h, h); walk(x + h, z + h, h); return; }
      if (this.count < TILES) this.attr.setXYZW(this.count++, x, z, size / CELLS, 0);
    };
    for (let j = -1; j < 1; j++) for (let i = -1; i < 1; i++) walk(i * big, j * big, big);
    this.g.instanceCount = this.count; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, this.count * 4); this.attr.needsUpdate = true;
  }
  private trim(radius: number) {
    const { offsets: o, studs } = this, reach = ((radius + 1.4) / 0.8) ** 2, last = o.length / 2; let n = studs.count; this.studRadius.value = radius;
    while (n < last && o[2 * n] ** 2 + o[2 * n + 1] ** 2 < reach) n++;
    while (n > 0 && o[2 * n - 2] ** 2 + o[2 * n - 1] ** 2 >= reach) n--;
    studs.count = n;
  }
}
