# Serendipity: Corps of War

## Browser-hosted multiplayer — 0.12.0

The static game runs on GitHub Pages. In **Play online**, choose **Browser host**, enter a name, and host a room. Create one invitation per friend, send its link, then paste and accept their connection reply. Friends open the link, enter a name, and make a reply. Ready every player, start deployment, then mark each corps deployed. Up to four players per side retain independent corps ownership.

The hosting tab runs the authoritative battle in a dedicated Worker. Guests connect through native encrypted WebRTC data channels; no Render server, hosted signaling service or TURN relay is used. By default Google STUN discovers direct internet routes. The **Same network only** checkbox skips STUN. Some NATs/firewalls cannot connect without a relay; this version reports failure rather than using a paid fallback. Players still use their own internet data and the host uploads snapshots to every guest. GitHub Pages has its own free-service limits.

Keep the hosting tab open and the machine awake. Closing or refreshing it ends the room; there is no host migration or browser checkpoint recovery. To reconnect a guest, create a fresh invitation and complete the reply exchange in the original guest tab; its saved seat resumes automatically. Logical host/GM handoff does not move the physical hosting browser. Ending the hosted room disconnects every guest. Self-hosted Node/WebSocket play remains an optional transport.

Verification: [browser-host results and limits](docs/verification/peer/README.md). Publishing the `gh-pages` branch does not suspend an existing Render service or cancel existing charges. Suspend that service in Render if it should stop serving traffic.

## Individual soldier combat — 0.11 foundation

This release adds persistent infantry and cavalry rosters, individual ammunition, wounds and named casualties, full three-rank volleys, moving frontline replacements, bayonet opponents, named artillery crews, fatigue and prolonged morale-driven engagements. Guns require two crew at their assigned station; walking replacements cannot fire an unready gun. Health in the inspector retains fractional injuries instead of rounding a casualty back to full health.

The existing original GLB models, GPU crowd animation, [model studio](dist/studio.html), multiplayer ownership and reconnect handling remain part of the game. The sections below preserve earlier feature history. Latest checks and limits: [release verification](docs/verification/release-0.11/README.md), [combat verification](docs/verification/combined/README.md) and [performance investigation](docs/verification/performance/README.md). Eight simultaneously rendered clients on the shared test machine remain below the performance target; this release does not claim that stress case is solved.

Run `npm ci` then `npm start`, and open the server address printed in the terminal. The studio is at `/studio.html` on the same server. Multiplayer clients and hosts must both use protocol 10; reload old tabs after deployment. `/health` identifies version 0.12.0, the protocol and the Render commit when available when using the optional Node server.

Verification and limits: [test results](TEST_RESULTS.md), [performance measurements](PERFORMANCE_REPORT.md), [bug report](BUG_REPORT.md), [changelog](CHANGELOG.md), [development roadmap](DEVELOPMENT_ROADMAP.md), [asset licenses](ASSET_LICENSES.md).

Optional local recovery: set `ROOM_STATE_PATH` to a private writable path outside `dist/`. Checkpoints are written every five seconds and on graceful shutdown. They contain resume secrets and must not be published. This does not provide durable cross-deployment storage on an ephemeral filesystem. By default no checkpoint file is written.


A standalone 3D tactical battle prototype with solo skirmishes and **online battles with 1–4 players per side, including unequal teams**. Each player commands a separate corps: up to ten military units plus a commander. A full 4v4 match can contain 80 military units and eight commanders.

The WebGL battlefield displays individual infantry, mounted cavalry, cannon batteries with crews, support wagons, standards, shadows and firing smoke. Troops form lines, columns, squares or open order. A full infantry regiment has 240 identified soldiers, cavalry 100 riders, and a battery six guns with 18 crew. The default first three infantry ranks fire 180 muskets. Individual wounds, cartridges, reload deadlines, named impacts and replacement movements determine the surviving formation; regiments remain the command and ownership unit. Positions and GPU poses are reconstructed from compact authoritative records rather than streaming thousands of transforms.

The HUD floats over the full field. Unit details appear only when selected; the minimap and camera controls remain accessible. Graphics use original generated GLB meshes and authored procedural scenery, with locally bundled Three.js. A WebGL 2 capable browser is required.

## Version 0.9: abundant ammo, active abilities and command HUD

Infantry starts at **250/250**, cavalry at **200/200**, and artillery batteries at **300/300** ammunition. These are regiment/battery discharges; one counter is spent per shot/volley, not per rendered soldier. Melee-only cavalry retain their melee role and cannot fire despite their ammo reserve. Ammunition wagons carry 12,000 stock and medical wagons 600 treatment stock.

The battle interface now has a silver/navy command frame, a parchment unit inspector on the left, allied/enemy strength balance at the top, and portrait cards below with green strength, gold morale and blue ammo bars. Cards show personnel/gun counts and LOW AMMO / NO AMMO / SHAKEN / ROUT warnings. The inspector shows exact ammo and ability readiness, range requirements, remaining grenade volleys, active time and cooldown. Ability details expand on demand.

**Combat mode:** use Ranged / Melee below the portraits or the inspector selector. **B** toggles the selected group. Melee orders close past musket range and disable normal shooting; automatic close-contact melee remains. Guns keep ranged mode and melee-only cavalry keep melee mode. **R** toggles double-time (50% faster at greater stamina cost); **X** now withdraws. WASD/QE camera controls remain. Numpad +/- changes solo speed; **Shift+F** or Cinema toggles the cinematic view. Online speed/pause remain server-controlled.

Every roster class now has an active ability, with server-validated ownership and availability:

- Line: arm a stronger stationary volley; cooldown starts on discharge.
- Light: toggle open-order Skirmish and automatic fallback from enemies within 16 units, while facing and firing at them.
- Grenadier: three grenade volleys, 12-unit forward cone, 25-second cooldown; a visible arcing throw and delayed blast hit enemies within 4 units. No friendly fire. This is a Serendipity gameplay adaptation.
- Guard: restore 10 morale to two nearby allies within 12 units.
- Hussar / Cuirassier / Lancer: timed mobility or charge powers with stamina costs.
- Carabiner: 12 seconds of faster reload, including while riding.
- Field Cannon: forward-cone canister up to 16 units; loaded/deployed battery required.
- Heavy / Howitzer: arm a stronger next shot; howitzer barrage has a wider blast.
- Supply / Medical: manually restore up to 75 ammo / 24 HP to an eligible ally within 12 units. Automatic 50-ammo / 12-HP deliveries continue within 8 units every 20 seconds. Finite stock, caps and per-recipient treatment delays prevent instant stacking.

Formation dragging now displays bright terrain-following troop ghost markers, a facing arrow and a files/ranks/width caption. Lines and markers render above terrain/fog rather than disappearing into ridges. Preview rendering is capped at 2,048 points for predictable cost. Existing movement and custom frontage orders remain server-authoritative. Grenades and effects use existing bounded projectile/particle rendering. Protocol 7 requires Ctrl+F5 after deployment.

Visual reference: the user-supplied battle HUD screenshot. Tactical inspiration reviewed in the [unit guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3594434716); the rules and numeric balance above are original Serendipity prototype settings. Campaign economy/stances are outside this standalone battle update.

## Version 0.8: five national identities

Choose Great Britain, the Austrian Empire, the Russian Empire, the French Empire or the Kingdom of Prussia. Solo muster provides your nation and enemy nation selectors. Online, each commander chooses a nation independently before Ready; allied corps can represent different nations. The server locks identity when ready, preserves it on reconnect and applies it to each regiment and escort. Nation choice changes appearance only; all existing class stats and corps capacity rules are retained.

Battlefield models use national coats, facings, trousers, cavalry dress and distinct shako, kiwer, busby, bearskin, czapka, helmet and bicorne shapes. Artillery crews and command staff inherit their corps identity. Standards have simplified national/regimental motifs; relationship colors remain on labels, HP bars, selection and minimap. Bounded corpse rendering retains the fallen corps' nation. Models remain shared instanced low-poly geometry.

Sixty new painted portraits (12 per nation) cover infantry, cavalry, commanders, gunners and support. The three artillery classes share their nation's gunner portrait. Full generated atlases are retained locally in `../portrait-source-art/`; optimized game assets are in `dist/assets/portraits/nations/`. Built-in image generation prompts are saved in that folder's `PROMPTS.md`.

These are representative early-1810s-inspired identities, not a regiment-by-regiment historical database. The reference sheets supplied by the user include fictional Neuhessland examples; those were used for presentation/detail, not treated as uniforms of all five historical nations. Generic gameplay slots are retained: British armored cavalry uses heavy-dragoon dress, and its lancer slot is a later-style visual adaptation. Standards are simplified and do not claim exact regimental heraldry. Uniform background references: [British painting guide](https://www.baccus6mm.com/_paintingguides/NAP_Britain.pdf), [French infantry dress](https://www.vestes-bellica.com/en/focus-areas/the-french-army/the-uniforms-of-the-french-army-under-napoleon-i-1800-1815-the-line-infantry-part-i), and the supplied uniform sheets.

GM reinforcements include their own nation selector. Transferring control preserves the regiment's national identity. Existing fog, unequal teams and independent GM seating continue to apply. Protocol 6 requires a hard refresh after deployment.

## Version 0.7: larger battles, morale and independent Game Master

The field is now **480 × 320** (four times the previous area), with scaled terrain/town locations. Artillery range is Field 140 / Heavy 190 / Howitzer 160 field units. Line and Light Infantry models and generated portraits now wear Napoleonic-style shakos; Light Infantry wears green. Infantry tracks in-cone targets with its weapon rather than rotating its whole formation merely to shoot.

**Controls:** WASD moves the camera; Q/E rotates it. Attack moves to **T** to avoid the A-camera conflict. A right-click orders movement/attack; holding right-click and dragging reshapes the selected frontage. **Alt + left-drag** translates a group while retaining spacing and facing. Normal multi-selection moves/deployments form a spaced line with a shared clamped center, avoiding convergence at map edges. Middle-drag pans; Alt + middle-drag rotates. North ↑ restores a stable heading.

Squares can fire through 360 degrees. Select Volley or Section fire in the inspector, or hold fire with the existing toggle. Line/Guard/Grenadier reload is 18 seconds; Light Infantry is 20. Section fire halves shot strength and uses a shorter interval with a smaller audible volley. Reload poses follow discrete priming/loading/ramming/ready stages rather than rapid arm oscillation. Casualties continue to trigger nearest-slot reforming. Close proximity triggers melee automatically.

Morale loss now includes casualty shock, stronger gunfire/charge pressure, fatigue and existing command/formation protection. Wavering is shown on labels and in the inspector. Routers can rally after eight seconds near their commander if no enemy is within 18 units; continued damage can shatter them permanently. Entirely broken armies still lose the battle.

**Multiplayer:** each side may have 1–4 players, including 1v2, 1v3 and 2v4. Enabling Host is Game Master moves the host to a separate, noncombat seat; up to eight combat players plus the GM may join. The GM has no starting corps or escort. Ready locks corps/team choices; unready to edit. Battlefield interaction is blocked before the match and until the player is ready. Readiness and ownership rules are also checked on the server.

The separate GM panel can place a rectangular deployment zone for either side during deployment (choose width/depth, then click its center). Zone edits reset that side's deployment readiness, and all regiments must be inside their zone before deployment can finish. Zones lock when battle starts.

**Fog of war:** the GM can toggle it in the GM panel. Distance-based visibility uses friendly live formations and their range. Player snapshots withhold unseen enemy units, commanders, effects and corpses; the GM retains full state. A dark ground layer visualizes unexplored space. This is distance-based visibility, not a full terrain-occlusion/reconnaissance simulation.

**Animation limitation:** Unity was not found in the standard installation locations checked. Original Master of Command rigs/clips have not been converted or imported. This update continues to use Serendipity's procedural browser poses; it does not claim Unity-quality animation or a Unity engine migration. Extracted proprietary code/animation data remains local and is not shipped.

References reviewed for battle design: https://www.barreldrill.com/master-of-command-review/ and https://en.wikipedia.org/wiki/Napoleonic_tactics . These inform the design; the numeric rules here are Serendipity playtest values. Protocol 5 requires a hard reload after deployment.

## Version 0.6: directional combat and formation command

Infantry and artillery use **forward firing sectors** rather than omnidirectional range checks. Line infantry has a 90-degree cone, Light Infantry about 130 degrees, direct-fire cannons 60 degrees and howitzers 135 degrees. Cavalry keeps circular targeting; **Carabiners and Cuirassiers fire while moving**. Direct fire checks intervening ridges and friendly formations. Attack orders turn toward targets; selected units show their firing sector and target line. The narrow rectangle around infantry marks formation selection, not firing range.

New playtest ranges in field units: Line 28, Light 40, Grenadiers 24, Guard 30, Cuirassier 16, Carabiner 24, Field Cannon 70, Heavy Cannon 95, Howitzer 80. These are tuned Serendipity rules, not claimed to be historical metre measurements or copied Unity balance.

**Shape formations:** select troops, hold **Shift and right-drag** across the ground to set line length and facing. Troops face to the right of the drag direction. Use **Draw formation** then sketch a frontage for a curved/custom arrangement. Line, column, open, square, wedge and crescent presets are available. Multiple selected regiments divide the frontage. Soldiers gradually move to nearby assigned positions, reducing crossings. During battle, regiments move to the new frontage; deployment places them immediately. Online gestures are validated on the server, and other players see the same layout.

**Camera/minimap:** default north-up view; Focus preserves heading. Middle-drag and arrows pan in consistent screen directions. North ↑ restores heading and pitch; rotate buttons change heading by 15 degrees. The correctly proportioned minimap shows towns, unit facing and the real projected camera footprint, supports pointer dragging, and clamps navigation to the battlefield.

Infantry and cavalry now have articulated arms/weapons with **aim, fire/recoil, lower/reload, bayonet thrust and sabre attack** poses, plus marching legs. Mounted shooters turn weapons toward their target independently of travel direction and swap to sabres in melee. Regiments include an officer, standard bearer and drummer; their roles are visual staff, not separately simulated characters. Fourteen original painted portraits replace the SVG illustrations. Final assets and generation prompts are in `dist/assets/portraits/`; source PNGs remain in the local workspace's sibling `portrait-source-art/` directory.

**Commanders are units:** each commander controls an escort of **20 elite cavalry**, with HP, morale, movement, attack and charge orders. Escorts can be shot, fight, rout and fall; losing an escort removes its command aura. They are separate from the regular corps slots and do not prolong an otherwise lost battle. **Casualties leave bodies**, capped at 500 visual records per battle. Detailed weapon animation is restricted to nearby troops and distant models stay simplified. This is a lightweight instanced animation/state implementation, not full skeletal Unity animation or ragdoll physics.

Local reference inspection extracted battle-related IL/metadata from the user's `Battle.dll` and `BattleECS.dll`, plus the previously extracted animation records. Flexible frontage placement and separate soldier action states informed this implementation. Those proprietary files and extracted method bodies remain outside the repository and web root in `local-model-review/BattleCode/`; they are not shipped as JavaScript or claimed to run in the browser. The public implementation is original. This version uses protocol 4, so old clients must reload and existing in-memory rooms restart on deployment.

## Version 0.5.1: sampled battle audio

Gunfire now uses six locally bundled MP3 samples (about 90 KB total), replacing the earlier oscillator/noise reports during normal playback. Tight line volleys, staggered Light Infantry fire and six-gun batteries have distinct firing patterns. Shot timing, sample and small pitch variation avoid identical repetition. Source strength reduces the volley count as casualties rise. Impacts use a separate sample.

Distance changes loudness, brightness and arrival time; stereo follows camera rotation. Quiet outdoor reflections add space. Nearby firing briefly ducks the music. Playback is capped at 48 voices, with artillery priority, cached decoding and complete cleanup on mute. New **Audio → Test musket volley / Test cannon battery** buttons work even during deployment. Click Sound or a preview to unlock browser playback.

Samples are adapted CC0 assets from rubberduck's [25 CC0 bang / firework SFX](https://opengameart.org/content/25-cc0-bang-firework-sfx) and Thimras's [Battle at sea](https://opengameart.org/content/battle-at-sea). They are powder/firework and cannon effects adapted for the game; they are not claimed to be authentic historical-musket recordings. Provenance and modifications are recorded in `dist/assets/audio/sfx/CREDITS.txt`. No trailer audio is included. Footsteps, drum/fife phrases and acknowledgements retain their procedural synthesis; the old gunfire synthesis remains a failure fallback.

## Version 0.5: battlefields, formations and Game Master

Three **240 × 160** battlefields are selectable before deployment, both solo and in online rooms:
- **The Crown Highlands:** substantial ridges, wooded valleys and open approaches.
- **The Two Boroughs:** a town on each side of the valley.
- **The Siege of Bellhaven:** a large central town with two smaller villages.

Troops march with animated legs, reform gradually and carry embroidered standards. Infantry has **240 personnel**, cavalry **100 horsemen**, and batteries **six guns** plus crews. Strength falls with HP; combat is simulated by regiment rather than running thousands of independent physics bodies. Select infantry and use **Line frontage** to lengthen or shorten its line. Right-click to reposition, use Attack or Charge to engage, and use Focus for a close view.

Musket volleys and six-gun batteries display projectile trails. Damage arrives after flight time. Seeded accuracy considers class, range, movement and open order, so shots can miss. Howitzers use arcing shell paths. Direct fire checks intervening hills; town cover reduces damage. Regiments steer around building footprints. Buildings are static; this is lightweight movement and ballistics, not a rigid-body destruction engine.

**Game Master:** enable the solo sandbox checkbox before deployment. Online, the host enables **Host is Game Master** in the lobby; this resets all ready flags. The Game Master button opens reinforcement class, side, controller and AI choices. Click **Place reinforcements**, then click the field. The host can select either side and issue orders; use **Assign selected regiments** to give them to AI, the GM, or a connected player on the same side. Normal players cannot spawn, reassign, or command another player's forces. The limit is 120 regiments per battle; the GM is the existing host seat, not a ninth player. Reinforcements can arrive during deployment or battle, before the result.

Order acknowledgements use short synthesized trumpet calls. Nearby marching includes synthesized drums, fife phrases, footsteps and hoof beats alongside musket reports and cannon booms. All respect Battle sounds volume. Portraits are original generated paintings with class uniforms and equipment.

**Performance:** cached formation layouts, shared/instanced geometry, automatic simpler distant soldiers, bounded projectile/smoke pools, and regiment-level simulation keep costs limited. Performance mode reduces resolution and disables shadows. Hardware performance varies; browser QA is not an FPS guarantee.

Master of Command files were extracted separately for **local review**. They are not bundled in this repository or public deployment. OBJ meshes do not carry the original Unity animation rig; exported rig/animation metadata needs a separate conversion workflow.

### Earlier range and audio changes

The playable area is now **240 × 160 distance units** (6.4 times the original area), with multiple ridges, valleys and woodland. Camera panning, minimap navigation, two-finger pan/pinch and the on-screen direction buttons cover the entire field. Figures and gun crews follow the ground height individually.

| Unit | Previous range | Current range |
| --- | ---: | ---: |
| Line Infantry | 8 | 14 |
| Light Infantry | 10 | 22 |
| Grenadiers | 7 | 12 |
| Guard Infantry | 8 | 14 |
| Cuirassier | 5 | 8 |
| Carabiner | 7 | 12 |
| Field Cannon | 18 | 36 |
| Heavy Cannon | 24 | 48 |
| Howitzer | 20 | 40 |

These range overrides are explicit playtest balance changes requested after the original roster transcription, applied equally to solo and online play. The howitzer's minimum firing distance remains 5.

The gray/normal card blinking was caused by an undefined routing flag being passed to `classList.toggle`. Flags are now initialized and explicitly converted to booleans. The inspector, deployment panel and dispatches retain their DOM nodes; unchanged canvas sizes do not reset the drawing buffer. Overlapping deployment ground planes and HUD backdrop blur have been removed. Muzzle flashes default to off and can be enabled in Audio settings.

**Music:** the user-supplied recording of *Malbrough s'en va-t-en guerre*, included at `dist/assets/audio/malbrough.mp3`. Music begins after a user click, respecting browser autoplay rules. Sound on/off and separate Music / Battle sounds volume controls are available. Gunfire and cannon reports use the bundled sample bank described above; footsteps and hoof beats are synthesized locally with Web Audio. Playback needs no external sound downloads. Each shot triggers its smoke and audio once, even across repeated network snapshots. Music is served with byte-range support for normal browser playback and seeking.

The new map uses multiplayer protocol version 3. Old open clients are asked to reload rather than joining with obsolete bounds or ranges. Reload after deployment; existing in-memory rooms are restarted by a server redeploy.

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
6. The server starts the battle when all players are ready. You can command your own corps; enabled sandbox Game Masters can command both sides.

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

Checks cover solo mechanics, corps validation, eight-player limits, ready checks, ownership, both teams, deployment restrictions, host migration, reconnect, victory/rematch, room expiry, eight real WebSocket clients, camera projection/picking, geometry for every class, stable HUD nodes, routing-state blinking, effect deduplication, expanded bounds/ranges and MP3 range requests. The build command bundles Three.js locally; the committed vendor bundle lets a production server start without development dependencies. Three.js's MIT license is included in `dist/vendor/THREE-LICENSE.txt`.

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
| `dist/hud.mjs` | Persistent unit inspector and card updates |
| `dist/presentation.mjs` | Stable DOM updates and effect identity |
| `dist/audio.mjs` | Music and positional synthesized battle effects |
| `presentation.test.mjs` | Blinking, audio, map and media regressions |
| `rooms.mjs` | Lobby, command validation and ownership |
| `server.mjs` | HTTP/WebSocket server and simulation loop |
| `test.mjs` | Solo gameplay checks |
| `multiplayer.test.mjs` | Multiplayer rules and real-socket integration |

No credentials are required in source. `.env` files and `node_modules` are ignored.
