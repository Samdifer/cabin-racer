import { expect, test, setDefaultTimeout } from "bun:test";
import { buildWorld, edge, height, ICE, kindAt, ROAD, wall } from "../src/world";
import { landmarks, realistic, roadLine, type Route } from "../src/real";
import { gateHalf, layTrack, STEP } from "../src/track";
import { DT, idle, makeSled, Sim } from "../src/sim";
import { Cabin } from "../src/cabin";
import { Kit } from "../src/kit";
import { layRings } from "../src/course";
import { refereeSpot, Tom } from "../src/tom";
import { Fx } from "../src/fx";
import { Rig } from "../src/rig";
import { around, clearTrees } from "../src/spots";
import { GROVES, outing } from "../src/outing";
import { CORNER, HANG, TreeHunt, type Who } from "../src/tree";
import { Calves } from "../src/extras";
import { STARTERS } from "../src/rider";
import { Walker } from "../src/walk";
import { Chairlifts, parkRails } from "../src/chairlift";
import { PARK, ParkRun, dropIn } from "../src/downhill";
import { CREST, JOINS, LAKE_TRAIL, LEAVES, onCrest, overDam, SPAN } from "../src/crest";
import { dam } from "../src/dam";
import routes from "../src/routes.json";
import { trails } from "../src/trails";
import { lerp } from "../src/util";

setDefaultTimeout(60000);
const raw = Bun.gunzipSync(await Bun.file(import.meta.dir+"/../src/real.bin").bytes());
const world = buildWorld(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer,realistic("circuit"));
function course(route: Route) {
  const level=realistic(route), track=layTrack(level);
  for (let i=0;i<track.n;i++) track.y[i]=height(world,track.x[i],track.z[i]);
  return {...world,level,track};
}

for (const name of ["road","trail","circuit"] as const) {
  test(name+" follows continuous graded ground between Bob’s and the correct finish",()=>{
    const w=course(name), t=w.track;
    let grade=0, clear=true;
    for (let i=0;i<t.n;i++) {
      const x=t.x[i],z=t.z[i];
      if (kindAt(w,x,z)!==ROAD || edge(w,x,z).past>0 || w.nearbyHouses(x,z).some(h=>wall(h,x,z,1.2))) clear=false;
      if (i) grade=Math.max(grade,Math.abs(t.y[i]-t.y[i-1])/STEP);
    }
    expect(clear).toBe(true);
    expect(grade).toBeLessThan(name==="trail" ? .3 : .2);
    expect(Math.hypot(t.x[0],t.z[0])).toBeLessThan(25);
    const last=t.gates.at(-1)!, [x,z]=name==="circuit" ? [0,0] : [3440,-1864];
    expect(Math.hypot(t.x[last]-x,t.z[last]-z)).toBeLessThan(26);
    if (name==="trail") expect(t.half[Math.floor(t.n/2)]*2).toBeCloseTo(3.1);
  });

  test(name+" rivals finish once, through every checkpoint in order",()=>{
    const w=course(name), t=w.track, sim=new Sim(w);
    const sleds=Array.from({length:3},(_,i)=>makeSled(i,{skill:.98+i*.005,lane:(i%3)*2-2}));
    sim.startRace(sleds,3);
    let finishes=0;
    const gates=[0,0,0];
    for(let i=0;i<t.length/(26*DT)&&sleds.some(s=>!s.done);i++) {
      sim.step([]);
      for (const e of sim.events) {
        if (e.name==="gate") expect(e.power).toBe(++gates[e.sled.id]+1);
        if (e.name==="finish") finishes++;
      }
      sim.events.length=0;
    }
    expect(finishes).toBe(sleds.length);
    expect(sim.laps).toBe(1);
    for(const s of sleds) {
      expect(s.passed).toBe(t.gates.length);
      expect(s.done).toBeGreaterThan(t.length/110);
      expect(s.best).toBe(s.done);
    }
  });
}

test("checkpoints on the circuit and the single-track are double-wide and twice as far apart; the road keeps its own",()=>{
  for (const [name,old,many,last] of [["circuit",175,61,21189],["trail",104,20,4062]] as const) {
    const t=layTrack(realistic(name)), g=t.gates;
    expect([g.length,g[0],g.at(-1)]).toEqual([many,34,last]);
    const stand=refereeSpot({...world,track:t}), start=g[0];
    const side=(stand.z-t.z[start])*t.tx[start]-(stand.x-t.x[start])*t.tz[start];
    expect(side).toBeGreaterThan(gateHalf(t,start)+stand.r+1.2);
    for (let i=1;i<g.length;i++) expect(Math.abs((g[i]-g[i-1])/old-2)).toBeLessThan(.04);
    for (const k of g) expect(gateHalf(t,k)).toBeCloseTo(2*(t.half[k]+1.6),6);
  }
  const t=layTrack(realistic("road")), g=t.gates;
  expect([g.length,g[0],g[1],g.at(-1)]).toEqual([36,34,162,6115]);
  for (let i=2;i<g.length-1;i++) expect(g[i]-g[i-1]).toBe(175);
  for (const k of g) expect(gateHalf(t,k)).toBeCloseTo(t.half[k]+1.6,6);
});

test.each(["circuit","trail"] as const)("%s: at riding speed every checkpoint counts just inside its beams and never just outside",name=>{
  const w=course(name), t=w.track, sim=new Sim(w), rows:string[]=[];
  for (let n=0;n<t.gates.length;n++) for (const human of [0,-1]) for (const edge of [-1,1]) for (const turn of [-.2,0,.2]) for (const gap of [-.1,.1]) {
    const k=t.gates[n], me=makeSled(0,{human}), side=edge*(gateHalf(t,k)+gap), yaw=Math.atan2(t.tx[k],-t.tz[k])+turn;
    sim.startRace([me],1); sim.phase="run"; sim.time=60; sim.events.length=0;
    sim.place(me,k-1,0); me.passed=n;
    const vx=Math.sin(yaw)*31, vz=-Math.cos(yaw)*31, x=t.x[k]-t.tz[k]*side, z=t.z[k]+t.tx[k]*side;
    let paid=0;
    for (let i=-12;i<=12;i++) {
      const at=(i+.4)*DT; Object.assign(me,{x:x+vx*(at-DT),z:z+vz*(at-DT)});
      const from={x:me.x,z:me.z}; me.x+=vx*DT; me.z+=vz*DT;
      sim["follow"](me,from.x,from.z);
    }
    for (const e of sim.events) if (e.name==="gate"&&!e.wide) paid++;
    const hit=gap<0;
    if (me.passed!==n+Number(hit) || paid!==Number(hit&&n>0) || me.score!==100*paid || !!me.done!==(hit&&n===t.gates.length-1)) rows.push(`${n} human ${human} side ${side.toFixed(1)} turn ${turn}: passed ${me.passed}, paid ${paid}`);
  }
  expect(rows).toEqual([]);
});

test("pulling up just short of a wide finish does not count, but a shove across the line does",()=>{
  const w=course("trail"), t=w.track, sim=new Sim(w), me=makeSled(0,{human:0}), other=makeSled(1,{human:1});
  sim.startRace([me,other],1); sim.phase="run"; sim.time=100;
  const k=t.gates.at(-1)!;
  for(const sled of [me,other]) {
    sim.place(sled,k-1,0); sled.passed=t.gates.length-1;
    const back=sled===me ? .32 : 5;
    Object.assign(sled,{x:t.x[k]-t.tx[k]*back,z:t.z[k]-t.tz[k]*back,vx:t.tx[k]*24,vz:t.tz[k]*24});
  }
  sim.step([idle(),idle()]);
  expect(me.done).toBe(0);
  other.x=me.x-t.tx[k]*2; other.z=me.z-t.tz[k]*2;
  me.vx=me.vz=other.vx=other.vz=0;
  for(let i=0;i<3;i++) sim.step([idle(),idle()]);
  expect(me.done).toBeGreaterThan(0);
  expect(me.score).toBe(100);
});

test("Tom digs a buried rider out just short of the beam, then the rider earns the checkpoint once",async()=>{
  const raw=Bun.gunzipSync(await Bun.file(import.meta.dir+"/../assets/cabin.bin").bytes());
  const kit=new Kit(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer);
  const w=course("trail"), t=w.track, k=t.gates[3], sim=new Sim(w), s=makeSled(0,{human:0});
  const tom=new Tom(w,kit,sim), fx=new Fx(w), rig=new Rig(s,kit,w,STARTERS[0].look,STARTERS[0].trim);
  sim.startRace([s],1); sim.phase="run"; sim.time=60; sim.place(s,k-1,0); s.passed=3;
  s.x=t.x[k]-t.tx[k]; s.z=t.z[k]-t.tz[k]; s.surface="snow";
  expect(sim.bury(s)).toBe(true);
  expect(tom.call({sled:s,rig})).toBe(true);
  for(let n=0;n<12*60&&s.buried;n++) tom.update(1/60,1,n/60,fx);
  expect(s.buried).toBe(false);
  expect((s.x-t.x[k])*t.tx[k]+(s.z-t.z[k])*t.tz[k]).toBeLessThan(0);
  expect(s.passed).toBe(3);
  for(let n=0;n<60;n++) sim.step([{...idle(),throttle:1}]);
  expect(s.passed).toBe(4);
  expect(sim.events.filter(e=>e.name==="gate")).toHaveLength(1);
});

test("riding on past a missed double-wide checkpoint pays nothing, and Tom's tow ends before it",()=>{
  const w=course("trail"), t=w.track, sim=new Sim(w), me=makeSled(0,{human:0}), k=t.gates[3];
  sim.startRace([me],1); sim.phase="run"; sim.place(me,k-6,0); me.passed=3;
  for (let i=k-6;i<t.gates[5]&&me.away<2;i++) {
    const side=i<k+12 ? gateHalf(t,k)+1 : 0;
    Object.assign(me,{x:t.x[i]-t.tz[i]*side,z:t.z[i]+t.tx[i]*side,vx:0,vz:0}); me.y=height(w,me.x,me.z);
    for (let n=0;n<4;n++) sim.step([idle()]);
  }
  expect(me.away).toBeGreaterThanOrEqual(2); expect(me.passed).toBe(3); expect(me.score).toBe(0);
  sim.toTrail(me); expect(me.along).toBeLessThan(k*STEP);
});

test("The Quay continues past the fork to the east house and barn", () => {
  const quay = world.roads.find(r => r.name === "The Quay")!;
  expect(quay.line.at(-1)).toEqual([453, -90]);
  for (const [x, n] of quay.line) expect(kindAt(world, x, -n)).toBe(ROAD);
  const at = (x: number, north: number) => world.nearbyHouses(x, -north).find(h => wall(h, x, -north, 0));
  expect(at(475, -39)?.home?.kind).toBe("cross");
  expect(at(510, -108)?.home?.kind).toBe("barn");
  expect(at(-289, -338)?.roof).toBe(0x28787a);
  expect(at(-1867, -1)?.home?.kind).toBe("cross");
  expect(at(719, -4005)?.home?.kind).toBe("cabin");
  expect(at(3469, -7879)?.home?.kind).toBe("barn");
});

test("the new houses have level foundations, clear doors and no trees through the walls", () => {
  const homes = world.houses.filter(h => h.home);
  expect(homes).toHaveLength(165);
  const issues: string[] = [];
  for (const h of homes) {
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw), where = h.x + ", " + -h.z;
    for (const i of around(world, h.x, h.z, Math.hypot(h.w, h.d) / 2 + 3))
      if (wall(h, world.trees.x[i], world.trees.z[i], 1.5)) issues.push("tree at " + where);
    for (let i = 0; i <= 20; i++) for (let j = 0; j <= 20; j++) {
      const u = h.w * (i / 20 - 0.5), v = h.d * (j / 20 - 0.5);
      const x = h.x + c * u + s * v, z = h.z - s * u + c * v;
      if (Math.abs(height(world, x, z) - h.y) > 0.25) issues.push("foundation at " + where);
    }
    const x = h.x - c * h.w / 5 + s * (h.d / 2 + 1.1), z = h.z + s * h.w / 5 + c * (h.d / 2 + 1.1);
    if (Math.abs(height(world, x, z) - h.y) > 0.3 || world.nearbyHouses(x, z).some(o => wall(o, x, z, 0.6))) issues.push("entry at " + where);
  }
  expect(issues).toEqual([]);
});

test("a sled fits between the buildings along each mapped road",()=>{
  expect(world.houses.filter(h => !h.home)).toHaveLength(585);
  const blocked:string[]=[];
  for (const {road,x,z} of world.beds) {
    if (road.kind!=="road") continue;
    const radius=1.2, side=road.width!*.5-radius, end=x.length-1;
    const garage=(h:typeof world.houses[number])=>wall(h,x[0],z[0],radius) || wall(h,x[end],z[end],radius);
    for (let i=1;i<=end;i++) {
      const dx=x[i]-x[i-1], dz=z[i]-z[i-1], len=Math.hypot(dx,dz)||1;
      for (let k=0;k<4;k++) {
        const cx=x[i-1]+dx*k/4, cz=z[i-1]+dz*k/4;
        const open=(offset:number)=>{
          const px=cx-dz/len*offset, pz=cz+dx/len*offset;
          return !world.nearbyHouses(px,pz).some(h=>wall(h,px,pz,radius) && !garage(h));
        };
        if (!open(0) && !open(-side) && !open(side)) blocked.push(`${cx.toFixed(1)}, ${cz.toFixed(1)}`);
      }
    }
  }
  expect(blocked).toEqual([]);
});

test("the shared driveway cannot finish the circuit early, and a tow cannot skip a missed wicket",()=>{
  const w=course("circuit"), t=w.track, sim=new Sim(w), me=makeSled(0,{human:0});
  sim.startRace([me],1);
  sim.phase="run";
  sim.place(me,t.gates[0],12); sim.step([idle()]);
  expect(me.done).toBe(0); expect(me.passed).toBe(0);
  sim.hazards.push({along:t.gates[0]*STEP,side:0,r:6});
  sim.toTrail(me);
  expect(me.along).toBeLessThan(t.gates[0]*STEP-9);
  expect(me.score).toBe(0);
  sim.hazards.length=0;
  for (let i=0;i<240;i++) sim.step([{...idle(),throttle:1}]);
  expect(me.passed).toBe(1); expect(me.done).toBe(0);
  sim.place(me,t.gates[0],0); sim.step([idle()]);
  expect(me.score).toBe(0);
});

test("a sled grips at every speed until Drift is held in a turn, and then people slide less than rivals",()=>{
  const w=course("road"), sim=new Sim(w), me=makeSled(0,{human:0}), rival=makeSled(1);
  sim.startRide([me,rival]);
  const go=(s:typeof me,v:number,steer:number,drift:boolean)=>{
    sim.place(s,150,0); s.turn=0;
    const c=Math.cos(s.yaw),n=Math.sin(s.yaw), input={...idle(),steer,drift};
    s.vx=n*v+c*4; s.vz=-c*v+n*4;
    if (s.human<0) sim.autopilot=()=>input;
    for (const o of sim.sleds) o.parked=o!==s;
    sim.step(s.human<0 ? [] : [input]);
    return {grip:-Math.log((s.vx*c+s.vz*n)/4)/DT/6.2, turn:s.turn};
  };
  for (const v of [12,20,32,50]) expect(go(me,v,.5,false).grip).toBeCloseTo(1,3);
  for (const v of [18,20,32,50]) expect(go(me,v,.5,true).grip).toBeCloseTo(.6,3);
  expect(go(me,16,.5,true).grip).toBeCloseTo(1,3);
  expect(go(me,32,.1,true).grip).toBeCloseTo(1,3);
  expect(go(me,32,.5,true).turn).toBeCloseTo(go(me,32,.5,false).turn,9);
  expect(go(rival,32,.5,false).grip).toBeCloseTo(1,3);
  expect(go(rival,32,.5,true).grip).toBeCloseTo(.3,3);
  expect(go(rival,32,.5,true).turn/go(rival,32,.5,false).turn).toBeCloseTo(1.55,6);
});

test("driveway grading leaves the bottom step reachable across its full width",async()=>{
  const raw=Bun.gunzipSync(await Bun.file(import.meta.dir+"/../assets/cabin.bin").bytes());
  const cabin=new Cabin(new Kit(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer),world.cabinY);
  for (const off of [-1,0,1]) {
    const p=new Walker(world,cabin,[],STARTERS[0].look);
    p.put(-17,Cabin.STAIRS.z+off,Math.PI/2);
    for (let k=0;k<5/DT&&!p.indoors;k++) {
      if (p.x>Cabin.STAIRS.x+off) p.face(Math.PI);
      p.step({...idle(),throttle:1},DT);
      cabin.greet([p]); cabin.update(DT,k*DT,0);
    }
    expect(p.indoors).toBe(true);
  }
});
test("Forest Road 42 connects the cabin to both Sand Mountain climbs on the live survey",()=>{
  const points = (name:string) => {
    const b=world.beds.find(b=>b.road.name===name)!;
    return Array.from(b.x,(x,i)=>({x,z:b.z[i]}));
  };
  const distance=(a:{x:number,z:number},b:{x:number,z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
  const closest=(line:{x:number,z:number}[],at:{x:number,z:number})=>line.reduce((best,p,i)=>distance(p,at)<distance(line[best],at)?i:best,0);
  const access=points("US Forest Service Road 42").reverse(), county=points("County roads 62 and 129");
  const approach=[...points("Bob and Dody’s"),...county.slice(0,closest(county,access[0])+1),...access,...points("Meaden Peak Road").reverse(),...points("Mill Creek")];
  const climb=points("Sand Mountain"), bowl=points("Aspen Bowl");
  for(const path of [[...approach,...climb],[...approach,...bowl,...climb.slice(closest(climb,bowl.at(-1)!))]]) {
    let length=0, grade=0, gap=0, margin=Infinity;
    const blocked=[];
    for(let i=1;i<path.length;i++) {
      const a=path[i-1], b=path[i], {x,z}=b, d=distance(a,b);
      length+=d; gap=Math.max(gap,d); margin=Math.min(margin,-edge(world,x,z).past);
      if(d>.05) grade=Math.max(grade,Math.abs(height(world,x,z)-height(world,a.x,a.z))/d);
      if(kindAt(world,x,z)!==ROAD || around(world,x,z,2.2).length || world.nearbyHouses(x,z).some(h=>wall(h,x,z,1.4))) blocked.push(b);
    }
    expect(length).toBeGreaterThan(9500);
    expect(blocked).toEqual([]);
    expect(gap).toBeLessThan(5);
    expect(margin).toBeGreaterThan(95);
    expect(grade).toBeLessThan(.36);
    expect(distance(path.at(-1)!,{x:-5945,z:3355})).toBeLessThan(10);
  }
  expect(height(world,-5945,3355)).toBeGreaterThan(855);
  expect(world.x0+world.cell*world.cols).toBeCloseTo(6158.4);
  expect(around(world,-3772,291,250).length).toBeGreaterThan(40);
});

test("both ends of Forest Road 480 feed Road 42, with clear branches to the quarry and the summit",()=>{
  const line=(ref:string)=>trails.find(t=>t.ref===ref && t.kind!=="winter")!.line;
  const loop=line("480.1"), access=line("42.1"), spur=line("480.1A"), path=line("1175.1"), quarry=line("480.1B");
  expect(access).toContainEqual(loop[0]);
  expect(access).toContainEqual(loop.at(-1)!);
  expect(loop).toContainEqual(quarry.at(-1)!);
  expect(loop).toContainEqual(spur.at(-1)!);
  expect(spur[0]).toEqual(path[0]);
  for (const road of [loop,spur,path,quarry]) {
    for (let i=1;i<road.length;i++) {
      const [x,n]=road[i-1], dx=road[i][0]-x, dn=road[i][1]-n;
      const steps=Math.ceil(Math.hypot(dx,dn)/2);
      for (let j=0;j<=steps;j++) {
        const a=x+dx*j/steps, b=-n-dn*j/steps;
        expect(edge(world,a,b).past).toBeLessThan(0);
        expect(kindAt(world,a,b)).toBe(ROAD);
        expect(around(world,a,b,4)).toHaveLength(0);
      }
    }
  }
});

test("Trail 1175 keeps the USGS survey's steepest 20 m near the marked climb",()=>{
  const surveyPeak=28.347, surveyDistance=948.25;
  const line=trails.find(t=>t.ref==="1175.1")!.line, y:number[]=[];
  let next=0, run=0;
  for (let i=1;i<line.length;i++) {
    const [x,n]=line[i-1], [bx,bn]=line[i], d=Math.hypot(bx-x,bn-n);
    for (;next<=run+d;next++) y.push(height(world,lerp(x,bx,(next-run)/d),-lerp(n,bn,(next-run)/d)));
    run+=d;
  }
  const pitch=y.slice(20).map((h,i)=>Math.atan(Math.abs(h-y[i])/20)*180/Math.PI), peak=Math.max(...pitch);
  expect(Math.abs(peak-surveyPeak)).toBeLessThan(2.6);
  expect(Math.abs(pitch.indexOf(peak)+10-surveyDistance)).toBeLessThan(5);
});

test("both Sand Mountain summits keep their relief above the lake and the flanks carry varied stands",()=>{
  expect(height(world,-6877,2399)).toBeWithin(861,865);
  expect(height(world,-5945,3355)).toBeWithin(855,860);
  expect(height(world,-6877,2399)-height(world,-6855,2399)).toBeGreaterThan(8);
  const t=world.trees;
  let aspens=0, firs=0, broad=0, slim=0;
  for(let k=0;k<t.n;k++) {
    if(!t.size[k] || Math.hypot(t.x[k]+5945,t.z[k]-3355)>2000) continue;
    if(t.kind[k]) aspens++; else firs++;
    if(t.width![k]>1.4) broad++;
    if(t.width![k]<.8) slim++;
  }
  expect(aspens).toBeGreaterThan(3000);
  expect(firs).toBeGreaterThan(25000);
  expect(slim).toBeGreaterThan(1000);
  expect(broad).toBeGreaterThan(1000);
});

test("the valley includes aspens over 22 m and conifers under 5 m",()=>{
  const t=world.trees;
  let tallAspens=0, shortConifers=0;
  for(let k=0;k<t.n;k++) {
    if(t.size[k]<=0) continue;
    if(t.kind[k] && t.size[k]*8.5>22) tallAspens++;
    if(!t.kind[k] && t.size[k]*12<5) shortConifers++;
  }
  expect(tallAspens).toBeGreaterThan(1000);
  expect(shortConifers).toBeGreaterThan(100);
});

function hahnsPeak() {
  let peak=0;
  for(let j=0;j<70;j++) for(let i=0;i<70;i++) peak=Math.max(peak,height(world,3881+i,-6450+j));
  return peak;
}

test("the highest moose is on Sand Mountain North and the lookout road still reaches Hahns Peak",()=>{
  const calves=new Calves(world,undefined);
  for (const c of calves.spots) expect(calves.take(c.x,c.y,c.z)?.what).toBe(c.what);
  const peak=calves.spots.find(s=>s.what==="Highest summit")!;
  expect(Math.hypot(peak.x+6877,peak.z-2399)).toBeLessThan(25);
  expect(height(world,peak.x,peak.z)).toBeGreaterThan(height(world,-5945,3355));
  expect(around(world,peak.x,peak.z,4)).toHaveLength(0);
  const {x,z,spacing}=world.beds.find(b=>b.road.kind==="summit")!;
  expect(hahnsPeak()).toBeGreaterThan(845);
  expect(Math.hypot(x.at(-1)!-3916,z.at(-1)!+6415)).toBeLessThan(30);
  let max=0;
  for (let i=1;i<x.length;i++) max=Math.max(max,Math.abs(height(world,x[i],z[i])-height(world,x[i-1],z[i-1]))/spacing);
  expect(max).toBeLessThan(.5);
  expect(height(world,x.at(-1)!,z.at(-1)!)).toBeGreaterThan(hahnsPeak()-8);
});

const lifts = new Chairlifts(world);
test("each lift collects a pair, carries them clear of the slope and unloads them above it",()=>{
  for (let lift=0; lift<2; lift++) {
    const {chair,start,end}=lifts.board(lift,35.3);
    expect(start-35.3).toBeGreaterThanOrEqual(0);
    expect(start-35.3).toBeLessThan(4);
    const base=lifts.seat(lift,chair,start), top=lifts.seat(lift,chair,end);
    expect(lifts.near(base.x,base.z)).toBe(lift);
    expect(top.y-base.y).toBeGreaterThan(250);
    let gap=Infinity;
    for(let t=start;t<end;t+=.25) {
      const a=lifts.seat(lift,chair,t,-1), b=lifts.seat(lift,chair,t,1);
      expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeCloseTo(1.68);
      gap=Math.min(gap,a.y-height(world,a.x,a.z),b.y-height(world,b.x,b.z));
    }
    expect(gap).toBeGreaterThan(.25);
    const out=lifts.exit(lift);
    expect(lifts.solids.some(p=>Math.hypot(p.x-out.x,p.z-out.z)<p.r+.5)).toBe(false);
    expect(Math.hypot(top.x-out.x,top.z-out.z)).toBeLessThan(18);
  }
  expect(lifts.near(0,0)).toBeNull();
});

const skierAt = (x:number,z:number,yaw:number) => {
  const skier = new Walker(world,{y:world.cabinY} as Cabin,lifts.solids,STARTERS[0].look);
  skier.put(x,z,yaw); skier.ski(true);
  return skier;
};

test("both boxes and both narrow rails pay for a completed slide just once",()=>{
  const rails = parkRails(world);
  expect(rails.length).toBe(4);
  for (const r of rails) {
    const w=skierAt(r.x-4*r.fx,r.z-4*r.fz,Math.atan2(r.fx,-r.fz));
    w.vx=r.fx*15; w.vz=r.fz*15;
    const tricks=[];
    let contact=0;
    for (let i=0;i<3/DT;i++) {
      w.step(idle(),DT);
      if (w.sliding) contact++;
      if (w.trick) { tricks.push(w.trick); w.trick=null; }
    }
    expect(contact*DT).toBeGreaterThan(.8);
    expect(tricks.map(t=>t.name)).toEqual([r.name]);
    expect(tricks[0].points).toBeGreaterThan(250);
    expect(w.down).toBe(0);
  }
});
test("an early jump leaves a rail without credit",()=>{
  const r=parkRails(world)[0], w=skierAt(r.x,r.z,Math.atan2(r.fx,-r.fz));
  w.vx=r.fx*15; w.vz=r.fz*15;
  w.step(idle(),DT);
  expect(w.sliding).toBeTruthy();
  w.step({...idle(),drift:true},DT);
  expect(w.sliding).toBe("");
  expect(w.flying).toBe(true); expect(w.trick).toBeNull();
});

test("a park time requires skiing the whole route and finishes once",()=>{
  const run=new ParkRun();
  const rider={...dropIn,speed:0,skis:true};
  run.step(rider,0,1000); expect(run.target).toBeNull();
  rider.speed=5; run.step(rider,1,1000);
  const finish = {x:3340,z:-3201,speed:5,skis:true};
  expect(run.step(finish,3,1200)).toBeUndefined();
  expect(run.target).toBeNull();
  run.step(rider,10,1100);
  let t=10, done;
  while(run.target && t<110) {
    t+=10; done=run.step({...rider,...run.target},t,1450);
  }
  expect(done).toEqual({route:PARK,points:350,time:t-10});
  expect(run.step(finish,t+1,1450)).toBeUndefined();
  run.step(rider,t+2,1450); run.step({...rider,skis:false},t+3,1450);
  expect(run.target).toBeNull();
});

test("each marked kicker launches a tucked skier into a clean landing",()=>{
  for (const {at:[x,n],face} of world.level.hills) {
    const a=face*Math.PI/180, fx=Math.sin(a), fz=-Math.cos(a);
    const p=skierAt(x-32*fx,-n-32*fz,a); p.vx=20*fx; p.vz=20*fz;
    let air=0, gap=0;
    for (let k=0;k<4/DT;k++) {
      p.step({...idle(),boost:true},DT);
      if (p.flying) air+=DT;
      gap=Math.max(gap,p.y-height(world,p.x,p.z));
    }
    expect(air).toBeGreaterThan(.7);
    expect(gap).toBeGreaterThan(3);
    expect(p.down).toBe(0);
  }
});

test("the summit flight goes from the lake to the lookout and back clear of terrain, trees and lifts",()=>{
  const w=course("circuit"), flight=layRings(w), {rings}=flight;
  expect(rings.some(r=>Math.hypot(r.x-3916,r.z+6415)<20 && r.y>hahnsPeak()+10)).toBe(true);
  expect(rings.some(r=>r.y<16)).toBe(true);
  expect(rings.at(-1)!.kind).toBe("finish");
  expect(Math.hypot(rings.at(-1)!.x,rings.at(-1)!.z)).toBeLessThan(180);
  for (const r of rings) {
    for (const t of [-40,-20,0]) for (const sway of r.kind === "swing" ? [-20,0,20] : [0]) {
      const x=r.x-r.nz*sway+r.nx*t, z=r.z+r.nx*sway+r.nz*t, y=r.y+r.ny*t-6;
      expect(y).toBeGreaterThan(height(w,x,z));
      for (const k of around(w,x,z,9)) expect(y).toBeGreaterThan(w.trees.y[k]+w.trees.size[k]*12);
    }
  }
  const sim=new Sim(w);
  sim.solids.push(...lifts.solids);
  const pilots=Array.from({length:6},(_,i)=>makeSled(i,{skill:[.88,.96,1.02][i%3],lane:(i*5)%7-3}));
  sim.startRace(pilots,1,flight);
  let passes=0;
  for(let j=0;j<340/DT && pilots.some(p=>!p.done);j++) {
    sim.step([]);
    let wrecks=0, helmetHits=0;
    for(const e of sim.events) {
      if(e.name==="wreck") { expect(e.blast).toBeFalsy(); wrecks++; }
      if(e.name==="takedown" && e.sled.power.gold>0) helmetHits++;
      if(e.name==="gate") passes++;
    }
    if(wrecks || helmetHits) expect(wrecks).toBe(helmetHits);
    sim.events.length=0;
  }
  expect(passes).toBe(rings.length*pilots.length);
  for(const p of pilots) expect(p.done).toBeGreaterThan(200);
});

const lakeRoads=world.roads.filter(r=>r.name===LAKE_TRAIL), lakeBed=world.beds.find(b=>b.road.name===LAKE_TRAIL)!;
const offAxis=(x:number,z:number)=>{const [[a,b],[c,d]]=CREST;return Math.abs((x-a)*(d-b)-(-z-b)*(c-a))/SPAN;};

test("the straight way between summit rings stays above the surveyed treetops",()=>{
  const w=world;
  const {rings}=layRings(w), hit=new Set<number>();
  for (let i=1;i<rings.length;i++) {
    const a=rings[i-1], b=rings[i], steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/2);
    for (let j=0;j<=steps;j++) {
      const f=j/steps, x=a.x+(b.x-a.x)*f, z=a.z+(b.z-a.z)*f, y=a.y+(b.y-a.y)*f-6;
      for (const k of around(w,x,z,12)) if (w.trees.y[k]+w.trees.size[k]*12>=y) hit.add(i);
    }
  }
  expect([...hit]).toEqual([]);
});

test("the lake trail and its race both run along the top of the dam, and no copy is left on the ice",()=>{
  expect(lakeRoads).toHaveLength(1);
  const t=course("trail").track;
  for (const bed of [lakeBed,t]) {
    let on=0;
    for (let i=0;i<bed.x.length;i++) {
      const n=-bed.z[i]; if (n<411||n>742||bed.x[i]<2300||bed.x[i]>2700) continue;
      on++; expect(offAxis(bed.x[i],bed.z[i])).toBeLessThan(.5);
      expect(height(world,bed.x[i],bed.z[i])).toBeGreaterThan(3.8); expect(height(world,bed.x[i],bed.z[i])).toBeLessThan(4.6);
    }
    expect(on).toBeGreaterThan(80);
  }
  const between=(p:readonly number[])=>p[1]>LEAVES[1]+1&&p[1]<JOINS[1]-1&&p[0]>LEAVES[0]&&p[0]<2700;
  for (const line of [lakeRoads[0].line,roadLine("trail")]) {
    expect(line.some(between)).toBe(true);
    for (const [x,n] of line.filter(between)) expect(kindAt(world,x,-n)).not.toBe(ICE);
  }
});

test("the way over the dam is flat across, gently graded and joins the surveyed trail without a kink",()=>{
  const t=course("trail").track;
  for (let s=60;s<SPAN-34;s+=2) {
    const [x,n]=onCrest(s,0), y=height(world,x,-n);
    for (const side of [-3,-1,1,3]) { const [u,m]=onCrest(s,side); if (Math.abs(side)===1) expect(kindAt(world,u,-m)).toBe(ROAD); expect(Math.abs(height(world,u,-m)-y)).toBeLessThan(.3); }
  }
  let grade=0, turn=0;
  for (let i=1;i<t.n-1;i++) {
    const n=-t.z[i]; if (t.x[i]<LEAVES[0]-10||t.x[i]>2600||n<LEAVES[1]-10||n>JOINS[1]+10) continue;
    grade=Math.max(grade,Math.abs(t.y[i]-t.y[i-1])/STEP);
    turn=Math.max(turn,Math.acos(Math.min(1,t.tx[i]*t.tx[i-1]+t.tz[i]*t.tz[i-1]))/STEP);
  }
  expect(grade).toBeLessThan(.12); expect(turn).toBeLessThan(1/11);
});

test("the dam holds the lake on one side and drops to Willow Creek on the other",()=>{
  for (let s=280;s<380;s+=5) {
    const [lx,ln]=onCrest(s,-38), [cx,cn]=onCrest(s,88);
    expect(kindAt(world,lx,-ln)).toBe(ICE); expect(height(world,cx,-cn)).toBeLessThan(-15);
  }
});

test("laying the trail over the dam changes neither the survey nor a second world",()=>{
  const before=JSON.stringify(routes.trail), first=roadLine("trail");
  expect(roadLine("trail")).toEqual(first); expect(JSON.stringify(routes.trail)).toBe(before);
  expect(routes.trail.some(([x,n])=>n>450&&n<700&&x>2300&&x<2440)).toBe(true);
  const again=buildWorld(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer,realistic("circuit"));
  expect(JSON.stringify(again.roads)===JSON.stringify(world.roads)).toBe(true);
  for (let s=0;s<=SPAN;s+=3) for (const side of [-9,-5,0,5,9]) { const [x,n]=onCrest(s,side); expect(height(again,x,-n)).toBe(height(world,x,-n)); }
  expect(()=>overDam([[0,0],[1,1]])).toThrow("dam");
  expect(realistic("road").loop).toEqual(routes.road as [number,number][]); expect(realistic("circuit").loop).toEqual(routes.circuit as [number,number][]);
});

test("nothing solid at the dam stands in the trail, the spur job or a mapped road",()=>{
  Object.defineProperty(globalThis,"document",{configurable:true,value:{createElement:()=>({getContext:()=>null})}});
  const {solids,group}=(()=>{ try { return dam(world); } finally { Reflect.deleteProperty(globalThis,"document"); } })();
  const parts:string[]=[]; group.traverse(o=>{ if ("geometry" in o) parts.push(o.name); });
  expect(parts.length).toBeLessThan(6); expect(solids.length).toBeGreaterThan(5);
  const spur=[[2494,567],[2509,564],[2523,558],[2535,553],[2562,541],[2587,531],[2603,523],[2617,516],[2631,510]];
  for (const c of solids) {
    for (const b of world.beds) for (let i=0;i<b.x.length;i++) expect(Math.hypot(b.x[i]-c.x,b.z[i]-c.z)-c.r).toBeGreaterThan(b.road.width!/2+2.2);
    for (let i=1;i<spur.length;i++) for (let k=0;k<=1;k+=.1) expect(Math.hypot(spur[i-1][0]+(spur[i][0]-spur[i-1][0])*k-c.x,spur[i-1][1]+(spur[i][1]-spur[i-1][1])*k+c.z)-c.r).toBeGreaterThan(6);
  }
  const {trees}=world;
  for (let k=0;k<trees.n;k++) if (-trees.z[k]>CREST[0][1]&&-trees.z[k]<CREST[1][1]) expect(offAxis(trees.x[k],trees.z[k])).toBeGreaterThan(20);
});

test("the map names the dam beside its crossing",()=>{
  const [,[x,n]]=landmarks.find(([name])=>name==="LAKE DAM")!;
  expect(offAxis(x,-n)).toBeLessThan(6); expect(n).toBeGreaterThan(600);
});

test("all three Christmas trees stand off the Floyd Creek fork and each can be brought home once", () => {
  const samples = [{x:100,z:100}, {x:110,z:100}, {x:120,z:100}];
  const { santa, tree } = outing(world);
  const hunt = new TreeHunt(world, samples, santa, tree, world.cabinY);
  let done = 0; hunt.news = n => { if (n === "done") done++; };
  const p: Who = { x:0, y:0, z:0, yaw:0, speed:0, free:true, riding:false, indoors:false, sled:{ x:0, y:0, z:0, yaw:0, lost:false } };
  const use = () => {
    const a = hunt.offer(0, p);
    if (!a) throw new Error(`No action in ${hunt.step}`);
    a.act();
  };
  const advance = (seconds: number) => {
    for (let i = 0; i < 60 * seconds; i++) hunt.update(1 / 60, i / 60, [p]);
  };
  for (const [k, g] of GROVES.entries()) {
    clearTrees(world, g);
    expect(Math.hypot(g.x + 2629, g.z - 56)).toBeLessThan(70);
    expect(edge(world, g.x, g.z).past).toBeLessThan(-100);
    expect([ROAD, ICE]).not.toContain(kindAt(world, g.x, g.z));
    expect(around(world, g.x, g.z, 9)).toHaveLength(0);
    hunt.reset();
    Object.assign(p, samples[k], { indoors:false });
    use();
    expect(hunt.kind).toBe(k);
    expect(hunt.goal(0,p)).toMatchObject({ x:g.x, z:g.z });
    expect(hunt.solids[k].r).toBeGreaterThan(0);
    Object.assign(p, { x:g.x + 2.5, z:g.z });
    Object.assign(p.sled, { x:g.x, z:g.z + 5, y:height(world,g.x,g.z + 5) });
    for (let j = 0; j < 14; j++) use();
    advance(2); use();
    expect(hunt.step).toBe("haul");
    expect(hunt.solids[k].r).toBeLessThan(0);
    advance(.1); p.sled.lost = true; advance(.2);
    expect(hunt.step).toBe("down");
    p.sled.lost = false; use();
    expect(hunt.goal(0,p)).toMatchObject({ x:0, z:0 });
    Object.assign(p.sled, { x:20, z:20 }); advance(.2);
    Object.assign(p, { x:20, z:22 }); use();
    Object.assign(p, { x:CORNER.x, z:CORNER.z, indoors:true }); use();
    for (let n = 0; n < Math.ceil(HANG / 2); n++) use();
    use();
    expect(hunt.step).toBe("done");
    expect(hunt.offer(0,p)).toBeNull();
    expect(hunt.offer(1,p)).toBeNull();
    expect(done).toBe(k + 1);
  }
  hunt.reset();
  Object.assign(p, {x:GROVES[2].x + 2, z:GROVES[2].z, indoors:false});
  use();
  expect(hunt.kind).toBe(2);
  expect(hunt.offer(0,p)?.text).toBe("Saw");
});
