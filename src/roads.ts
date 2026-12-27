import * as THREE from "three";
import { outdoor } from "./light";
import { CRATER, height, type World } from "./world";

const packedSnow = `{
  if(int(texelFetch(tLand,ivec2((vOut.xz-field.xy)/landCell),0).r*255.+.5)==${CRATER}) discard;
  float halfWidth=abs(vHook.z), across=abs(vHook.x), edge=halfWidth-across, m=vHook.y;
  float near=1.-smoothstep(26.,135.,distance(vOut,cameraPosition));
  float grit=h21(floor(vOut.xz*1.25)), drift=h21(floor(vec2(vHook.x*1.25,m*.24)));
  float wind=smoothstep(.25,1.,drift)*near;
  vec3 fresh=vec3(.80,.87,.96)*(.965+.035*grit);
  vec3 packedSnow=vec3(.33,.41,.53)*(.9+.08*drift+.04*grit);
  if(vHook.z<0.){
    float cord=near*(1.-smoothstep(.04,.33,abs(fract(vHook.x*4.)-.5)));
    packedSnow=vec3(.69,.80,.94)*(.98-.09*cord+.02*grit);
    packedSnow=mix(packedSnow,vec3(.29,.61,.86),.46*(1.-smoothstep(.06,.16,abs(edge-.65))));
  } else if(halfWidth<1.9){
    float ski=1.-smoothstep(.035,.14,abs(across-.65));
    float tread=(1.-smoothstep(.24,.32,across))*(.48+.52*step(.5,fract(m*3.)));
    packedSnow=vec3(.47,.59,.73)*(.99-.36*ski-.26*tread*near+.03*drift);
  } else {
    float axle=halfWidth>3.9 ? abs(across-halfWidth*.48) : across;
    float rut=1.-smoothstep(.08,.28,abs(axle-.84));
    float tread=near*step(.53,fract(m*3.5+abs(axle-.84)*2.));
    packedSnow*=1.-rut*(.22+.075*tread)+.075*wind;
    if(halfWidth>3.9){
      float dash=(1.-smoothstep(.06,.12,across))*step(.51,fract(m/10.));
      packedSnow=mix(packedSnow,vec3(.94,.51,.09),dash*(.86-.37*drift));
      packedSnow=mix(packedSnow,fresh,.6*(1.-smoothstep(.055,.12,abs(edge-.54))));
    }
  }
  diffuseColor.rgb=mix(fresh,packedSnow,smoothstep(.03,.40+.18*wind,edge));
  roughnessFactor=.50;
}`;

interface Patch { position:number[]; lane:number[]; index:number[] }

/** Share cross-sections within a tile. A turn still meets the previous tile exactly at the seam. */
export function roads(w:World) {
  const group=new THREE.Group(), tiles=new Map<number,Patch>();
  const material=outdoor(new THREE.MeshStandardMaterial({side:THREE.DoubleSide,polygonOffset:true,
    polygonOffsetFactor:-1,polygonOffsetUnits:-1}),0,{
    name:"winterRoad",attribute:"attribute vec3 lane;",
    vertex:"vHook=lane; transformed.y+=min(.28,distance(position,cameraPosition)*.0012);",color:packedSnow,
  });
  for (const {road,x,z,spacing} of w.beds) {
    const n=x.length, half=road.width!*.5, piste=road.kind==="piste", count=piste ? 12 : 6;
    const row=(p:Patch,i:number)=>{
      const a=Math.max(0,i-1), b=Math.min(n-1,i+1);
      const dx=x[b]-x[a], dz=z[b]-z[a], len=Math.hypot(dx,dz)||1;
      for (let j=0;j<=count;j++) {
        const outer=j===0 || j===count, shoulder=j===1 || j===count-1;
        const side=outer ? (j===0 ? -1 : 1)*(half+w.cell) : (2*(j-1)/(count-2)-1)*half;
        const px=x[i]-dz/len*side, pz=z[i]+dx/len*side;
        const bank=outer ? -.13 : shoulder ? (piste ? .05 : .18) : 0;
        p.position.push(px,height(w,px,pz)+.045+bank+half*.003,pz);
        p.lane.push(side,i*spacing,piste ? -half : half);
      }
    };
    let previous:Patch|undefined;
    for (let i=1;i<n;i++) {
      const key=Math.floor(x[i]/1250)*100+Math.floor(z[i]/1250);
      let p=tiles.get(key);
      if (!p) { p={position:[],lane:[],index:[]}; tiles.set(key,p); }
      if (previous!==p) row(p,i-1);
      const start=p.position.length/3-count-1;
      row(p,i);
      for (let j=0;j<count;j++) {
        const a=start+j,b=a+count+1;
        p.index.push(a,b,a+1,a+1,b,b+1);
      }
      previous=p;
    }
  }
  for (const p of tiles.values()) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(p.position,3));
    geo.setAttribute("lane",new THREE.Float32BufferAttribute(p.lane,3));
    geo.setIndex(p.index);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,material);
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  return group;
}
