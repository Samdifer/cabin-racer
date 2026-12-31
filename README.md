# Cabin Racer

[Play now](https://cabin-racer.vercel.app/) · [iPhone setup video](https://brick-trails-cabin.vercel.app/cabin-racer/iphone/) · [Watch the trailer](https://youtu.be/E79ZjSCJ4GI) · [Project stats](https://brick-trails-cabin.vercel.app/cabin-racer/wrapped/) · [Player guide](GUIDE.md)

[![A pack of snowmobiles racing through the snow at Steamboat Lake](site/public/cabin-racer/share.jpg)](https://brick-trails-cabin.vercel.app/cabin-racer/)

Race snowmobiles around Steamboat Lake, Colorado. Choose **Race** for Quay Loop with steering assist on. **Quick Play** starts a lap of Lake Launch. Try a roll on the first jump, race a friend in split screen, or head out in **Free Ride** to fish, spot wildlife and fly over the dam.

The game runs in a WebGL 2 browser. Play on a keyboard, a PS5 controller, an iPhone or an iPad. The [online game](https://cabin-racer.vercel.app/) has global leaderboards. Local builds save progress in your browser.

In **Whole Valley Realistic**, pick a **Free ride start** at the cabin, [Sand Mountain](https://cabin-racer.vercel.app/?enter=ride&start=sand#real) or [Steamboat Lake Outpost](https://cabin-racer.vercel.app/?enter=ride&start=slo#real). Ride the western trails through Mill Creek, or park at SLO and walk into the store and restaurant. Open the map and choose **Guide to** for a direction and distance.

Start at [Bob's cabin](https://cabin-racer.vercel.app/?enter=ride&start=cabin#real) to explore the garage, visit the neighbors, or head out with binoculars. Choose **Place pin** on the map to keep a waypoint in view as you walk, ride, or fly. Each split-screen player gets a separate pin.

## Build and play

Install [Bun](https://bun.sh/), then run these commands from the project root.

```sh
bun install --frozen-lockfile
bun run pack
```

Open the resulting **Cabin Racer.html** in your browser. The HTML file contains the game, maps, voices and sound effects. You can also run `bun tools/local.ts` and open [localhost:8791](http://localhost:8791/).

The commercial score and radio tracks stay in the hosted edition. The game builds here without those files, a developer account or server credentials.

## First lap

| Action | PS5 controller | Keyboard | Touch |
| --- | --- | --- | --- |
| Accelerate | R2 | W | Go |
| Brake | L2 | S | Brake |
| Steer | Left stick | A / D | Left thumb |
| Boost | Cross | Left Shift or C | Boost |
| Drift or roll | Circle or R1 | Space | Drift |
| Map | Touchpad, PS, or Create | M | Map |

Clicking the left stick leaves the map alone. Use Create if the browser reserves the center buttons.

On a phone, place your left thumb in the steering area. Slide a little for small corrections and farther for tight turns. After a wide swipe, the steering center follows your thumb. Slide back toward the center or lift your thumb to go straight.

See the [full controls](GUIDE.md#controls) for two players, skiing, flight and duels. **Ride school** teaches the basics on the snow.

## Work on the game

The simulation and Three.js rendering live in [src](src/). The project includes the packed [terrain and audio](assets/), [map preparation scripts](geo/), [build and playtest tools](tools/) and [landing page](site/public/cabin-racer/). The [web edition](web/README.md) and [leaderboard service](arcade/README.md) have separate setup guides.

```sh
bun run typecheck
./node_modules/.bin/tsc -p web
bun test --timeout 60000
```

After packing, run `bun tools/play.ts solo split` with Chrome installed to exercise both modes and capture screenshots. For leaderboard development, run `bun install --frozen-lockfile` in `arcade/` and follow its verification guide.

## Credits

The [Sand Mountain surveys](tools/survey/README.md) combine USGS 3DEP elevation, LANDFIRE forest data, USDA Forest Service and Colorado Parks and Wildlife trails, and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the Open Database License. The fictional hunting areas use [Colorado Parks and Wildlife unit maps](https://www.arcgis.com/home/item.html?id=168fccb0583f42f1afe57de6c9ce846d). The [map notes](GUIDE.md#where-the-land-comes-from) cover the land records, aerial references, and building photos. The maps are for play only.

See the [recording credits](CREDITS.md) and the font licenses for [Barlow](site/public/barlow-license.txt) and [Barlow Condensed](site/public/barlowcondensed-license.txt).
