# Rebuild Sand Mountain and Whole Valley Realistic

The game ships with the terrain and trail files. You need these steps only to change the survey.

## Inputs

Use Python 3 with NumPy, SciPy, tifffile, rasterio, pyproj, Shapely 2, and requests. Keep the source cache outside the game.

The valley builder still needs the original survey files. They are separate from the game download.

- In `~/.cabin-racer-valley`, keep `osm/valley.json`, `trails.json`, `dem/rect.tif`, and the `dem/far-*.tif` tiles.
- Keep `shots/real-osm.json` in the project.
- Point `RAW` at the folder with `sand/dem-near.tif`, `sand/dem-far.tif`, and `hahns/dem-far.tif`.

## Rebuild the survey

1. From the game root, choose the cache and raw tile folders. Use a new cache to fetch fresh trail and forest data. Keep the cache to repeat the build with the same inputs.

```sh
ROOT="$PWD"
RAW="$ROOT/geo/raw"
CACHE="$HOME/.cabin-racer-valley/survey"
mkdir -p "$CACHE"
cd "$CACHE"
```

2. Fetch the sources. The scripts write `sand-dtm-2p5m.npz`, `forest.npz`, and the `trail-source` folder. The elevation script reads windows of the USGS tiles over HTTPS.

```sh
python "$ROOT/tools/survey/fetch_elevation.py"
python "$ROOT/tools/survey/fetch_forest.py"
python "$ROOT/tools/survey/fetch_trails.py"
```

3. Build `src/trails.json` and check `trail-source/coverage.md`. The check compares points every 5 m with the source lines inside the game map. Some roads double as winter trails.

```sh
python "$ROOT/tools/survey/trails.py"
python "$ROOT/tools/survey/coverage.py"
```

4. Build `src/real.bin`, `assets/sand.bin`, and `src/routes.json` together. Check that the three race routes stay on course. The older `geo/bake.py sand` would overwrite the new trees and terrain.

```sh
cd "$ROOT"
python tools/real.py "$CACHE" "$RAW"
bun test test/real.test.ts test/trails.test.ts test/packTrails.test.ts
```

5. Rebuild the map previews with Chrome, then pack the new previews into the game.

```sh
bun tools/pack.ts
bun tools/postcards.mjs real sand
bun tools/pack.ts
```

## Sources and limits

- [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) provides bare ground in metres above NAVD88. The Northwest Colorado project (2020–21) supplied all 1 m elevations for this build. The 2024 gap survey is a fallback when a source tile has missing cells. The builder averages them into 2.5 m samples, then fits the game grids at true height. The race keeps its own jumps. Only the marked game climbs have graded approaches to the south summit.
- [LANDFIRE 2024](https://landfire.gov/) provides canopy cover, canopy height and vegetation type on a 30 m grid. Source agencies are USGS, the USDA Forest Service and the U.S. Department of the Interior. The game places trees within those cells and varies their heights between 3 and 28 m around the local canopy estimate. Height, cover and forest type influence trunk and crown width. Individual trunk sizes and locations are estimates. Sand Mountain and land near roads get more trees than distant woods. The cabin yard has its own trees. Both courses sample the same cell candidates before clearing roads, buildings and starts. A 0.28 m inset keeps each trunk inside its forest cell when the game rounds its position to thirds of a metre.
- The derived trail database [trails.json](../../src/trails.json) includes data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), [USDA Forest Service](https://data.fs.usda.gov/geodata/edw/) roads and trails, and [Colorado Parks and Wildlife COTREX](https://www.arcgis.com/home/item.html?id=168fccb0583f42f1afe57de6c9ce846d) data provided as is, without warranty. The derived database is available under the ODbL.
- Coordinates are metres east and north of 40.784977° N, 106.976053° W. Game z points south. The elevation grid has 2,141 columns and 2,561 rows. Its northwest pixel centre is 8,000 m west and 700 m north of the origin. Each column steps 2.5 m east and each row steps 2.5 m south. The local projection treats NAD83 and WGS84 as coincident, with about a metre of horizontal uncertainty. Where surveys disagree, the builder favours OpenStreetMap and retains distinct branches. Restricted lines identify private or closed segments in the sources. Use current official maps and regulations for real travel. The game does not establish access, winter use, or safety.
