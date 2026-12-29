import { clamp, lerp, smooth } from "./util";
import { blur } from "./track";
import type { Land, Road } from "./world";

/** Metres along the centre of each road. Shared by its grade and its snow surface. */
export interface Roadbed {
  road: Road;
  x: Float32Array;
  z: Float32Array;
  spacing: number;
}

export const isClimb = ({kind,name}: Road) => kind==="trail" && ["Sand Mountain","Aspen Bowl","Mill Creek"].includes(name);

function resample(road: Road) {
  const p = road.line, d = [0];
  for (let i=1;i<p.length;i++) d.push(d[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
  const length=d[d.length-1], steps=Math.max(1,Math.ceil(length/3.6)), spacing=length/steps;
  const x=new Float32Array(steps+1), z=new Float32Array(steps+1);
  for (let i=0,k=0;i<=steps;i++) {
    const s=i*spacing;
    while (k+2<d.length && d[k+1]<s) k++;
    const a=(s-d[k])/(d[k+1]-d[k]||1);
    x[i]=lerp(p[k][0],p[k+1][0],a); z[i]=-lerp(p[k][1],p[k+1][1],a);
  }
  return {road,x,z,spacing};
}

export function grade(roads: Road[], grid: Land, h: Float32Array, kind: Uint8Array,
                      ground: (x: number,z: number)=>number, packed: number) {
  const beds=roads.map(resample);
  const {x0,z0,cols,rows,cell}=grid;
  const nearest=new Uint8Array(h.length);
  const paths=beds.map(b=>{
    const y=Float32Array.from(b.x,(x,i)=>ground(x,b.z[i]));
    const span=b.road.kind==="piste" ? 10 : b.road.width!>7 ? 6 : b.road.kind==="trail" ? 5 : 3;
    const end=y.length-1, first=y[0], last=y[end];
    for(let i=0;i<3;i++) blur(y,span,true);
    if (b.road.kind==="summit") {
      const maxRise=.34*b.spacing;
      y[0]=first;
      for (let i=1;i<end;i++) y[i]=clamp(y[i],y[i-1],y[i-1]+maxRise);
      y[end]=last;
      for (let i=end-1;i>0;i--) y[i]=clamp(y[i],y[i+1]-maxRise,y[i+1]);
    }
    return {...b,y};
  });
  let highway=false;
  for(const {road,x,z,y} of paths.sort((a,b)=>a.road.width!-b.road.width!)) {
    // At a junction the through road determines the elevation of the approach.
    if (!highway && road.width!>=7) { nearest.fill(0); highway=true; }
    const half=road.width!*.5, reach=half+ (road.kind==="piste" ? 14 : half+7);
    const ungraded=isClimb(road) ? new Map<number,number>() : undefined;
    for(let k=1;k<x.length;k++) {
      const ax=x[k-1], az=z[k-1], dx=x[k]-ax,dz=z[k]-az, length2=dx*dx+dz*dz;
      if (length2<.00001) continue;
      const i0=Math.max(0,Math.floor((ax+Math.min(0,dx)-reach-x0)/cell));
      const j0=Math.max(0,Math.floor((az+Math.min(0,dz)-reach-z0)/cell));
      const i1=Math.min(cols-1,Math.floor((ax+Math.max(0,dx)+reach-x0)/cell));
      const j1=Math.min(rows-1,Math.floor((az+Math.max(0,dz)+reach-z0)/cell));
      for(let j=j0;j<=j1;j++) for(let i=i0;i<=i1;i++) {
        const px=x0+(i+.5)*cell-ax, pz=z0+(j+.5)*cell-az;
        const at=clamp((px*dx+pz*dz)/length2,0,1), d=Math.sqrt((px-at*dx)**2+(pz-at*dz)**2);
        if(d>reach) continue;
        const o=j*cols+i, weight=Math.round(255*(1-d/reach));
        if (nearest[o]>weight) continue;
        nearest[o]=weight;
        const top=lerp(y[k-1],y[k],at);
        const original=ungraded?.get(o) ?? h[o];
        ungraded?.set(o,original);
        const edge=ungraded ? smooth(cell*.5,cell*4,d) : smooth(half+1.4,reach,d);
        h[o]=lerp(top,original,edge);
        if (d<=half+cell*.52) kind[o]=128+packed;
      }
    }
  }
  return beds;
}
