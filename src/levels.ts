/** Everything that makes one race level: which survey it stands on, where the trail goes and who lives there.
 *  All places are metres [east, north] of Bob's cabin, which stands in the middle of every level. */
export type Place = [number, number];
/** Each jump climbs `rise` metres over `run` metres to its lip. A ramp (the usual kind) then stops dead, a table carries on flat and slopes
 *  back down, a double has a second hump to clear, and rollers are four round bumps in a row that start at the lip. */
export interface Jump { at: Place; rise: number; run: number; kind?: "ramp" | "table" | "double" | "rollers" }
/** A jump out in the snow for free riders, facing a compass bearing. */
export interface Hill extends Jump { face: number }
export type Animal =
  | { kind: "moose" | "bear"; at: Place; reach: number; cubs?: number }  // walks back and forth across the trail
  | { kind: "antelope"; at: Place; n: number }                             // a herd that runs
  | { kind: "skiers"; run: Place[]; n: number };                           // from the top of the run to the bottom
export interface Level {
  id: "quay" | "creek" | "timber" | "sand" | "park" | "valley" | "real" | "lake" | "iceway" | "canyon"; name: string; board: string; sub: string; sky: string;
  survey: "world" | "hahns" | "sand" | "park" | "valley" | "real"; exag: number;
  /** Compass bearing and height of the sun in degrees, and 1 for blue morning sky instead of sunset. */
  sun: [number, number]; clear: 0 | 1;
  route?: import("./real").Route;
  loop: Place[]; jumps: Jump[]; hills: Hill[]; pads: Place[];
  /** Walled cuts: middle, radius where the walls start, radius where they are full, depth 0 to 1. */
  cuts: [...Place, number, number, number][];
  /** Buildings: east, north, turn in degrees, roof colour. */
  roofs: [number, number, number, number][];
  /** Six places where a baby moose hides. Levels on the lake use the neighbours and the fishing camps instead. */
  calves?: [string, number, number][];
  /** The state park's boat docks and tent sites. */
  docks?: Place[]; tents?: Place[];
  animals: Animal[];
  /** Where an avalanche comes down across the trail. The hill has to be on the left. */
  slide?: Place;
  /** Ground made level for something big: east, north, radius. */
  yards?: [number, number, number][];
  /** The Steamboat Lake Outpost stands here and sells gas. Sleds burn gas here in free ride. */
  outpost?: true;
  fast?: true;
}

/** Neighbouring roofs read off the aerial. */
const NEIGHBOURS: Level["roofs"] = [
  [-284, -216, 5, 0xb23a2e], [-341, -541, 10, 0xb23a2e], [-424, -307, -30, 0x4b3b34], [-88, -172, 5, 0x5a4a42], [2, -152, 30, 0x33302f], [32, -146, -30, 0x33302f],
  [-164, -152, 90, 0x7c7670], [-191, -162, 90, 0xb23a2e], [468, -37, 0, 0x2f3438], [509, -105, -12, 0x7b3b26], [688, -333, 0, 0x6b4a35], [651, -357, 10, 0x77757a],
  [-585, -26, 40, 0x3f6f8c], [-432, -18, 25, 0x6b4a35], [-315, -4, 0, 0x8a6a4c], [-622, -164, 25, 0x4e6f86], [-549, -395, 20, 0x5a4a42], [-293, -336, -20, 0x2f6f7f],
  [-395, -395, -40, 0x8b5a3a], [-468, -556, 70, 0x33302f], [-837, -227, 10, 0x6b5a50], [-885, -146, 0, 0x77757a], [636, -790, 25, 0x33302f],
];

export const LEVELS: Level[] = [
  { id: "quay", name: "Quay Loop", board: "THE QUAY LOOP", sub: "STEAMBOAT LAKE  ·  BRICK SLED GRAND PRIX", sky: "Sunset",
    survey: "world", exag: 1.8, sun: [299, 19], clear: 0, roofs: NEIGHBOURS, animals: [],
    // Starts at the porch, runs out The Quay, over Mill Creek, through the ridge, across the frozen lake and back around the south meadow.
    loop: [
      [40, 38], [-50, 34], [-130, -20], [-225, -68], [-350, -62], [-480, -52], [-600, -88], [-695, -50], [-735, 60], [-700, 185], [-620, 290],
      [-585, 400], [-560, 500], [-480, 565], [-380, 575], [-260, 560], [-110, 590], [40, 650], [200, 650], [350, 590], [430, 490], [360, 430], [230, 440],
      [130, 390], [110, 315], [190, 262], [310, 235], [440, 262], [560, 215], [645, 100], [650, -50], [625, -200], [560, -340], [430, -450],
      [280, -555], [110, -640], [-50, -625], [-150, -520], [-150, -390], [-60, -285], [80, -245], [205, -205], [262, -110], [215, -5], [130, 38],
    ],
    jumps: [
      { at: [-420, -57], rise: 4.2, run: 30 }, { at: [-672, 230], rise: 4.5, run: 26 }, { at: [-405, 574], rise: 3.6, run: 26 },
      { at: [70, 652], rise: 4.2, run: 30 }, { at: [500, 245], rise: 4.2, run: 28 }, { at: [648, -90], rise: 5, run: 30 }, { at: [355, -505], rise: 5, run: 32 },
      { at: [-105, -340], rise: 3.6, run: 26 },
      { at: [-298, -67], rise: 3.6, run: 26, kind: "table" }, { at: [-70, 606], rise: 1.1, run: 16, kind: "rollers" }, { at: [4, -262], rise: 3.6, run: 24, kind: "double" }, { at: [254, -571], rise: 4, run: 26, kind: "table" },
    ],
    hills: [
      { at: [120, -60], face: 270, rise: 4.5, run: 26, kind: "table" }, { at: [-40, 120], face: 315, rise: 4, run: 24 }, { at: [280, 0], face: 315, rise: 4, run: 22, kind: "double" }, { at: [-220, 120], face: 22.5, rise: 5, run: 28 },
      { at: [-20, -180], face: 315, rise: 1.2, run: 16, kind: "rollers" }, { at: [360, 160], face: 292.5, rise: 5.5, run: 30 }, { at: [120, -280], face: 247.5, rise: 3, run: 15 },
    ],
    pads: [[-170, -42], [-540, -66], [-735, 40], [-520, 540], [-180, 575], [280, 625], [250, 250], [600, 165], [500, -395], [20, -640], [-152, -450], [150, -225]],
    cuts: [[-545, 500, 120, 60, 1], [-640, 275, 110, 50, 0.85], [640, 60, 100, 40, 0.8], [-150, -455, 100, 50, 0.75]] },

  { id: "creek", name: "Mill Creek", board: "MILL CREEK MEADOWS", sub: "MOOSE HAVE THE RIGHT OF WAY", sky: "Sunset",
    survey: "world", exag: 1.8, sun: [262, 15], clear: 0, roofs: NEIGHBOURS.filter(r => r[0] !== -549),  // that one stands where this trail comes down
    loop: [
      [30, -50], [150, -72], [290, -60], [395, -115], [425, -215], [375, -315], [415, -425], [510, -470], [540, -555], [455, -640], [335, -665], [235, -620],
      [195, -530], [120, -440], [5, -440], [-70, -530], [-95, -650], [-185, -735], [-300, -705], [-370, -620], [-400, -500], [-475, -450], [-540, -400],
      [-590, -325], [-640, -240], [-680, -150], [-710, -50], [-735, 60], [-690, 165], [-580, 205], [-465, 185], [-365, 235], [-265, 200], [-195, 115], [-140, 20], [-70, -40],
    ],
    jumps: [
      { at: [210, -66], rise: 4.2, run: 30 }, { at: [499, -608], rise: 5.2, run: 30 }, { at: [-34, -474], rise: 4, run: 28 },
      { at: [-252, -727], rise: 4, run: 28 }, { at: [-730, -14], rise: 4.5, run: 28 }, { at: [-222, 154], rise: 4, run: 26 },
      { at: [207, -558], rise: 3, run: 16 }, { at: [-376, -602], rise: 1.1, run: 16, kind: "rollers" }, { at: [-576, -348], rise: 3.6, run: 24, kind: "double" }, { at: [-687, -130], rise: 3.6, run: 24, kind: "table" },
    ],
    hills: [
      { at: [200, 40], face: 22.5, rise: 4.5, run: 26, kind: "table" }, { at: [0, -200], face: 315, rise: 4, run: 24 }, { at: [200, -180], face: 202.5, rise: 1.2, run: 16, kind: "rollers" },
      { at: [320, 200], face: 22.5, rise: 5.5, run: 30 }, { at: [-120, 200], face: 292.5, rise: 5, run: 28 }, { at: [460, 100], face: 337.5, rise: 4, run: 22, kind: "double" },
    ],
    pads: [[90, -62], [410, -160], [480, -460], [285, -645], [155, -475], [-85, -590], [-385, -560], [-505, -428], [-660, -195], [-640, 185], [-315, 222], [-165, 65]],
    cuts: [[-560, -375, 90, 40, 0.8], [-425, -480, 80, 40, 0.8]],
    animals: [
      { kind: "antelope", at: [250, -370], n: 16 }, { kind: "antelope", at: [0, -590], n: 11 }, { kind: "antelope", at: [560, -300], n: 9 },
      { kind: "moose", at: [-615, 195], reach: 30 }, { kind: "moose", at: [-415, 210], reach: 28 }, { kind: "moose", at: [-735, 100], reach: 26 }, { kind: "moose", at: [330, -75], reach: 26 },
    ] },

  { id: "timber", name: "Hahns Peak", board: "HAHNS PEAK TIMBER", sub: "PLEASE DO NOT WAKE THE BEARS", sky: "Sunset",
    survey: "hahns", exag: 1.15, sun: [284, 21], clear: 0,
    roofs: [[118, -20, 20, 0x8b5a3a], [610, 345, -30, 0x7b3b26], [585, 385, 15, 0x4b3b34], [-545, 330, 40, 0x6b4a35], [-640, -470, 10, 0x4e6f86], [330, -420, -20, 0xb23a2e]],
    loop: [
      [30, 62], [135, 88], [265, 160], [400, 145], [545, 190], [670, 270], [695, 380], [610, 470], [480, 495], [350, 440], [225, 485], [140, 580],
      [50, 680], [-70, 715], [-190, 665], [-240, 555], [-350, 475], [-480, 515], [-600, 455], [-665, 335], [-605, 225], [-495, 165], [-410, 65], [-480, -45],
      [-590, -115], [-700, -205], [-715, -325], [-620, -415], [-495, -395], [-405, -300], [-300, -350], [-215, -450], [-100, -505], [20, -455], [120, -355], [250, -350],
      [380, -395], [500, -345], [545, -230], [450, -135], [320, -85], [190, -115], [80, -85], [-25, -75], [-85, -10], [-55, 50],
    ],
    jumps: [
      { at: [470, 167], rise: 4.2, run: 28 }, { at: [648, 443], rise: 4.2, run: 28 }, { at: [175, 536], rise: 4.2, run: 28 }, { at: [-552, 490], rise: 4, run: 26 },
      { at: [-536, -83], rise: 4.2, run: 28 }, { at: [-38, -489], rise: 5, run: 30 }, { at: [184, -344], rise: 4.2, run: 28 }, { at: [490, -163], rise: 4, run: 26 },
      { at: [158, 100], rise: 4, run: 26, kind: "table" }, { at: [-575, 205], rise: 3.6, run: 24, kind: "double" }, { at: [446, 483], rise: 1.1, run: 16, kind: "rollers" }, { at: [639, 242], rise: 3, run: 16 },
    ],
    hills: [
      { at: [20, -180], face: 157.5, rise: 4.5, run: 26, kind: "table" }, { at: [380, 360], face: 112.5, rise: 5, run: 28 }, { at: [280, -200], face: 180, rise: 4, run: 24 },
      { at: [-280, -540], face: 90, rise: 4, run: 22, kind: "double" }, { at: [460, -440], face: 225, rise: 5.5, run: 30 }, { at: [320, -540], face: 180, rise: 1.2, run: 16, kind: "rollers" },
    ],
    pads: [[200, 122], [620, 235], [420, 468], [170, 545], [-130, 690], [-290, 515], [-640, 280], [-450, 115], [-535, -82], [-560, -405], [-350, -325], [70, -405], [440, -370], [255, -100]],
    cuts: [[-215, 610, 100, 50, 0.85], [-655, -385, 110, 50, 0.85], [530, -290, 90, 40, 0.8]],
    calves: [["Royal Flush mine road", 700, 470], ["Aspen grove", -330, 620], ["Bear den", -790, 340], ["South gulch", 10, -780], ["Miner's cabin", 610, 362], ["Lookout knob", -560, -520]],
    animals: [
      { kind: "bear", at: [330, 155], reach: 24, cubs: 2 }, { kind: "bear", at: [-635, 395], reach: 24 }, { kind: "bear", at: [-655, -160], reach: 24, cubs: 1 }, { kind: "bear", at: [330, -378], reach: 24 },
      { kind: "moose", at: [-10, 700], reach: 26 }, { kind: "moose", at: [-105, -505], reach: 26 },
    ] },

  { id: "sand", name: "Sand Mountain", board: "SAND MOUNTAIN", sub: "10,860 FEET  ·  LOOK BOTH WAYS FOR SKIERS", sky: "Bluebird",
    survey: "sand", exag: 1, sun: [118, 30], clear: 1, slide: [-597, -158],
    roofs: [[-455, 330, 25, 0xb23a2e], [600, -470, -15, 0x4e6f86], [560, 130, 30, 0x8b5a3a], [30, -50, 80, 0x4b3b34]],
    loop: [
      [60, 62], [-60, 72], [-170, 20], [-255, -75], [-315, -180], [-385, -240], [-460, -190], [-510, -80], [-535, 40], [-550, 160], [-545, 270], [-610, 345],
      [-690, 290], [-705, 170], [-690, 50], [-640, -70], [-580, -190], [-500, -310], [-405, -420], [-295, -525], [-185, -625], [-85, -715], [35, -725], [135, -660], [245, -600],
      [365, -560], [480, -580], [585, -525], [645, -440], [630, -350], [560, -290], [570, -180], [665, -100], [700, 20], [650, 140], [530, 200], [400, 175], [290, 100], [175, 55],
    ],
    jumps: [
      { at: [-520, -30], rise: 4, run: 28 }, { at: [-698, 110], rise: 4.2, run: 28 }, { at: [-540, -250], rise: 4.2, run: 28 }, { at: [-240, -575], rise: 4.2, run: 30 },
      { at: [190, -630], rise: 4.6, run: 30 }, { at: [685, -40], rise: 4.2, run: 28 }, { at: [345, 137], rise: 4, run: 26 },
      { at: [-215, -24], rise: 3.6, run: 24, kind: "double" }, { at: [-543, 88], rise: 4, run: 26, kind: "table" }, { at: [-330, -493], rise: 1.1, run: 16, kind: "rollers" },
    ],
    hills: [
      { at: [120, -20], face: 112.5, rise: 4.5, run: 26, kind: "table" }, { at: [-80, 180], face: 90, rise: 4, run: 24 }, { at: [0, -180], face: 112.5, rise: 4, run: 22, kind: "double" }, { at: [160, -300], face: 135, rise: 5.5, run: 30 },
      { at: [300, -80], face: 135, rise: 5, run: 28 }, { at: [400, 60], face: 90, rise: 3, run: 15 }, { at: [-280, 100], face: 45, rise: 1.2, run: 16, kind: "rollers" },
    ],
    pads: [[-120, 48], [-285, -128], [-490, -135], [-545, 215], [-665, -10], [-450, -368], [-135, -670], [90, -695], [540, -553], [605, -325], [690, 80], [465, 188], [230, 78]],
    cuts: [[-690, 250, 90, 40, 0.8], [-20, -730, 100, 50, 0.8]],
    calves: [["Top of the bowl", -330, -30], ["Under the cornice", -300, 215], ["South ridge", -40, -560], ["Last chair", 610, -455], ["Aspen shelf", 300, 330], ["Edge of the map", 820, -120]],
    animals: [
      { kind: "skiers", run: [[-430, -20], [-340, 20], [-215, 60], [-100, 0], [10, -110], [120, -190], [260, -260]], n: 7 },
      { kind: "skiers", run: [[-250, -390], [-140, -350], [0, -390], [130, -480], [250, -560], [380, -640], [500, -720]], n: 7 },
      { kind: "skiers", run: [[-560, 100], [-640, 60], [-760, -30]], n: 3 },
      { kind: "moose", at: [690, 50], reach: 26 }, { kind: "bear", at: [610, -335], reach: 24, cubs: 1 }, { kind: "antelope", at: [430, -400], n: 10 },
    ] },

  { id: "park", name: "State Park", board: "STEAMBOAT LAKE STATE PARK", sub: "PLEASE DISPLAY YOUR PARKS PASS", sky: "Sunrise",
    survey: "park", exag: 1.8, sun: [118, 17], clear: 0,
    // The marina store, the bath house and the eleven camper cabins stand where the real ones do.
    roofs: [[-62, 8, -36, 0x2f6f7f], [-103, 92, 40, 0x4b3b34], [-276, 188, 40, 0x7b3b26], [-239, 188, 40, 0x7b3b26], [-279, 133, 30, 0x7b3b26], [-238, 112, -20, 0x7b3b26], [-205, 106, 30, 0x7b3b26], [-179, 130, 90, 0x7b3b26], [-207, 155, 20, 0x7b3b26], [-245, 155, 45, 0x7b3b26],
      [77, 725, 0, 0x6b4a35], [-240, -455, 0, 0x5a4a42]],
    loop: [
      [30, 50], [100, 58], [185, 55], [275, 78], [360, 105], [440, 155], [508, 222], [562, 300], [560, 395], [470, 455], [385, 535], [325, 635], [220, 690], [100, 655],
      [10, 575], [-85, 525], [-190, 575], [-290, 640], [-400, 590], [-470, 490], [-545, 405], [-645, 385], [-720, 300], [-745, 185], [-740, 70], [-690, -45], [-605, -130],
      [-520, -215], [-450, -330], [-360, -430], [-250, -420], [-130, -445], [-20, -500], [80, -570], [190, -640], [300, -690], [405, -675], [500, -600], [545, -490], [500, -385], [400, -310],
      [295, -240], [195, -210], [90, -170], [-20, -190], [-130, -145], [-230, -95], [-300, -30], [-280, 45], [-190, 58], [-80, 48],
    ],
    jumps: [
      { at: [510, 432], rise: 4.2, run: 28 }, { at: [68, 630], rise: 4.2, run: 28 }, { at: [-434, 547], rise: 4, run: 26 }, { at: [-739, 237], rise: 4, run: 26 },
      { at: [-492, -259], rise: 4.2, run: 28 }, { at: [34, -537], rise: 5, run: 30 }, { at: [441, -337], rise: 4.6, run: 30 }, { at: [-88, -165], rise: 4, run: 26 },
      { at: [238, 67], rise: 1.1, run: 16, kind: "rollers" }, { at: [-601, -133], rise: 4, run: 26, kind: "table" }, { at: [-72, -471], rise: 3.6, run: 24, kind: "double" }, { at: [363, 572], rise: 4, run: 26, kind: "table" }, { at: [184, -205], rise: 3, run: 16 },
    ],
    hills: [
      { at: [140, 300], face: 292.5, rise: 4.5, run: 26, kind: "table" }, { at: [-160, -180], face: 112.5, rise: 4, run: 24 }, { at: [360, 200], face: 270, rise: 4, run: 22, kind: "double" }, { at: [-40, 260], face: 157.5, rise: 1.2, run: 16, kind: "rollers" },
      { at: [-580, 140], face: 135, rise: 5.5, run: 30 }, { at: [40, 480], face: 270, rise: 5, run: 28 },
    ],
    pads: [[150, 57], [315, 90], [535, 245], [420, 500], [270, 667], [-40, 550], [-345, 620], [-600, 394], [-742, 100], [-565, -170], [-300, -425], [250, -668], [545, -500], [245, -225], [-265, -60]],
    cuts: [[355, 580, 90, 40, 0.8], [-440, 540, 90, 40, 0.8]],
    docks: [[-60, -36], [34, -44]],
    tents: [[430, 330], [482, 318], [462, 235], [398, 290], [415, 225], [60, -115], [132, -130], [198, -150], [0, -240], [35, -246], [118, -246]],
    calves: [["End of the dock", 61, -44], ["Dutch Hill campground", 445, 285], ["Bridge Island", 200, -285], ["Camper cabins", -225, 135], ["Rainbow Ridge", -240, -478], ["Willow Creek", -800, 30]],
    animals: [
      { kind: "bear", at: [552, 262], reach: 22, cubs: 2 }, { kind: "moose", at: [-165, 562], reach: 26 }, { kind: "moose", at: [-655, -85], reach: 26 },
      { kind: "antelope", at: [-590, -430], n: 13 }, { kind: "antelope", at: [-330, 320], n: 10 }, { kind: "skiers", run: [[330, 390], [300, 470], [215, 520], [120, 430], [0, 385], [-120, 430]], n: 6 },
    ] },
];
