import * as THREE from "three";
import { Build } from "./build";
import { dam } from "./dam";
import { plastic } from "./light";
import { glowMat, house, sign } from "./props";
import type { Circle } from "./sim";
import { height, type World } from "./world";

const PLANK = 0xa8713f, POST = 0x5b3a26, WRAP = [0xf4f6fa, 0x2a55c8, 0xf4f6fa, 0x0d7f86], TENT = [0xe34d22, 0xf2a900, 0x2c7a3f, 0x2a55c8];
export interface Berth { x: number; z: number; yaw: number; hull: number; trim: number; mesh: THREE.Mesh; solids: Circle[] }
/** Steamboat Lake State Park: boats shrink-wrapped at the docks for winter, and campers who came anyway. */
export function park(w: World): { group: THREE.Group; solids: Circle[]; boats: Berth[] } {
  const b = new Build(), glow = new Build(), group = new THREE.Group(), solids: Circle[] = [], boats: Berth[] = [];
  if (w.level.route) {
    const building=(x:number,n:number,yaw:number,marina:boolean)=>{
      const y=height(w,x,-n), angle=yaw*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
      const at=(u:number,v:number)=>({x:x+u*c+v*s,z:-n-u*s+v*c});
      const roof=marina ? 0x147985 : 0x2c443b, wood=marina ? 0xbb7742 : 0x965939;
      const wing=(u:number,v:number,width:number,depth:number,turn:number)=>{
        const a=at(u,v);
        b.at(a.x,y,a.z,angle+turn);
        b.box(0,-2,0,width,2.2,depth,0x70655a);
        house(b,width,depth,roof,wood);
        glow.at(a.x,y,a.z,angle+turn);
        for (let i=-width/2+2;i<width/2-1;i+=3.4) {
          for (const f of [-1,1]) glow.box(i,1.4,f*depth/2,2.1,2.5,.15,0xffb14a);
          if (Math.abs(i)<3) continue;
          b.box(i,1.1,depth/2,.19,3,.38,POST);
        }
        for (let i=-width/2+1.6;i<width/2;i+=3.1) for (const f of [-1,1]) {
          solids.push({...at(u+i*Math.cos(turn)+f*(depth/2-1.2)*Math.sin(turn),v-i*Math.sin(turn)+f*(depth/2-1.2)*Math.cos(turn)),r:1.9,top:y+9.8});
        }
        for (const end of [-1,1]) for (let j=-depth/2+2;j<depth/2;j+=3) {
          const i=end*(width/2-1.2);
          solids.push({...at(u+i*Math.cos(turn)+j*Math.sin(turn),v-i*Math.sin(turn)+j*Math.cos(turn)),r:1.9,top:y+9});
        }
      };
      if (marina) wing(0,0,24,12,0);
      else { wing(0,-5,32,13,0); wing(-2,4,19,13,Math.PI/2); }
      const face=marina ? 6 : 13.5, width=marina ? 13 : 12;
      b.at(x,y,-n,angle);
      b.box(0,-.7,face+1,width,1,4,POST).box(0,4.8,face+1,width+.5,.65,4.5,roof)
        .box(0,5.45,face+1,width+.6,.27,4.6,0xeef4ff,true);
      for (const f of [-1,1]) {
        b.box(f*(width/2-1),0,face+2.4,.55,5,.55,POST);
        solids.push({...at(f*(width/2-1),face+2.4),r:.5,top:y+5.8});
        b.box(f*.76,.25,face+.06,1.48,3.6,.18,0x293f49);
      }
      for (let k=0;k<3;k++) b.box(0,-.8,face+3.5+k*.55,5,1-k*.18,.65,PLANK);
      const placard=sign(marina ? "MARINA" : "VISITOR CENTER","STEAMBOAT LAKE STATE PARK",marina ? "#066477" : "#194b39","#fff4d7");
      const board=new THREE.Mesh(new THREE.PlaneGeometry(width-1,2.25),new THREE.MeshStandardMaterial({map:placard,roughness:.8}));
      const p=at(0,face+3.42);
      board.position.set(p.x,y+4.95,p.z); board.rotation.y=angle; group.add(board);
    };
    building(1979,2622,101,false);
    building(220,2264,145,true);
    const works = dam(w); group.add(works.group); solids.push(...works.solids);
  }
  for (const [x, north] of w.level.docks ?? []) {  // a walkway along the shore with a boat in every slip
    b.at(x, w.iceY, -north); for (let i = -13; i <= 13; i++) b.box(i * 2, 0.5, 0, 1.92, 0.3, 2.4, PLANK, i % 4 === 0); for (let i = -10; i <= 10; i++) solids.push({ x: x + i * 2.62, z: -north, r: 1.5 });
    for (let i = 0; i < 5; i++) {
      const px = -24 + i * 12, bx = px + 6; b.box(px, 0.5, 5.2, 1.2, 0.3, 8, PLANK).box(px, -0.6, 9, 0.5, 3.4, 0.5, POST, true); for (const z of [2.6, 5.5, 8.4]) solids.push({ x: x + px, z: -north + z, r: 1.1 }); if (i === 4) continue;
      const c = WRAP[i], boat = new Build().at(x, w.iceY, -north).box(bx, 0.1, 5.6, 2.9, 1.2, 6.6, 0xeef1f5).box(bx, 0.1, 9.3, 1.8, 1.1, 1, 0xeef1f5).box(bx, 1.3, 5.6, 3.1, 0.7, 6.8, c, true).box(bx, 2, 5, 1.9, 0.9, 4, c, true), mesh = new THREE.Mesh(boat.geometry(), plastic()), hits = [4.2, 7.6].map(z => ({ x: x + bx, z: -north + z, r: 2.5 }));
      mesh.name = "boat"; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); solids.push(...hits); boats.push({ x: x + bx, z: -north + 5.9, yaw: Math.PI, hull: 0xeef1f5, trim: c, mesh, solids: hits });  // wide enough that a sled cannot wedge itself in the slip
    }
  }
  (w.level.tents ?? []).forEach(([x, north], i) => {
    const z = -north, y = height(w, x, z) - 0.1, yaw = i * 1.9; b.at(x, y, z, yaw).box(0, 0, 0, 5.4, 0.3, 4.6, 0x3a4a5a, true).gable(0.3, 4.8, 4, 3, TENT[i % 4]).box(-2.42, 0.3, 0, 0.1, 1.9, 1.1, 0x15181d); solids.push({ x, z, r: 2.6 });
    const fx = x - Math.cos(yaw) * 6, fz = z + Math.sin(yaw) * 6, fy = height(w, fx, fz); b.at(fx, fy - 0.1, fz); for (let k = 0; k < 7; k++) b.box(Math.cos(k * 0.9) * 0.9, 0, Math.sin(k * 0.9) * 0.9, 0.5, 0.5, 0.5, 0x7d848e); glow.at(fx, fy, fz).round(0, 0.1, 0, 0.55, 0.05, 1.7, 5, 0xffffff); solids.push({ x: fx, z: fz, r: 0.9 });
  });
  if (solids.length) { const m = new THREE.Mesh(b.geometry(), plastic()); m.castShadow = m.receiveShadow = true; group.add(m, new THREE.Mesh(glow.geometry(), glowMat(0xff8a2a, 3))); }
  return { group, solids, boats };
}
