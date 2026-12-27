# Web edition

The web build uses one Vercel function. Opening `/` loads the game without a password. Each visit renews one signed, secure, host-only cookie for up to 400 days. Browsers can shorten that lifetime. A missing or altered cookie gets a new anonymous identity. Requests for files and `HEAD /` never create a rider.

The game page and every manifest file except audio are open to anyone. Leaderboard requests need a valid signed cookie, and the server derives the owner from it. The page is marked `noindex`.

The public source includes effects and voices. The hosted edition also has a licensed score and radio. For `audio/*` files, the server uses browser fetch metadata to reject direct navigation and requests from other sites with HTTP 403. Older browsers that omit `Sec-Fetch-Site` need the rider cookie for playback. That fallback also allows direct links in those browsers. The check discourages hotlinking. It provides no copy protection. Sound effects and music in the `.bin` bundles remain available with the game.

Each Vercel instance limits arcade requests per rider. It also limits writes per IPv4 address or IPv6 /64 network to a burst of 480, replenished by 12 per second. This leaves room for groups on one Wi-Fi network. A busy connection can delay posting results. It does not block game entry or leaderboard reads.

An anonymous browser tag separates local saves and pending results. Riders from the earlier password release keep their cookie, tag and records. The server ignores their old pass cookie. Changing the signing secret breaks the connection with every existing rider profile. Avoid rotating it during an ordinary release. Local storage holds game progress, so changing browsers will not transfer gear.

## Package

Run `bun install --frozen-lockfile` in the game checkout. The included `assets` folder is sufficient for this build. Leave `assets/radio.json` empty (`[]`) unless you supply the corresponding audio files under `radio/`. Use a dedicated, linked Vercel project directory outside the checkout. Pass an absolute path to a **new** output directory. The packer refuses to replace an existing build.

```sh
bun run typecheck
./node_modules/.bin/tsc -p web
bun test --timeout 60000
bun web/pack.ts "$PROJECT/.vercel/output"
```

The package includes the server and its manifest. It has no public static game directory. It uses Node.js 24 and keeps each response below Vercel’s size limit. The client loads the menu first and requests terrain after a level is chosen for play. Run `bun tools/pack.ts` separately for the standalone edition.

## Configuration

Set three encrypted server variables in the dedicated project. Keep their values out of the checkout, browser and build output.

| Variable | Value |
|---|---|
| `CABIN_SESSION_SECRET` | Stable random signing key. The game page answers 503 without it. |
| `CONVEX_SITE_URL` | HTTPS site URL for the matching [Convex arcade](../arcade/README.md) |
| `ARCADE_SERVER_SECRET` | Server credential for that deployment only |

Use different arcade credentials for development and production. Deploy the [backend](../arcade/README.md) before pointing a release at it. Deploy only the reviewed prebuilt output from the linked directory. Keep the source checkout, videos, test evidence and credentials out of the upload.

## Release checks

1. In a fresh browser, open a map link and confirm the game loads with one rider cookie and the right map. Reload and confirm the cookie stays the same. Check that a browser from the previous release keeps its riders. Send a leaderboard request without the cookie and confirm it gets a 401.
2. Confirm that all ten map previews work before the first terrain request. Open the cabin, switch maps, check dialogue and sound effects, and reopen the game in the same browser. In the public build, check that no radio controls appear. On a build with songs, check playback with cookies blocked and confirm direct navigation to a `/radio/` file gets a 403.
3. With the development database, name both riders, finish a timed race, end a free ride offline, then reconnect. Verify the time, score and achievements from a second browser. Check that the old name and queued results do not follow a new identity.
4. Confirm the production database and game server match before sharing the site. Test reads on the production boards. Keep practice results on the development deployment.
