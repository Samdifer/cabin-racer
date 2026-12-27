import * as THREE from "three";
import { CELL, type World } from "./world";
import { clamp } from "./util";

/** The moon stands in the same place at night, so one shadow bake serves both. */
export const SUN = new THREE.Vector3();
/** Point the sun where the level wants it. Call before anything is baked. */
function setSun([bearing, high]: [number, number]) { const a = (bearing * Math.PI) / 180, b = (high * Math.PI) / 180; SUN.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)); }

export interface Shared { [k: string]: { value: unknown } }
export const lamps = { pos: [new THREE.Vector4(), new THREE.Vector4()], dir: [new THREE.Vector4(), new THREE.Vector4()] };
export const shared = { landCell: { value: CELL }, tLand: { value: null as THREE.Texture | null }, /** West edge, north edge, width and depth of the land you can ride on. */ field: { value: new THREE.Vector4() }, lampPos: { value: lamps.pos }, lampDir: { value: lamps.dir }, clock: { value: 0 }, night: { value: 0 }, storm: { value: 0 }, clear: { value: 0 }, focus: { value: new THREE.Vector3() } };

/** r = ground kind (+128 where the trail lies), g = hill shadow, b = tree shadow, a = openness. */
export function bakeLand(w: World) {
  const { cols, rows, x0, z0, cell: CELL } = w, M = cols / 2, D = rows / 2; setSun(w.level.sun); shared.landCell.value = w.cell; shared.clear.value = w.level.clear; shared.field.value.set(x0, z0, cols * CELL, rows * CELL);
  const low = new Float32Array(M * D), data = new Uint8Array(cols * rows * 4), sun = new Float32Array(M * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < M; i++) { const o = j * 2 * cols + i * 2; low[j * M + i] = (w.h[o] + w.h[o + 1] + w.h[o + cols] + w.h[o + cols + 1]) / 4; }
  const flat = Math.hypot(SUN.x, SUN.z), sx = SUN.x / flat, sz = SUN.z / flat, rise = SUN.y / flat, cell = CELL * 2;
  for (let j = 0; j < D; j++) for (let i = 0; i < M; i++) {
    const y = low[j * M + i]; let open = 1;
    for (let d = 2, k = 0; k < 46; k++, d += 1 + k * 0.16) {
      const a = Math.round(i + sx * d), b = Math.round(j + sz * d); if (a < 0 || b < 0 || a >= M || b >= D) break;
      open = Math.min(open, 0.5 + (y + d * cell * rise + 1 - low[b * M + a]) / (1 + d * cell * 0.03)); if (open <= 0) break;
    }
    sun[j * M + i] = clamp(open, 0, 1);
  }
  const wide = low.slice(), tmp = new Float32Array(M * D);
  for (let p = 0; p < 2; p++) for (const [src, dst, step] of [[wide, tmp, 1], [tmp, wide, M]] as const) { for (let o = 0; o < M * D; o++) { let s = 0; for (let k = -4; k <= 4; k++) s += src[clamp(o + k * step, 0, M * D - 1)]; dst[o] = s / 9; } }
  const shade = new Uint8Array(cols * rows).fill(255), T = w.trees;
  for (let t = 0; t < T.n; t++) {
    const tall = T.size[t] * (T.kind[t] ? 7 : 11), L = tall / rise, r0 = T.size[t] * (T.kind[t] ? 0.9 : 1.9);
    for (let d = 0; d < L; d += CELL) {
      const x = T.x[t] - sx * d, z = T.z[t] - sz * d, r = Math.max(0.9, r0 * (1 - d / L));
      for (let b = -r; b <= r; b += CELL) for (let a = -r; a <= r; a += CELL) { const i = Math.floor((x + a - x0) / CELL), j = Math.floor((z + b - z0) / CELL); if (i >= 0 && j >= 0 && i < cols && j < rows) { const o = j * cols + i; shade[o] = Math.min(shade[o], T.kind[t] ? 170 : 60); } }
    }
  }
  for (let j = 0, o = 0; j < rows; j++) for (let i = 0; i < cols; i++, o++) {
    const m = Math.floor(j / 2) * M + Math.floor(i / 2); data[o * 4] = w.kind[o]; data[o * 4 + 1] = sun[m] * 255; data[o * 4 + 2] = shade[o];
    data[o * 4 + 3] = clamp(1 - (wide[m] - w.h[o]) * 0.07, 0.35, 1) * 255;
  }
  const t = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; shared.tLand.value = t;
  return t;
}

export const LAMP = /* glsl */ `
uniform vec4 lampPos[2]; uniform vec4 lampDir[2];
vec3 lampLight(vec3 p, vec3 n){
  vec3 sum = vec3(0.);
  for(int i=0;i<2;i++){ if(lampPos[i].w<=0.) continue; vec3 d = p-lampPos[i].xyz; float l = length(d); vec3 u = d/max(l,.01);
    float cone = smoothstep(.72,.96,dot(u,lampDir[i].xyz)); sum += lampPos[i].w*cone*vec3(1.,.86,.62)*(18./(6.+l*.55+l*l*.012))*(.25+.75*max(0.,dot(n,-u))); }
  return sum;
}`;
const SUNLIT = "getDirectionalLightInfo( directionalLight, directLight );";
export const litChunk = (extra: string) => THREE.ShaderChunk.lights_fragment_begin.replaceAll(SUNLIT, SUNLIT + extra);

/** Make an ordinary material obey the baked hill shadow and the sled headlamps. `snow` lays loose white plates on upward faces. */
export interface Hook { name: string; attribute: string; vertex: string; color: string }
export function outdoor<T extends THREE.MeshStandardMaterial>(m: T, snow = 0, hook?: Hook): T {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tLand: shared.tLand, landCell: shared.landCell, field: shared.field, lampPos: shared.lampPos, lampDir: shared.lampDir, clock: shared.clock });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOut;").replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 q = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        q = instanceMatrix*q;
      #endif
      vOut = (modelMatrix*q).xyz; }`);
    if (hook) { s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${hook.attribute} varying vec3 vHook;`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${hook.vertex}`); }
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vOut; uniform sampler2D tLand; uniform vec4 field; uniform float landCell;${LAMP}\nfloat h21(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }${hook ? "varying vec3 vHook; uniform float clock;" : ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        vec3 geoN = normalize(cross(dFdx(vOut),dFdy(vOut)));
        ${snow ? `{ float cap = smoothstep(.35,.6,geoN.y)*step(${(1 - snow).toFixed(2)}, h21(floor(vOut.xz/1.6)+floor(vOut.y))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.89,.95), cap); }` : ""}${hook?.color ?? ""}`)
      .replace("#include <lights_fragment_begin>", `vec2 onField = vOut.xz-field.xy; float hill = min(onField.x,onField.y)>4. && onField.x<field.z-4. && onField.y<field.w-4. ? texelFetch(tLand, ivec2(onField/landCell),0).g : 1.;\n` + litChunk(" directLight.color *= hill;"))
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*lampLight(vOut, geoN);");
  };
  m.customProgramCacheKey = () => "outdoor" + snow + (hook?.name ?? "");
  return m;
}
export const plastic = (o: THREE.MeshStandardMaterialParameters = {}, snow = 0) => outdoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, flatShading: true, ...o }), snow);
