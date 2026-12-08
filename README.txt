SERENDIPITY - CORPS OF WAR

A standalone 3D real-time tactical battle prototype with online 1v1 to 4v4.

v0.4 fixes gray card blinking, expands the field to 160x100, increases shooting
ranges (especially Light Infantry and artillery), adds model detail, lingering
smoke, the supplied Malbrough soundtrack and synthesized battle sound effects.
Use Sound on/off and Audio for separate music and effects volumes.

PLAY LOCALLY
Double-click "Launch Serendipity.bat". Node.js must be installed.
Keep the server window open while playing. Close it to stop the server.
Alternatively: npm ci, then npm start; open http://127.0.0.1:4173.
The game uses JavaScript modules and needs HTTP; do not open index.html directly.
External fonts are optional; system fonts work offline. No account is needed locally.
Online battles run on the Node server. See README.md for room codes, teams,
reconnection, internet hosting and multiplayer limitations.

CONTROLS
Click a unit or roster card. Shift-click adds units. Drag empty ground to select a group.
Right-click ground to move; right-click an enemy to attack.
Use the order buttons and then click the map for touch-friendly commands.
M move / A attack / C charge / H hold / R withdraw / V ability / F formation.
Space pause / 1,2,3 speed / Escape cancel / ? field manual.
The separate commander flag moves the command aura.
Deployment: choose positions in the blue western zone, then Begin battle.

SOURCE AND RULES
Roster: Corps_System_Expanded_Illustrated_Roster.pdf, 9 pages, supplied by user.
All 13 classes and numeric base stats are transcribed from this document.
Portraits are extracted from the supplied PDF; source rights remain with their owners.
Corps allocation uses the document's original-block conversion rule.
No chained conversions or lost-slot refill. Wagons share artillery/support capacity.

New prototype rules are documented in the in-game Field manual:
command radius, stamina, terrain, formation effects, flanking, fire obstruction,
charge interruption and battle victory conditions.
The commander has no combat HP and is an abstract untargetable marker.
Only Volley Fire, Rally the Line and Canister Shot are manual abilities.
Other class abilities are automatic. Wagons automatically service nearby allies.
Routed units withdraw permanently; victory ignores unarmed wagons.
No campaign, save game or weather simulation is included.
Troop figures are animated visual representations of regiment HP.
Scroll to zoom, middle-drag to pan, Alt-drag or Q/E to rotate.
Double-click a regiment to focus. Use Overview, minimap and Performance controls.
No Master of Command code, executable, or artwork is used by this game.

FILES
dist/data.mjs - roster values, corps capacity, presets, terrain.
dist/engine.mjs - combat simulation and enemy AI.
dist/app.mjs - user interface and battlefield renderer.
dist/style.css / dist/index.html - screen layout and controls.
npm test - solo rules and multiplayer checks, including eight WebSocket clients.
server.mjs / rooms.mjs - authoritative multiplayer server and room state.
dist/multiplayer.mjs - room transport and reconnection.

BALANCE
The supplied roster labels most non-HP values as playtest proposals.
The prototype implements those proposals; it does not claim finalized balance.
