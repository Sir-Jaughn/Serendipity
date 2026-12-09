# Combat continuation verification — 9 December 2026

The [later performance investigation](../performance/README.md) records the retained targeting optimization, 116-test regression results and corrected multiplayer measurements. The measurements below describe this earlier combat iteration.

The infantry overhaul now extends to mounted soldiers, artillery staffing, sustained combat fatigue and formation contact. Functional checks passed locally. **The eight-rendered-client workload on this computer failed the real-time performance criterion. Multiplayer performance is not complete.** No remote WAN deployment or eight-device test was performed.

This report supersedes the timing and remaining-work statements in the [first infantry report](../infantry/README.md). The game continues to use its original low-poly models and terrain.

## Functional changes

Infantry and cavalry use persistent soldier serials, surviving rosters, individual cartridges, wounds, reload deadlines and named melee opponents. Casualties remove the actual victim, preserve surviving identities and produce bodies at that soldier's position. Health is derived from surviving soldiers and their injuries. Cavalry armour affects named impacts. Mounted firearm, sword and lance poses follow the individual combat records, with horse gait retained during movement.

The first three ranks fire from the full frontage. Rear soldiers replace fallen front-rank soldiers through timed movement; moving replacements cannot shoot until ready. When firing ranks exhaust their ammunition, rear soldiers pass existing cartridges forward with a short readiness delay. This conserves ammunition and prevents a regiment stalling with cartridges stranded in the rear rank. Treatment heals survivors without restoring dead soldiers.

Batteries have 18 named crew. Losses reduce staffing, force role reassignment and limit operational guns to two surviving crew per gun. Equipment with fewer than two crew cannot move or fire, and uncrewed equipment cannot prevent battle resolution. Crew locations, loading poses and casualties follow their records. Staffing currently depends on surviving headcount; each walking crew member's arrival is not yet an individual gun-readiness condition.

Sustained fire and melee drain stamina. Flanks, exhaustion and disruption increase morale pressure; nearby support and commanders reduce it. Routing affects nearby allies. Opposing formation hulls separate at their frontage, depleted cavalry use their contracted footprint, and melee damage checks that named opponents still survive and remain within reach when the strike lands. Melee hit rates are calibrated separately from musket fire so bayonet contact does not inherit the long ranged attrition cycle.

The renderer retains per-soldier poses with shared GPU animation atlases. Command-distance geometry, offscreen body culling and simpler distant bodies reduce drawing cost. **Low graphics now uses a 30 FPS render budget**; other presets remain uncapped. Nearby gunfire receives priority in the bounded audio voice pool.

The authoritative clock retains up to ten seconds of scheduling debt and executes at most five fixed steps per callback. Longer suspension or sustained overload can still discard elapsed time; metrics expose this. Snapshot recovery targets the requesting socket instead of broadcasting its recovery to the entire room.

## Isolated and regression checks

All **112 automated tests and 11 legacy checks passed**. Coverage includes soldier identity, armour, ammunition conservation, reserve cartridge passing, casualty replacement, wounds and treatment, cavalry contact, gun staffing, routing, ownership, reconnects, snapshots and fixed-step recovery after 400 ms and 3.2 s scheduling stalls. Application and authoring syntax checks, browser-script syntax checks and `git diff --check` passed.

The browser tests use Microsoft Edge 158.0.4370.61 and the actual engine, models, shaders and audio samples. The infantry script exercises muster, custom pacing, deployment and inspector controls before loading isolated renderer scenarios. Screenshots were inspected.

| Check | Observed result |
| --- | --- |
| Three-rank infantry volley | 180 cartridges spent and 180 muzzle effects |
| Low, Medium, High, Ultra, Cinematic | 180 effects in each preset, no model errors |
| Muzzle alignment | Maximum barrel-mesh difference 0.0000077 world units |
| Five infantry deaths | 235 surviving serials and 235 drawn soldiers |
| Replacement movement | Serial 60 visibly advances through four sampled positions |
| Infantry melee | 60 nearby attacker/opponent pairs with attack and defensive poses |
| Mounted firearm volley | 75 shots, 75 effects, 100 mounted figures |
| Cavalry contact scenario | 25 opponent pairs and six recorded casualties |
| Three crew deaths | 15 surviving/drawn crew, three named bodies, five staffed guns |
| Captured isolated-scene browser errors | Zero |

The actual audio graph measured a nearby volley RMS of 0.02119 versus 0.00600 for one musket, approximately 10.95 dB higher. The volley peak was 0.44434, below full scale. Distant volley RMS was 0.00911. This verifies signal levels and attenuation; it does not measure a listener's speaker volume.

Evidence: [infantry results](infantry/browser.json), [mounted and crew results](browser.json), [volley](infantry/volley-cinematic.png), [smoke](infantry/smoke.png), [bayonets](infantry/bayonets.png), [mounted fire](mounted-fire.png), [cavalry contact](cavalry-contact.png), [crew losses](crew-casualties.png).

## Sustained engagements

A seeded stationary duel used two 240-soldier line regiments at range 20, without commanders, through resolution. Each result ended through morale while soldiers remained. These are scenario measurements, not guaranteed full-battle durations.

| Pace | Simulated minutes to resolution |
| --- | ---: |
| Fast | 9.78 |
| Standard | 24.69 |
| Historical | 51.24 |
| Grand | 86.89 |

After five simulated minutes on Historical, the regiments retained 220 and 223 soldiers. Full figures, casualties, morale and cartridge counts are in [pacing.json](pacing.json).

## Multiplayer measurements

The local 4v4 test used 80 regiments, one rendered browser and seven real WebSocket clients. Edge rendered an 1100 × 680 battlefield overview on Intel UHD Graphics through ANGLE/D3D11. The server ran on the same machine. All seven socket clients' full reconstructed battle states matched the server; the browser also matched each unit's manpower, ammunition, health, morale and ownership at the same paused time.

| Current-build 4v4 sample | Result |
| --- | ---: |
| Wall time | 40.010 s |
| Simulation time | 40.050 s |
| Simulation updates | 20.02/s |
| Rendered FPS on Low | 28.70 |
| Frame interval, 95th percentile | 34.9 ms |
| Visible figures at final sample | 11,557 |
| Server update mean / 95th percentile | 7.16 / 15.17 ms |
| Outbound traffic per client | 111.96 KiB/s |
| Reconstructed clients matched | 8 |
| Backpressure skips / browser or protocol errors | 0 / 0 |

[Raw results](network.json) and [overview screenshot](4v4.png). The raw `casualties` field counts retained body records, capped at 500; it is not the total casualty count.

A separate **300-second wall-clock soak** used eight commander sockets plus one GM socket with 80 AI-controlled regiments. It reported zero protocol errors, zero backpressure skips and zero discarded simulation seconds. Median ping was 8 ms and the 95th percentile was 19 ms. Event-loop delay at the 95th percentile was 48.3 ms. After warm-up, forced-GC heap samples ranged approximately 9.08–9.38 MiB. This is a five-minute observation, not proof against all long-term leaks. [Soak results](soak.json).

Eight independent player contexts also rendered simultaneously in one Edge browser process, each at 800 × 600 on Low. An ordered local relay added nominal 60–120 ms one-way WebSocket delay. One connection was forcibly terminated and automatically resumed. Each context owned its assigned ten regiments; all eight reconstructed full battle states matched the server after pausing.

| Eight rendered contexts, shared machine | Result |
| --- | ---: |
| Wall time | 120.640 s |
| Simulation time | 101.500 s |
| Simulation updates | 16.83/s |
| Rendered FPS per client | 14.29–14.38 |
| Server update mean / 95th percentile | 50.95 / 146.27 ms |
| State comparisons passed | 8 |
| Unexpected resync requests | 0 |
| Lost WebGL contexts | 0 |
| Browser/protocol errors / backpressure skips | 0 / 0 |
| Real-time criterion, simulation/wall time > 0.90 | **Failed: 0.841** |

This preserves state correctly under the tested delay and reconnect but does not meet the speed target. The server, relay, test driver and all rendered clients share the same CPU, memory and integrated GPU. The test does not isolate the cause to one subsystem or establish performance on separate player machines. Actual latency also includes scheduling delays beyond the injected delay. Clock debt in the report is sampled after pause and screenshot collection; it does not show the maximum debt at the moment the active sample ended.

[Eight-client results](eight-clients.json), [first commander](client-1.png), [eighth commander](client-8.png). Earlier failed stress runs remain as diagnostic artifacts: [before clock recovery](eight-shared-before-clock.json), [two-second recovery limit](eight-two-second-recovery.json), and [eight browser processes](eight-independent-stress.json). The last also encountered six asset-proxy HTTP 502 errors. `eight-clients-baseline.json` predates the relay ordering correction and is not valid ordered-network verification.

## Remaining work

The next performance investigation needs to separate server cost, relay/test overhead and client rendering, then repeat 4v4 with remote devices. Eight simultaneously rendered clients on this machine remain below the real-time target.

Close combat still permits equipment clipping. Friendly formations can overlap when ordered onto the same ground; current hull separation covers opposing formations rather than independent soldier collision avoidance. Crew arrival does not individually gate gun readiness. These limitations remain visible and are not marked complete.

## Reproduction

Run from the project directory. Browser tools and Edge are local prerequisites; no external hosting is required.

```powershell
node scripts/check.mjs
node scripts/test.mjs
node scripts/verify-infantry-simulation.mjs docs/verification/combined/pacing.json
$env:PLAYWRIGHT_MODULE=(Resolve-Path '../tmp/browser-tools/node_modules/playwright').Path
$env:BROWSER_BINARY='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/verify-infantry.cjs docs/verification/combined/infantry
node scripts/verify-combined-browser.cjs
node scripts/verify-infantry-network.cjs docs/verification/combined
node scripts/verify-eight-clients.cjs 120 --shared
node --expose-gc scripts/soak.mjs 300 docs/verification/combined/soak.json
```

Run benchmarks sequentially. The eight-rendered-client script deliberately exits unsuccessfully when its real-time speed criterion fails.
