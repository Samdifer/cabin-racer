import type { Level, Place } from "./levels";
import { overDam } from "./crest";
import mountain from "./mountain.json";
import routes from "./routes.json";

export const ROUTES = {
  circuit: "Park circuit",
  road: "SLO by road",
  trail: "SLO single-track",
};
export type Route = keyof typeof ROUTES;
export const STOPS = {
  cabin: { name: "Cabin", x: 0, z: 0 },
  sand: { name: "Sand Mountain", x: -5945, z: 3355 },
  fork: { name: "Tree fork", x: -2629, z: 56 },
  slo: { name: "SLO Outpost", x: 3485, z: -1886 },
} as const;
export type Destination = keyof typeof STOPS;
export const STARTS = ["cabin", "sand", "slo"] as const;
export type RealStart = typeof STARTS[number];
export const MILL_GAS = { x: -3930, z: 243 };
export function freeStart(start: RealStart | "local", seat: number, split: boolean) {
  if (start === "local") return { x: -20, z: seat ? 10 : 3.1, yaw: -Math.PI / 2 };
  if (start === "cabin") return seat ? { x: -21, z: -24, yaw: Math.PI } : { x: -16, z: -22.5, yaw: Math.PI };
  const side = split ? (seat ? 3 : -3) : 0;
  if (start === "slo") return { x: 3485 + side, z: -1871, yaw: 0 };
  const yaw = -2.03;
  return { x: -5953 + side * Math.cos(yaw), z: 3359 + side * Math.sin(yaw), yaw };
}

export const roadLine = (route: Route) => route === "trail" ? overDam(routes.trail as Place[]) : routes[route] as Place[];
export const landmarks: [string, Place][] = [
  ["SAND MOUNTAIN", [STOPS.sand.x,-STOPS.sand.z]], ["SAND MOUNTAIN NORTH", [-6877,-2399]], ["TREE FORK", [STOPS.fork.x,-STOPS.fork.z]],
  ["MILL CREEK GAS", [MILL_GAS.x,-MILL_GAS.z]], ["ASPEN BOWL", [-4930,-1268]],
  ["BOB & DODY’S", [0,0]], ["SLO OUTPOST", [3440,1864]], ["MARINA", [220,2264]],
  ["VISITOR CENTER", [1979,2622]], ["VILLAGE LIFT", [3361,3238]],
  ["LOOKOUT CHAIR",[4158,5596]], ["HAHNS PEAK",[3916,6415]], ["FREESTYLE PARK",[3074,3748]],
  ["LAKE DAM", [2548,733]],
  ["CLARK", [4793,-8666]], ["CR 62", [1148,-4351]], ["CR 129",[5600,-5336]],
];
export function realistic(route: Route): Level {
  return {
    id:"real", name:"Whole Valley Realistic", board:"STEAMBOAT LAKE", sub:ROUTES[route].toUpperCase(),
    sky:"Morning", survey:"real", exag:1, sun:[145,36], clear:1, outpost:true,
    route, loop:roadLine(route), jumps:[], pads:[], cuts:[], roofs:[],
    hills:mountain.jumps.map(([x,n,rise,run,face])=>({at:[x,n],rise,run,face})),
    yards:[[-3929,-229,22],[-6046,-1889,18],[-5950,-3358,5,6],
      [3509,1831,8],[3546,1831,10],[3485,1898,21],[3440,1864,13],[1979,2622,20],[220,2264,13],[3916,6415,15],
      ...mountain.stations.map(([x,n]):[number,number,number]=>[x,n,15])],
    docks:[[165,2223],[226,2205],[289,2205]],
    tents:[[-42,2485],[8,2520],[78,2495]],
    calves:[["Behind the pumps at SLO",3416,1876],["Middle of the lake",1150,1150],
      ["Out past the west shore",-930,-170],["South woods",60,-790],["By the marina",180,2298],["The village chair",3320,3198]],
    animals:[{kind:"moose",at:[-933,-47],reach:23},{kind:"bear",at:[-660,2000],reach:22,cubs:2},
      {kind:"antelope",at:[-782,410],n:9},{kind:"antelope",at:[1690,-590],n:5},
      {kind:"skiers",run:[[3730,4521],[3622,4424],[3525,4311],[3472,4262]],n:3}],
  };
}
