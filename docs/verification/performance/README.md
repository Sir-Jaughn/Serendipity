# Performance continuation — 9 December 2026

The [0.11.0 release verification](../release-0.11/README.md) adds physical gun-crew arrival gating and updated inspector checks. The profiles and exact state comparisons below record the earlier targeting-only optimization before that intentional combat behavior change.

The retained change reduces unnecessary targeting work. In the isolated 80-regiment profile, average simulation-step time fell from **10.79 ms to 4.43 ms**, approximately **59% lower**. Exact battle-state comparisons and regression tests passed.

**Eight rendered clients on this shared computer still miss the real-time target.** This report does not mark 4v4 performance complete. The earlier [combat report](../combined/README.md) describes the implemented soldier, volley, casualty, cavalry, crew, fatigue and audio systems.

## Retained implementation

Nearest-enemy searches now use a single scan instead of sorting a whole list to select one unit. Equal-distance ties retain roster order. Automatic aim still respects the firing arc and inclusive maximum range. Cavalry retain their strict preference for nearby guns inside 18 units.

Fire eligibility rejects reloading and otherwise unavailable weapons before doing geometry work. Target searches during reload are skipped. Line-of-sight checks reuse source and target ground heights instead of recalculating them for each sample. Hit probabilities, reload durations, movement, casualties and pacing were not retuned.

Four new tests cover ties, firing arcs, exact range boundaries, cavalry gun preference, blocked targets and reload safety. All **116 automated tests plus 11 legacy checks passed**. Six seeded 80-regiment scenarios, each lasting 30 simulated seconds, compared the entire battle state against the saved pre-optimization engine every 20 steps and at the end: **186 exact comparisons passed**, with no rounding or casualty tolerance. Scenarios include held positions, AI and changing formations/firing drills. [Equivalence results](equivalence.json).

## Isolated CPU measurements

Both profiles ran 120 simulated seconds at fixed 50 ms steps without browsers, sockets or a latency relay. V8 sampling and test overhead are included. The second mode also clones, encodes and reconstructs the shared non-fog snapshot/delta stream. It reconstructs one view and multiplies bytes for eight recipients; it is not an eight-browser network benchmark.

| Measurement | Before | Retained optimization |
| --- | ---: | ---: |
| Simulation-only step mean | 10.79 ms | 4.43 ms |
| Simulation-only step, 95th percentile | 23.99 ms | 10.43 ms |
| Simulation-only elapsed CPU-profile workload | 25.92 s | 10.64 s |
| Step mean while also processing wire data | 15.94 ms | 6.52 ms |
| Step 95th percentile with wire data | 32.93 ms | 12.33 ms |
| Broadcast encoding/reconstruction mean | 9.27 ms | 8.07 ms |
| Complete simulation-plus-wire workload | 49.41 s | 25.35 s |
| Calculated eight-recipient outbound bytes | 125,893,904 | 125,893,904 |

The profile identified repeated distance work and sorting among the main costs. The measured improvement applies to this workload and host, rather than guaranteeing the same percentage in every battle. Raw data and inspectable V8 profiles: [before](before/server.json), [after](after/server.json), [original simulation profile](before/simulation-only.cpuprofile), [optimized simulation profile](after/simulation-only.cpuprofile).

## Browser and network controls

All browser workloads use 80 regiments on this computer with local Edge 158 and Intel UHD Graphics. The eight-browser tests use separate player contexts in one browser process, nominal ordered 60–120 ms one-way WebSocket delay and a forced disconnect followed by automatic resume. They do not test a geographic WAN.

| Workload | Wall / simulation time | Simulation updates/s | Rendered FPS |
| --- | --- | ---: | ---: |
| Eight browser clients; battlefield drawing disabled, UI/audio/network retained | 60.464 / 60.450 s | 20.00 | Disabled |
| One rendered browser plus seven socket clients, Low, 1100 × 680 | 40.033 / 40.000 s | 19.98 | 28.73 |
| Eight rendered contexts, Low, 800 × 600 each, clean clock start | 63.129 / 50.150 s | 15.89 | 11.43–11.50 |

The no-draw control and the normal single-rendered-client workload passed. All eight clients matched their expected authoritative state in each workload. The final eight-rendered-client test had zero browser/protocol errors, zero unexpected resync requests, zero lost WebGL contexts and zero backpressure skips. Its simulation/wall ratio was **0.794**, below the existing **0.90** criterion, so the script correctly exited unsuccessfully.

At the clean start, clock debt was 0.023 seconds. At pause it was 9.750 seconds, and the active sample discarded 2.685 seconds after exhausting the bounded recovery horizon. This is a real unresolved scheduling/performance failure under the tested load.

The single-rendered-client sample showed 11,557 visible figures, a 34.9 ms 95th-percentile frame interval, and server update mean/95th-percentile times of 6.48/13.49 ms. The eight-rendered workload showed server wall-time updates of 34.60/122.43 ms. Rendering, the server, relay and test driver share CPU, memory and graphics resources, so these numbers do not isolate GPU work alone. The no-draw control shows that networking by itself does not reproduce the slowdown.

Evidence: [no-draw control](eight-no-render/eight-clients.json), [single-rendered-client results](network.json), [single-client overview](4v4.png), [clean eight-client results](eight-final/eight-clients.json), [commander 1](eight-final/client-1.png), [commander 8](eight-final/client-8.png). Raw request logs include media request cancellations marked `ERR_ABORTED`; the console/protocol error list is empty in the final test.

## Measurement corrections and rejected experiment

The harness now measures bytes and clock debt at the instant the active sample pauses. It drains inherited startup debt while paused before starting the benchmark. Earlier measurements could count old catch-up steps as newly earned simulation time. Output directories are selectable so failed and diagnostic runs do not overwrite the final evidence. Failed requests are retained for diagnosis; error assertions remain enabled.

A browser CPU profile identified battlefield and minimap work among active JavaScript costs. The retained renderer still uses the original minimap. An attempted terrain/marker cache passed ten exact pixel comparisons using uniform software Canvas readback, including camera motion, casualties, ownership, map switching, resizing and rewinds. It did **not** demonstrate a convincing rendering gain and was reverted exactly. Its test-only 10 Hz marker cadence is not shipped. [Archived pixel experiment](minimap/pixels.json).

The [profiled run before that experiment](eight-profile/client-profile.json) and [experiment profile](eight-after/client-profile.json) remain available. The experiment run also recorded two `ERR_NETWORK_CHANGED` console errors and inherited 8.113 seconds of startup clock debt. Its raw 21.34 updates/s includes catch-up work and must not be treated as a clean real-time success. The final clean-start result above is the current performance finding.

## Remaining work

Eight simultaneously rendered clients on this host remain too slow. Further investigation should separate browser scheduling, renderer CPU work and GPU/driver contention, and run the server independently from the clients. Remote 4v4 testing is still required. Close-combat equipment clipping, friendly formation overlap and per-crew arrival gating for gun readiness remain as documented in the combat report.

## Reproduction

Run benchmarks sequentially from the project directory. Edge and the workspace Playwright installation are prerequisites.

```powershell
node scripts/check.mjs
node scripts/test.mjs
node scripts/profile-combat.mjs docs/verification/performance/recheck 120
$env:PLAYWRIGHT_MODULE=(Resolve-Path '../tmp/browser-tools/node_modules/playwright').Path
$env:BROWSER_BINARY='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/verify-infantry-network.cjs docs/verification/performance
node scripts/verify-eight-clients.cjs 60 --shared --output=docs/verification/performance/eight-recheck
node scripts/verify-eight-clients.cjs 60 --shared --no-render --output=docs/verification/performance/control-recheck
```

`--no-render` is an explicitly labelled diagnostic control and never reports itself as rendered verification. Optional `--profile` saves a client V8 profile. The one-off exact state comparison uses `scripts/verify-targeting-equivalence.mjs` with the saved pre-change engine at `../tmp/engine-before-performance.mjs`. The before profile and archived experiments describe earlier source versions; rerunning the current code does not recreate those versions.
