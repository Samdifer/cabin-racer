export type Role =
  | "ranger"
  | "butcher"
  | "mechanic"
  | "cook"
  | "clerk"
  | "marina"
  | "lookout"
  | "angler"
  | "stable"
  | "neighbor"
  | "rider"
  | "visitor";

export interface Neighbor {
  id: string;
  name: string;
  job: string;
  color: number;
  hello: string;
  talk: { ask: string; answer: string }[];
}

type RegularRole = Exclude<Role, "neighbor" | "rider" | "visitor">;
type ProceduralRole = Extract<Role, "neighbor" | "rider" | "visitor">;
type Mood = "cheerful" | "wry" | "curious" | "cozy" | "brisk";
type Line = { readonly ask: string; readonly answer: string };

interface RegularSpec {
  readonly id: string;
  readonly name: string;
  readonly job: string;
  readonly color: number;
  readonly hellos: readonly string[];
  readonly lines: readonly [Line, Line, Line, Line, Line, Line];
}

interface ProceduralSpec {
  readonly firstNames: readonly string[];
  readonly lastNames: readonly string[];
  readonly jobs: readonly string[];
  readonly colors: readonly number[];
  readonly hellos: Readonly<Record<Mood, readonly string[]>>;
  readonly moodLines: Readonly<Record<Mood, readonly Line[]>>;
  readonly sharedLines: readonly Line[];
}

const MOODS: readonly Mood[] = ["cheerful", "wry", "curious", "cozy", "brisk"];

const REGULAR_PATTERNS: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [0, 3, 5],
  [1, 2, 4],
];

const REGULARS: Readonly<Record<RegularRole, RegularSpec>> = {
  ranger: {
    id: "ranger-nora",
    name: "Nora Lindholm",
    job: "State Park Ranger",
    color: 0x2c7a3f,
    hellos: [
      "Morning, walker. Nora Lindholm at the Visitor Center. My clipboard is ready if you need a tag.",
      "Back on foot again. Good to see tracks that belong to boots instead of a runaway sled.",
      "Afternoon, neighbor. My thermos is losing to the breeze, so tell me what you saw out there.",
      "Good timing. I just penciled in fresh elk sign on the board and came out for crisp air.",
    ],
    lines: [
      {
        ask: "How do species tags work?",
        answer: "We hand out one tag at a time here, either elk, black bear, or pronghorn. Never moose.",
      },
      {
        ask: "Where is hunting allowed?",
        answer: "Only inside the marked game grounds, on foot, with the packed rifle from upstairs at Bob's.",
      },
      {
        ask: "Why are moose off limits?",
        answer: "Moose run this valley and never budge for anyone. Give them room and wave as you pass.",
      },
      {
        ask: "Seen anything strange lately?",
        answer: "Tessa keeps logging huge tracks from Lookout Chair. Bring binoculars if you want proof.",
      },
      {
        ask: "Where should game go after?",
        answer: "Load field-dressed game onto your sled and haul it straight to Wade in Hahns Peak Village.",
      },
      {
        ask: "How is the park today?",
        answer: "Quiet by the Visitor Center, noisy by the magpies. Maren said the marina ice looks solid.",
      },
    ],
  },
  butcher: {
    id: "butcher-wade",
    name: "Wade Mercer",
    job: "Village Butcher",
    color: 0x9e2a2b,
    hellos: [
      "Step in out of the draft. I am Wade Mercer, and the bell over my door still works fine.",
      "Thought I heard runners outside. Pull up a boot and let me see what the valley gave you.",
      "Welcome back to Hahns Peak Village. My butcher paper is stacked and my soup is still warm.",
      "Good to see you on two feet. Most folks rattle past the shop window without saying hello.",
    ],
    lines: [
      {
        ask: "What can I bring your shop?",
        answer: "Haul field-dressed elk, black bear, or pronghorn on your sled. I wrap clean cooking portions.",
      },
      {
        ask: "Do you ever take moose?",
        answer: "Not a chance. Nora at the Visitor Center would pin my apron to the sign if I even joked.",
      },
      {
        ask: "Where can I cook these cuts?",
        answer: "Take wrapped portions to a range and cook them hot, then thaw your fingers by the fire.",
      },
      {
        ask: "Who cooks best in the valley?",
        answer: "Celia over at the lodge range. She turns my winter cuts into supper before snow melts off.",
      },
      {
        ask: "Why all the tin bells?",
        answer: "A quiet sled sneaks right up on a butcher. Those bells tell me when to put down my mug.",
      },
      {
        ask: "Running low on supplies?",
        answer: "Bram borrowed half my twine at the General Store to tie up lost mittens. Classic Bram.",
      },
    ],
  },
  mechanic: {
    id: "mechanic-dale",
    name: "Dale Korhonen",
    job: "Sled Mechanic",
    color: 0xd96b27,
    hellos: [
      "Careful where you step, that bolt is shy. Dale Korhonen, keeper of stubborn sleds.",
      "Back again, friend. Your boots sound quieter than half the engines that limp into my bay.",
      "Hey there. Just wiped grease off my nose and thought I heard Kitty rumbling down the lane.",
      "Pull up a crate. Every sled in Steamboat Lake drops a mystery washer here sooner or later.",
    ],
    lines: [
      {
        ask: "What is in Bob's Garage?",
        answer: "Bob's Garage holds the sled weapon case by the workbench, plus plenty of room to park dry.",
      },
      {
        ask: "How do I cool a hot sled?",
        answer: "Steer into deep powder and keep rolling. Snow cools an angry engine quicker than wishes.",
      },
      {
        ask: "Which sled handles best?",
        answer: "Aspen loves tight turns, Drifter floats in deep snow, and Summit shrugs off stray pines.",
      },
      {
        ask: "Seen Kitty the groomer?",
        answer: "Sure did. She keeps right, waves every pass, and leaves corduroy smooth enough to nap on.",
      },
      {
        ask: "Do you ride horses too?",
        answer: "Ask Gideon at the stables. He says hooves never throw a belt, and he is mostly right.",
      },
      {
        ask: "Any advice for Sand Mountain?",
        answer: "Top off your tank at the pumps first, and listen close if the snowy slope starts to crack.",
      },
    ],
  },
  cook: {
    id: "cook-celia",
    name: "Celia Morales",
    job: "Lodge Range Cook",
    color: 0xc97b1e,
    hellos: [
      "Come warm your mittens, neighbor. I am Celia Morales, and something is always on the range.",
      "Back from the snow already. Stand by the hearth a spell before your nose turns to icicles.",
      "Hello again. The cast-iron skillet is hot and the cocoa kettle is singing like a winter wind.",
      "Look who walked in. Sit near the fire and tell me if the lake breeze still has teeth today.",
    ],
    lines: [
      {
        ask: "Can I cook game at a range?",
        answer: "You sure can. Bring wrapped portions from Wade in the village and sear them right on the range.",
      },
      {
        ask: "How do I beat the chill?",
        answer: "Stand close to a glowing fire until the frost fades, then grab a hot plate before walking out.",
      },
      {
        ask: "What is good on the griddle?",
        answer: "Burgers and steaks keep your legs springy on foot, and cocoa makes any sled feel livelier.",
      },
      {
        ask: "Has Cal caught dinner yet?",
        answer: "Cal brought me a story about a rainbow trout and one soggy boot. I refused to fry the boot.",
      },
      {
        ask: "How is Bram doing next door?",
        answer: "Busy rearranging cocoa tins and begging me for a spare marshmallow whenever the bell rings.",
      },
      {
        ask: "Got a secret kitchen rule?",
        answer: "Never rush iron, never skip the fire, and always slip Gideon a carrot for the barn horses.",
      },
    ],
  },
  clerk: {
    id: "clerk-bram",
    name: "Bram Tate",
    job: "General Store Clerk",
    color: 0x2a628f,
    hellos: [
      "Welcome in, friend. Bram Tate behind the counter, keeper of rods, cocoa, and local news.",
      "Aha, a familiar scarf. My lost mitten pegboard gained another left hand since you were here.",
      "Good day to browse. Shelves are tidy, cocoa is stocked, and nobody knocked over the hats.",
      "Step right in. The porch rockers look cozy, though I vote for the warm planks inside.",
    ],
    lines: [
      {
        ask: "Where is the hunting rifle?",
        answer: "The packed rifle sits upstairs at Bob's. Only carry it on foot inside the marked game grounds.",
      },
      {
        ask: "What is downstairs at Bob's?",
        answer: "Bob's Garage holds the sled weapon case right by the bench. Dale keeps eyeing those tools.",
      },
      {
        ask: "What gear do anglers pick?",
        answer: "Better fishing rods for Steamboat Lake. Maren says the deep water hides the biggest trout.",
      },
      {
        ask: "Where do I get a hunt tag?",
        answer: "Walk up to Nora at the State Park Visitor Center. She grants one species tag at a time.",
      },
      {
        ask: "Why seven left mittens?",
        answer: "Folks lose their left mitten waving at neighbors. Wade lent me twine to hang them neat.",
      },
      {
        ask: "Any gossip from the lodge?",
        answer: "Celia insists her skillet hears secrets, and Cal swears a lake trout stole his lucky jig.",
      },
    ],
  },
  marina: {
    id: "marina-maren",
    name: "Maren Halvorsen",
    job: "Marina Keeper",
    color: 0x0d7f86,
    hellos: [
      "Easy on the planks, walker. I am Maren Halvorsen, watching the boats sleep under winter wrap.",
      "Good to see you by the slips again. The lake is quiet today, just wind humming in the pilings.",
      "Morning at the Marina. I swept the frost off the walkway and checked every tied cleat twice.",
      "Welcome back to the shore. Half the sailboats look like frosted loaves under their winter covers.",
    ],
    lines: [
      {
        ask: "Why are the boats wrapped?",
        answer: "Steamboat Lake freezes thick every winter, so we tuck every hull tight until spring thaw.",
      },
      {
        ask: "How is the ice fishing?",
        answer: "Cal is out by the shacks chasing rainbow and lake trout. Bram stocks stronger rods at the store.",
      },
      {
        ask: "Any wildlife near the docks?",
        answer: "Bald eagles circle high over the frozen cove, and Nora checks the shore tracks at sunrise.",
      },
      {
        ask: "What lies past the south cove?",
        answer: "The Lake Dam holds the south end of Steamboat Lake, with Willow Creek slipping below it.",
      },
      {
        ask: "Do you name the snowdrifts?",
        answer: "Only the tallest ones by the slips. That big curved drift by slip three is Captain Squall.",
      },
      {
        ask: "Best view from the Marina?",
        answer: "Look north toward Hahns Peak when the morning sun hits the ridge. Not a bad commute at all.",
      },
    ],
  },
  lookout: {
    id: "lookout-tessa",
    name: "Tessa Vance",
    job: "Ridge Lookout",
    color: 0x5c4b8a,
    hellos: [
      "Keep your binoculars handy. Tessa Vance here, scanning Hahns Peak and every drift below.",
      "Hey, sharp eyes. Climb up for the view, or did you spot something hairy near the timber?",
      "Good day on the ridge. The wind up by Lookout Chair clears the cobwebs in a hurry.",
      "Back to check my notebook, eh. The spruce tops are crystal clear across the whole basin today.",
    ],
    lines: [
      {
        ask: "Are Yeti and Bigfoot real?",
        answer: "Ask my binoculars. Catch Yeti or Bigfoot in the lens and snap a photo so Nora believes you.",
      },
      {
        ask: "What else can binoculars spot?",
        answer: "Great horned owls in the tall spruces, circling red-tailed hawks, and shy mountain chickadees.",
      },
      {
        ask: "How do the lifts connect?",
        answer: "Village Express climbs from Hahns Peak Village to The Bowl, then Lookout Chair heads higher.",
      },
      {
        ask: "How is Sand Mountain looking?",
        answer: "Bright blue sky over Aspen Bowl, though Dale always tells riders to listen for cracking snow.",
      },
      {
        ask: "Seen any wild horses up here?",
        answer: "Gideon points out Paints and Friesians moving along the lower meadows almost every morning.",
      },
      {
        ask: "Why wrap your binoculars?",
        answer: "Cold brass sticks to bare mittens. A wool sleeve keeps my hands happy while waiting on Bigfoot.",
      },
    ],
  },
  angler: {
    id: "angler-cal",
    name: "Cal Briggs",
    job: "Ice Angler",
    color: 0x3b6ea5,
    hellos: [
      "Shh now, pull up a bucket. Cal Briggs, proud owner of three soaked boots and one good thermos.",
      "Welcome back to the ice, friend. Watch the snowdrifts and use the shack door like polite folk.",
      "Morning out on Steamboat Lake. The bobber twitched once, which counts as high drama out here.",
      "Hey there, walker. Sit a spell and help me decide if the trout are napping or plotting.",
    ],
    lines: [
      {
        ask: "What fish swim under the ice?",
        answer: "Rainbow, cutthroat, brook, and deep lake trout. Each kind pulls a little livelier than the last.",
      },
      {
        ask: "How do I catch bigger trout?",
        answer: "Grab a Lake rod or Deepwater rod from Bram at the store, then pull when the bobber dances.",
      },
      {
        ask: "Ever snag anything weird?",
        answer: "Three old boots and a shiny golden brick. Celia laughed me right out of the lodge kitchen.",
      },
      {
        ask: "How do you stay warm out here?",
        answer: "Wool socks, patient elbows, and a walk to the nearest crackling fire once my toes grumble.",
      },
      {
        ask: "Do sleds bother the shacks?",
        answer: "Only when somebody parks through the roof. Good thing Maren helps me find my stool after.",
      },
      {
        ask: "Any bird luck on the lake?",
        answer: "A magpie stole my crust while I blinked. Keep binoculars up and your lunch pocket zipped.",
      },
    ],
  },
  stable: {
    id: "stable-gideon",
    name: "Gideon Okafor",
    job: "Stable Hand",
    color: 0x7a4b2c,
    hellos: [
      "Easy footsteps by the gate. I am Gideon Okafor, and the barn crew loves a friendly voice.",
      "Back by the round pen. The gray mare perked her ears the second she heard your boots crunch.",
      "Good morning from the stables. Fresh hay is down, water buckets are full, and coats look glossy.",
      "Welcome to the barnyard. Plenty of room to breathe here away from the roar of the gas pumps.",
    ],
    lines: [
      {
        ask: "Do horses need fuel?",
        answer: "Not a drop. Horses run on hay, clean water, and a breather, no matter what Dale jokes about.",
      },
      {
        ask: "What wild herds roam nearby?",
        answer: "Thoroughbreds, Paints, sturdy Drafts, and dark Friesians travel the open snow around the valley.",
      },
      {
        ask: "Any trail etiquette to know?",
        answer: "Give moose wide space, keep off private fences, and let horses cool down after a deep drift.",
      },
      {
        ask: "Does Celia visit the barn?",
        answer: "Every morning with crisp carrots from the kitchen. The horses hear her boots crossing the paddock.",
      },
      {
        ask: "Do you watch the ridge too?",
        answer: "Tessa waves from Lookout Chair on clear days. She says Bigfoot spooks the mares less than sleds.",
      },
      {
        ask: "Why the braided straw knots?",
        answer: "Keeps my fingers nimble in the frost, and the foals love nosing them on quiet winter evenings.",
      },
    ],
  },
};

const PROCEDURAL: Readonly<Record<ProceduralRole, ProceduralSpec>> = {
  neighbor: {
    firstNames: [
      "Clara", "Owen", "Ruby", "Jonas", "Hazel", "Miles", "Vera", "Theo",
      "Faye", "Roy", "Iris", "Glen", "Maeve", "Arthur", "June", "Hal",
    ],
    lastNames: [
      "Halstead", "Boone", "Keegan", "Alvarez", "Finch", "Sorensen", "Whitfield", "Cho",
      "Brennan", "Calder", "Novak", "Pike", "Dawson", "Reyes", "Gallagher", "Holm",
    ],
    jobs: [
      "Cabin Caretaker", "Firewood Splitter", "Porch Carpenter", "Quilt Maker",
      "Bird Watcher", "Pie Baker", "Woodcarver", "Snow Shoveler",
      "Roof Sweeper", "Porch Neighbor", "Lantern Keeper", "Stove Tender",
    ],
    colors: [0x6e4f3a, 0x3b6978, 0x9c4a3b, 0x4c7a57, 0x7d5a8c, 0xb87d2f, 0x4a5d73, 0x8f5b3c],
    hellos: {
      cheerful: [
        "Morning, neighbor. Nothing beats crisp Steamboat Lake air and a freshly swept porch.",
        "Hey there, walker. Good to see friendly boots crunching past the spruce line today.",
        "What a bright snow day. Wave to Bob and Dody if you wander back by their deck.",
      ],
      wry: [
        "Snowed again, imagine that. My shovel and I are on a first-name basis this winter.",
        "Walking on purpose in this drift. Either you are brave or your sled is resting.",
        "Careful by the eaves. Every icicle in Hahns Peak Village waits for a clean collar.",
      ],
      curious: [
        "Well hello there. Did you come up from the lake, or down from Hahns Peak Village?",
        "Evening, neighbor. Hear any fresh tales from the Outpost or the Visitor Center today?",
        "Just the walker I hoped to see. Spot anything lively moving through the aspens?",
      ],
      cozy: [
        "Come catch your breath by the woodpile. My stove has been humming since sunrise.",
        "Good day for wool socks and warm cocoa. Hope your mittens are holding off the breeze.",
        "Quiet afternoon on our lane. Just chickadees in the pines and woodsmoke overhead.",
      ],
      brisk: [
        "Keep moving or the frost catches your heels. Glad to see folks out stretching their legs.",
        "Morning, neighbor. Clear sky, packed snow, and plenty of daylight left in the valley.",
        "Step lively, friend. The breeze off Steamboat Lake wakes a walker faster than coffee.",
      ],
    },
    moodLines: {
      cheerful: [
        {
          ask: "How is neighborhood life?",
          answer: "Friendly as a warm stove. Folks share split pine, swap pies, and wave at every passing sled.",
        },
        {
          ask: "Favorite winter sound here?",
          answer: "Steller's jays scolding from the spruces right before the morning sun hits the porch.",
        },
        {
          ask: "What keeps you smiling?",
          answer: "Watching Kitty groom a crisp ribbon of snow while everyone argues over cocoa.",
        },
      ],
      wry: [
        {
          ask: "How deep are the drifts?",
          answer: "Deep enough to hide my spare boots until May. Good thing snowbanks make soft landings.",
        },
        {
          ask: "Ever race the locals?",
          answer: "I cheer from the porch with cocoa. Letting younger knees dodge the moose feels smarter.",
        },
        {
          ask: "Do magpies visit your deck?",
          answer: "Only when I blink near a sandwich. Those clever birds know every lunch schedule on the lake.",
        },
      ],
      curious: [
        {
          ask: "Heard any legend sightings?",
          answer: "Folks whisper about Bigfoot near the timber. Pack binoculars if you want a real photograph.",
        },
        {
          ask: "What is new in the village?",
          answer: "Wade hung another tin bell by his butcher door, and Bram found two more left mittens.",
        },
        {
          ask: "Any wildlife near the cabins?",
          answer: "Dusky grouse hide up in the evergreens, and pronghorn cruise the open meadows below.",
        },
      ],
      cozy: [
        {
          ask: "Best way to warm up?",
          answer: "Stand beside a crackling fire, then cook a hot portion on a range before heading back out.",
        },
        {
          ask: "Where do folks gather?",
          answer: "The Outpost fireplace draws half the valley whenever the sunset turns the lake pink.",
        },
        {
          ask: "How is your cabin holding up?",
          answer: "Snug as a pinecone. A good stack of birch logs and a quiet stove beat any fancy hotel.",
        },
      ],
      brisk: [
        {
          ask: "How are the walking paths?",
          answer: "Packed firm near the village and crunchy by the shore. Watch for slick patches near the docks.",
        },
        {
          ask: "Good day to explore?",
          answer: "Best kind. Check Bob's upstairs rack before a hunt, or pack binoculars for ridge spotting.",
        },
        {
          ask: "Where is the wind coming from?",
          answer: "Right off Steamboat Lake. Keep your collar tucked until you reach the trees by Hahns Peak.",
        },
      ],
    },
    sharedLines: [
      {
        ask: "Where do hunters get tags?",
        answer: "Nora at the Visitor Center grants one tag at a time for elk, black bear, or pronghorn.",
      },
      {
        ask: "Where is hunting permitted?",
        answer: "Only inside the marked game grounds, on foot, using the packed rifle from upstairs at Bob's.",
      },
      {
        ask: "What happens to field game?",
        answer: "Load field-dressed game onto your sled and take it to Wade Mercer in Hahns Peak Village.",
      },
      {
        ask: "Are moose ever tagged?",
        answer: "Never. Moose stay off limits across the valley, and Tom Collins says they never move anyway.",
      },
      {
        ask: "What is inside Bob's Garage?",
        answer: "Bob's Garage holds the sled weapon case by the workbench, right below the cabin stairs.",
      },
      {
        ask: "Any advice for cooking game?",
        answer: "Once Wade wraps the portions in Hahns Peak Village, cook them hot at any open range.",
      },
      {
        ask: "Seen Yeti around the lake?",
        answer: "Tessa swears a Yeti bounds past the snowdrifts. Bring binoculars ready to snap a picture.",
      },
      {
        ask: "How is the Outpost today?",
        answer: "Celia has the lodge range humming, Bram is stocking cocoa, and Gideon's horses look lively.",
      },
      {
        ask: "What birds nest nearby?",
        answer: "Bald eagles build huge stick nests in tall shoreline spruces. Binoculars make them easy to log.",
      },
    ],
  },
  rider: {
    firstNames: [
      "Riley", "Cole", "Maya", "Devon", "Sloane", "Bryce", "Nina", "Troy",
      "Kira", "Wyatt", "Jules", "Reid", "Quinn", "Tanner", "Lena", "Brock",
    ],
    lastNames: [
      "Delgado", "Sterling", "Kowalski", "Pratt", "Navarro", "Callahan", "Sato", "Brooks",
      "Lindqvist", "Foster", "Olsen", "Ramos", "Griggs", "Patel", "McAllister", "Bowen",
    ],
    jobs: [
      "Powder Runner", "Trail Drifter", "Hill Climber", "Lake Sprinter",
      "Freestyle Skier", "Canyon Jumper", "Touring Rider", "Backcountry Scout",
      "Sled Tinker", "Ridge Carver", "Bowl Rider", "Snowcat Fan",
    ],
    colors: [0xc4161f, 0xe34d22, 0x2a55c8, 0x027f91, 0x7c3f98, 0xd98e04, 0x1f6b4a, 0x364968],
    hellos: {
      cheerful: [
        "Hey, fellow rider. Stretching my boots after a clean lap around Steamboat Lake.",
        "What a morning for snow. My goggles are still grinning from that last powder drift.",
        "Good to meet you on foot. Even the fastest sled deserves a breather in Hahns Peak Village.",
      ],
      wry: [
        "Yes, my helmet hair looks ridiculous. Comes free with every run down Sand Mountain.",
        "Parked the sled before it got ideas of its own. Trees out here never step aside.",
        "If you saw a snowbank shaped like a rider near The Quay, let us agree it was art.",
      ],
      curious: [
        "Hey there. Which sled are you running this week, or are you riding horseback today?",
        "Catch any big air off the jumps yet, or scouting the marked game grounds on foot?",
        "Just pulled in from the Outpost pumps. Heard if the Freestyle Park ramps are groomed?",
      ],
      cozy: [
        "Thawing my thumbs between runs. Celia's hot cocoa hits different after a cold drift.",
        "Nothing beats parking near a warm fire once your visor fogs over from the lake wind.",
        "Taking a slow walk through the village. Even my sled likes resting while I warm up.",
      ],
      brisk: [
        "Fresh corduroy out there, friend. Grab your boost lines before the afternoon glare hits.",
        "Quick pit stop on foot, then straight back toward The Bowl and Lookout Chair.",
        "Fuel full, skis waxed, and ready to roll. Hope you are having a sharp run today.",
      ],
    },
    moodLines: {
      cheerful: [
        {
          ask: "Favorite spot to ride?",
          answer: "The long sweep past the Marina toward Hahns Peak. Wide snow and bright sun all morning.",
        },
        {
          ask: "How do you fill boost?",
          answer: "Hold a smooth drift through the bends, or tuck into a rival's wake down the straight.",
        },
        {
          ask: "Ever ride the lifts?",
          answer: "Village Express up to The Bowl is a joy, and Lookout Chair opens the whole mountain.",
        },
      ],
      wry: [
        {
          ask: "Had any rough landings?",
          answer: "Plenty. Take jumps straight, or the snowbank keeps your sled until Tom Collins brings rope.",
        },
        {
          ask: "What slows you down most?",
          answer: "A stubborn moose parked right across the trail. I honk, he blinks, and I steer wide.",
        },
        {
          ask: "Ever run out of gas?",
          answer: "Once, right near the west shore. Tom Collins showed up with a spare splash and a lecture.",
        },
      ],
      curious: [
        {
          ask: "What is in Bob's Garage?",
          answer: "Bob's Garage keeps the sled weapon case by the workbench, plus dry stalls out of the wind.",
        },
        {
          ask: "Seen Bigfoot on a run?",
          answer: "Swore I saw huge brown shoulders cross the snow ahead. Next ride I am packing binoculars.",
        },
        {
          ask: "Which sled climbs best?",
          answer: "Drifter floats cleanly through deep powder, while Aspen snaps out of tight turns quick.",
        },
      ],
      cozy: [
        {
          ask: "Best pit stop in the valley?",
          answer: "The Outpost pumps for the sled, then straight inside to Celia's range and the stone hearth.",
        },
        {
          ask: "How do you warm up fast?",
          answer: "Hop off the sled, stand by a bright fire, and cook a hot portion if you visited Wade.",
        },
        {
          ask: "Do you ever take a horse?",
          answer: "Sure do. Gideon's stable crew sets a calmer pace when I want to spot birds in the trees.",
        },
      ],
      brisk: [
        {
          ask: "How do you cool overdrive?",
          answer: "Duck off the packed snow into deep powder and keep moving until the engine settles down.",
        },
        {
          ask: "Any blizzard riding tips?",
          answer: "Keep between the lit ropes, blue on your left and amber on your right. Steady wins it.",
        },
        {
          ask: "How is Sand Mountain today?",
          answer: "Fast up top, tricky if the left slope cracks. Stay sharp and keep your nose pointed clean.",
        },
      ],
    },
    sharedLines: [
      {
        ask: "Can sleds haul game?",
        answer: "Yep. Carry field-dressed game on your sled straight to Wade Mercer in Hahns Peak Village.",
      },
      {
        ask: "Can you hunt from a sled?",
        answer: "No way. Hunting is strictly on foot inside marked game grounds with the rifle from Bob's.",
      },
      {
        ask: "Where do I pack the rifle?",
        answer: "Upstairs at Bob's cabin on the walnut rack, while the sled weapon case sits in the garage.",
      },
      {
        ask: "Need a tag before hunting?",
        answer: "Yes, grab one species tag at a time from Nora at the Visitor Center. Never moose.",
      },
      {
        ask: "Seen Dale at the workshop?",
        answer: "Dale checked my runners this morning and tried to adopt a spare bolt out of my pocket.",
      },
      {
        ask: "How is the ice by the shacks?",
        answer: "Hard and fast, though Cal gets cranky if anybody clips his roof while chasing a shortcut.",
      },
      {
        ask: "Spot any Yeti tracks?",
        answer: "Tessa up at Lookout Chair says Yeti hops through open clearings. Keep binoculars handy.",
      },
      {
        ask: "Where can I cook my cuts?",
        answer: "Bring wrapped portions from the village butcher to a range and cook them nice and hot.",
      },
      {
        ask: "How does a Summit handle?",
        answer: "Heavy and steady. It shrugs off stray trunks better than a Comet, which prefers clean lines.",
      },
    ],
  },
  visitor: {
    firstNames: [
      "Elena", "Sam", "Priya", "Noah", "Audrey", "Leo", "Camille", "Ben",
      "Naomi", "Grant", "Lydia", "Felix", "Hannah", "Omar", "Phoebe", "Max",
    ],
    lastNames: [
      "Chen", "Bennett", "Holloway", "Tanaka", "Ortiz", "Fraser", "Kim", "Sullivan",
      "Wallace", "Kapoor", "Becker", "Diaz", "Hoffman", "Abbott", "Cruz", "Harper",
    ],
    jobs: [
      "Weekend Camper", "Wildlife Watcher", "Cabin Guest", "Ski Tourist",
      "Lake Sightseer", "Map Collector", "Birding Guest", "Lodge Traveler",
      "Winter Hiker", "Photo Hobbyist", "First-Time Visitor", "Holiday Guest",
    ],
    colors: [0x5aa9e6, 0xe58aa8, 0xf2a900, 0x2f8f83, 0x8a64b8, 0xd96b43, 0x4b77be, 0x46965d],
    hellos: {
      cheerful: [
        "Hello there. First winter visiting Steamboat Lake, and every postcard view looks real.",
        "Oh, hi. I cannot stop smiling at how bright the snow looks against Hahns Peak today.",
        "Good morning. Everyone in Hahns Peak Village waves like we have been neighbors for years.",
      ],
      wry: [
        "Packed three sweaters and still underestimated the breeze off Steamboat Lake.",
        "Thought I knew winter until I watched a moose ignore a whole row of sleds.",
        "My boots squeak with every step, so I am clearly not sneaking up on any wildlife today.",
      ],
      curious: [
        "Excuse me, local friend. I am trying to see every landmark from the Marina to The Bowl.",
        "Hello. Is it true people actually photograph Yeti and Bigfoot around these woods?",
        "Hi there. You look like you know this valley well. Mind sharing a local pointer?",
      ],
      cozy: [
        "Just stepped out from the lodge fire for a quick stroll. That pine smell is unbeatable.",
        "What a peaceful little town. Hot cocoa by the Outpost porch might be my new favorite habit.",
        "Slow afternoon walk suits me fine. Watching smoke curl from cabin chimneys feels like magic.",
      ],
      brisk: [
        "Whew, that mountain air wakes you right up. Glad I zipped my collar before leaving the lodge.",
        "Morning, walker. Trying to fit the Visitor Center, the Marina, and the village into one stroll.",
        "Crisp weather keeps a traveler moving. Every ridge around this lake looks sharp today.",
      ],
    },
    moodLines: {
      cheerful: [
        {
          ask: "What surprised you most here?",
          answer: "The wild horses out in the snow. Gideon showed me how to tell a Paint from a Friesian.",
        },
        {
          ask: "Enjoying Hahns Peak Village?",
          answer: "Love it. Wade's tin bells, Celia's warm range, and snow stacked thick on every roof.",
        },
        {
          ask: "Favorite landmark so far?",
          answer: "The shrink-wrapped boats at the Marina. Maren even gave the tallest snowdrift a name.",
        },
      ],
      wry: [
        {
          ask: "Try ice fishing yet?",
          answer: "Cal let me watch his bobber for a spell. We caught crisp air and a very smug magpie.",
        },
        {
          ask: "Met any stubborn wildlife?",
          answer: "A moose stood dead still while everyone waited politely. Clearly the mayor of the valley.",
        },
        {
          ask: "How are the snow trails?",
          answer: "Covered in happy sled tracks. I am sticking to my boots until I trust my steering.",
        },
      ],
      curious: [
        {
          ask: "Looking for legends today?",
          answer: "Yes. Tessa said binoculars are the trick to photograph Yeti or Bigfoot before they vanish.",
        },
        {
          ask: "What birds are on your list?",
          answer: "Bald eagle, great horned owl, and a little pine grosbeak. Binoculars help spot them high up.",
        },
        {
          ask: "What is at the Visitor Center?",
          answer: "Nora shares park notes and grants one species tag at a time for elk, black bear, or pronghorn.",
        },
      ],
      cozy: [
        {
          ask: "Best spot to warm up?",
          answer: "The Outpost fireplace. Stand by the fire, smell Celia's cooking, and watch the snow fall.",
        },
        {
          ask: "Tried the lodge food yet?",
          answer: "Had a hot burger and cocoa. Bram also showed me his wall of mismatched lost mittens.",
        },
        {
          ask: "Staying near the lake?",
          answer: "Over by the cozy cabins. Listening to the wind in the evergreens puts me right to sleep.",
        },
      ],
      brisk: [
        {
          ask: "Heading up the chairlift?",
          answer: "Taking Village Express to The Bowl, then Lookout Chair if my nose survives the breeze.",
        },
        {
          ask: "Walked over to the dam yet?",
          answer: "Just came back from Lake Dam. Watching Willow Creek wind below the snow banks is neat.",
        },
        {
          ask: "Packing light for the walk?",
          answer: "Just warm gloves, a map, and binoculars. Plenty to see without dragging heavy gear around.",
        },
      ],
    },
    sharedLines: [
      {
        ask: "How do hunting rules work?",
        answer: "Nora explained one tag at a time for elk, black bear, or pronghorn, on foot in marked grounds.",
      },
      {
        ask: "Where is the rifle kept?",
        answer: "Locals say the packed rifle stays upstairs at Bob's, and the sled weapon case is in the garage.",
      },
      {
        ask: "Are moose part of the hunt?",
        answer: "Not at all. Everybody here repeats the same rule, no moose, just give them plenty of room.",
      },
      {
        ask: "What does the village butcher do?",
        answer: "Wade Mercer takes field-dressed game brought in by sled and wraps portions to cook at ranges.",
      },
      {
        ask: "Can visitors use binoculars?",
        answer: "Best thing in my pack. Great for logging birds, wild herds, and hoping for a Bigfoot snapshot.",
      },
      {
        ask: "Where can I cook portions?",
        answer: "Ranges around the valley let you cook wrapped cuts hot, and fires nearby take off the chill.",
      },
      {
        ask: "Meet anyone interesting yet?",
        answer: "Dale showed me his jar of mystery sled bolts, and Maren told stories about summer boats.",
      },
      {
        ask: "How are the winter campers?",
        answer: "Cheery bunch by the state park tents. Their campfires glow bright against the snowy trees.",
      },
      {
        ask: "Seen Sand Mountain up close?",
        answer: "Only from across the basin. Riders say Aspen Bowl gleams bright whenever the sun breaks out.",
      },
    ],
  },
};

const PROCEDURAL_ROLES: readonly ProceduralRole[] = ["neighbor", "rider", "visitor"];

function isProcedural(role: Role): role is ProceduralRole {
  return role === "neighbor" || role === "rider" || role === "visitor";
}

function mix32(n: number): number {
  let x = n | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function normInt(n: number): number {
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function seededOrder(length: number, seed: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  let state = seed >>> 0;
  for (let i = length - 1; i > 0; i--) {
    state = mix32(state + 0x9e3779b9 + i);
    const j = state % (i + 1);
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}

function cloneTalk(lines: readonly Line[]): { ask: string; answer: string }[] {
  return lines.map(({ ask, answer }) => ({ ask, answer }));
}

function regularNeighbor(role: RegularRole, seed: number, turn: number): Neighbor {
  const spec = REGULARS[role];
  const siteHash = mix32(seed ^ (role.charCodeAt(0) * 0x45d9f3b));
  const helloIndex =
    turn === 0
      ? 0
      : 1 + mod(turn - 1 + (siteHash % (spec.hellos.length - 1)), spec.hellos.length - 1);
  const patternIndex =
    turn === 0
      ? 0
      : 1 + mod(turn - 1 + (siteHash % (REGULAR_PATTERNS.length - 1)), REGULAR_PATTERNS.length - 1);
  const pattern = REGULAR_PATTERNS[patternIndex];

  return {
    id: spec.id,
    name: spec.name,
    job: spec.job,
    color: spec.color,
    hello: spec.hellos[helloIndex],
    talk: cloneTalk(pattern.map(i => spec.lines[i])),
  };
}

function proceduralNeighbor(role: ProceduralRole, seed: number, turn: number): Neighbor {
  const spec = PROCEDURAL[role];
  const roleSalt = (PROCEDURAL_ROLES.indexOf(role) + 1) * 0x27d4eb2d;
  const base = mix32(seed ^ roleSalt);

  const first = spec.firstNames[mix32(base ^ 0x11a3b5c7) % spec.firstNames.length];
  const last = spec.lastNames[mix32(base ^ 0x29c7e1f3) % spec.lastNames.length];
  const job = spec.jobs[mix32(base ^ 0x4f3b9a1d) % spec.jobs.length];
  const color = spec.colors[mix32(base ^ 0x6d2b79f5) % spec.colors.length];
  const mood = MOODS[mix32(base ^ 0x517cc1b7) % MOODS.length];

  const moodHellos = spec.hellos[mood];
  const helloBase = mix32(base ^ 0x7a1c3e59) % moodHellos.length;
  const hello = moodHellos[mod(helloBase + turn, moodHellos.length)];

  const pool: Line[] = [...spec.moodLines[mood], ...spec.sharedLines];
  const order = seededOrder(pool.length, mix32(base ^ 0x3c6ef372));
  const count = 3;
  const talk: Line[] = [];
  for (let i = 0; i < count; i++) {
    talk.push(pool[order[mod(turn * count + i, order.length)]]);
  }

  const siteTag = seed < 0 ? `n${Math.abs(seed)}` : String(seed);
  return {
    id: `${role}-${siteTag}-${first.toLowerCase()}-${last.toLowerCase()}`,
    name: `${first} ${last}`,
    job,
    color,
    hello,
    talk: cloneTalk(talk),
  };
}

export function neighbor(role: Role, site: number, visit: number): Neighbor {
  const seed = normInt(site);
  const turn = Math.max(0, normInt(visit));
  return isProcedural(role)
    ? proceduralNeighbor(role, seed, turn)
    : regularNeighbor(role, seed, turn);
}
