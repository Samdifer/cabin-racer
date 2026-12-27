# Cabin Racer arcade

The hosted game keeps the names, best runs and earned achievements for two riders in each returning browser. Changing a name renames that seat on every board. A second browser can use the same display name. Clearing browser cookies loses access to the old seats. The local field guide, rod purchases, balance and settings stay on the device.

The browser calls the game's own server. The server checks the game session and supplies an anonymous owner. Only the server can call the Convex HTTP endpoint. Set a different `ARCADE_SERVER_SECRET` for each deployment and keep it in that deployment’s environment and the matching game server. Never put it in a browser bundle. The database has no public query or mutation for sending scores.

A timed finish can earn two records. The time board stores the fastest run and the points board stores the highest-scoring run. Each record includes both values from that one run. Free ride has only a points board. Each board keeps one record per rider and shows up to ten. Names can repeat. Equal times favor more points, equal points favor faster times, and an exact tie favors the older record. The game reports results. The server checks their shape and limits without simulating the race.

## Verification

Use the game’s Bun and TypeScript tools and the Convex version in [package.json](package.json). From this directory, `bun run test` compares the course list, species and badges to the game and checks validation and retry behavior. `bun run typecheck` checks the functions, generated bindings and tests.

Keep the generated files in `convex/_generated` together. After changing the schema or functions, regenerate the bindings with the Convex CLI on the dedicated Cabin Racer development project. Test a repeated finish, both seats, identical names in separate browsers, an older rename, an offline result, a rod purchase and a discovery before switching a release to production. Use only the development deployment for test scores.
