# Serendipity: Corps of War

A standalone 3D tactical battle prototype with solo skirmishes and **1v1, 2v2, 3v3, or 4v4 online battles**. Each player commands a separate corps: up to ten military units plus a commander. A full 4v4 match can contain 80 military units and eight commanders.

The WebGL battlefield displays individual infantry, mounted cavalry, cannon batteries with crews, support wagons, standards, shadows and firing smoke. Troops form visible lines, columns, squares or open order. Figures represent regiment strength rather than independently simulated soldiers: a full infantry regiment displays 48 figures and full cavalry 18. They disappear proportionally as HP falls. Combat, unit ownership and networking still run at regiment level.

The HUD floats over the full field. Unit details appear only when selected; the minimap and camera controls remain accessible. Graphics and models are original procedural geometry, with locally bundled Three.js. A WebGL 2 capable browser is required.

## Run

Requires Node.js 20 or newer; Node.js 22 is recommended.

```sh
npm ci
npm start
```

Open **http://localhost:4173**. On Windows, `Launch Serendipity.bat` installs dependencies if needed and starts the game. Keep its server window open while playing.

For friends on the same LAN, share `http://YOUR-COMPUTER-LAN-IP:4173`. The server listens on `0.0.0.0` by default. Windows may require permission for inbound Node.js connections. Internet play needs an HTTPS Node hosting service as described below.

The original static Sites preview runs solo battles. It cannot run this Node multiplayer server. GitHub Pages also cannot host this server.

## Play online

1. Open the game on the running Node server and choose **Play online**.
2. Enter a commander name. Create a room or join using its six-character room code.
3. Choose a team and customize your corps. Teams must be equal, with one to four players each.
4. Every commander marks **Ready**. The host chooses **Start deployment**.
5. Deploy on the western field for the blue team, or eastern field for the red team. Each player marks **Deployment ready**.
6. The server starts the battle when all players are ready. You can only command your own corps.

Use **Copy invitation link** to invite friends. Online matches run at normal speed; menus do not pause them. After a battle, the host can open a rematch.

Temporary disconnects preserve the player's seat and last orders. Automatic reconnection restores the same corps. After refreshing, choose **Resume previous seat** in the same browser tab. The resume secret is stored in that tab's session storage and never included in room snapshots. Opening the same seat elsewhere replaces the old connection. Explicitly leaving during battle withdraws that player's units.

Rooms are invitation-code sessions without accounts, rankings or matchmaking. This prototype validates ownership, commands, team limits and corps composition; it is not a competitive anti-cheat platform. Disconnected lobby seats expire after 90 seconds; completely disconnected rooms expire after ten minutes. State lives in server memory and is lost on restart or redeploy.

## Internet deployment

Deploy this repository as a **Node web service**, rather than a static site. `render.yaml` and a Dockerfile are included.

On Render, connect the GitHub repository and create a Blueprint from `render.yaml`, or configure a Web Service with:

| Setting | Value |
| --- | --- |
| Runtime | Node.js 22 |
| Build command | `npm ci --omit=dev` |
| Start command | `npm start` |
| Health endpoint | `/health` |
| Instances | 1 |

Use the host's HTTPS URL for both the game and WebSocket connections. The server reads the provider's `PORT` variable; HTTPS termination is handled by the host. The blueprint requests the free plan; confirm its current availability and limits in your hosting account before deploying. Sleeping services and deploys interrupt matches.

Each room belongs to one in-memory server instance. Do not scale across multiple instances without adding shared room routing/state. The server caps rooms at 100 and limits connections and command rates; production capacity still needs load testing.

For a separate frontend, list its exact origin in the server's comma-separated `ALLOWED_ORIGINS` environment variable, then enter the HTTPS Node origin in the game's online panel. Other origins are rejected by default. Opening the Node URL directly is the simplest setup.

References: [Node deployment](https://render.com/docs/deploy-node-express-app), [WebSockets](https://render.com/docs/websocket).

## Controls

- Click a unit or roster card. Shift-click adds units; drag empty ground to select a group.
- Right-click ground to move, or an enemy to attack. Order buttons also work with a destination click.
- `M` move, `A` attack, `C` charge, `H` hold, `R` withdraw, `V` ability, `F` formation, `Escape` cancel.
- Solo only: `Space` pauses; `1`, `2`, `3` set speed. Online speed and pause are server controlled.
- Select your commander flag to move its command aura. Your units appear blue, teammates green, and enemies red.
- Scroll to zoom. Middle-drag or arrow keys pan; Alt-drag or Q/E rotates. Double-click a regiment or use Focus to inspect it. Overview fits the field; Reset view restores the default camera. Click the minimap to recenter.
- Labels toggles unit names. Performance quality disables shadows and lowers resolution for slower graphics hardware.
- The in-game **Field manual** documents class abilities and prototype rules.

## Roster and rules

The 13 classes, base stats, original-block corps conversion rule, wagon stock and class perks follow the user-supplied *Corps System: Expanded Illustrated Roster* (nine pages). Converted blocks use the smaller of their original allocation and destination capacity: full infantry has ten slots, full cavalry eight, and full artillery/support six. Wagons share artillery capacity. No chained conversions, partial conversions or refilling lost slots.

The supplied roster labels most non-HP values as playtest proposals. Added command auras, fatigue, terrain, formations, flanking, fire obstruction, charge interruption and victory rules are documented in the Field manual. The commander is an untargetable marker because commander HP is undefined. No campaign or weather simulation is included. Multiplayer deployment uses a grid within each commander's lane to give visible formations room.

Portraits were extracted from the supplied roster. Source rights remain with their owners; review them before distributing artwork publicly. No Master of Command code, executable or artwork is included.

## Development

```sh
npm run check
npm test
npm run build
```

Checks cover solo mechanics, corps validation, eight-player limits, ready checks, ownership, both teams, deployment restrictions, host migration, reconnect, victory/rematch, room expiry, eight real WebSocket clients, camera projection/picking and geometry for every 3D unit class. The build command bundles Three.js locally; the committed vendor bundle lets a production server start without development dependencies. Three.js's MIT license is included in `dist/vendor/THREE-LICENSE.txt`.

| File | Purpose |
| --- | --- |
| `dist/data.mjs` | Roster, presets, capacity, terrain |
| `dist/engine.mjs` | Shared combat simulation |
| `dist/app.mjs` | Canvas renderer and controls |
| `dist/battlefield.mjs` | WebGL scene, animated formations, camera, terrain, smoke and minimap |
| `dist/fieldmath.mjs` | Shared terrain and visual formation calculations |
| `dist/battlefield.css` | Full-screen battle HUD |
| `fieldmath.test.mjs` | Camera, formation and model geometry checks |
| `dist/multiplayer.mjs` | Browser transport and reconnect |
| `rooms.mjs` | Lobby, command validation and ownership |
| `server.mjs` | HTTP/WebSocket server and simulation loop |
| `test.mjs` | Solo gameplay checks |
| `multiplayer.test.mjs` | Multiplayer rules and real-socket integration |

No credentials are required in source. `.env` files and `node_modules` are ignored.
