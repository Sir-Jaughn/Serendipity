# Test results

Development verification, 9 December 2026. Production has not been changed.

## Automated verification

- Baseline: 81 passing checks (11 simulation checks and 70 Node subtests).
- Development: 101 passing checks (11 simulation checks and 90 Node subtests) in the final complete run. All application/server/authoring modules passed syntax checks. The final repeat includes the shared-broadcast and terrain refinements, including cross-team fog privacy.
- Coverage includes all roster classes, five nations, formations, abilities, ammunition, supplies, targeting, morale/routing/shattering, field projection and core simulation.
- New lifecycle cases exercise host/GM migration, scenario-team preservation, reconnect grace, AI takeover or forfeiture, token revocation, ownership recovery, return to lobby and private checkpoint recovery.
- 1v1, 2v2, 3v3, 4v4 and 1v2/2v4/1v3 configurations complete three ready/deploy/return-lobby cycles each, including a separate GM seat.
- Real WebSocket integration covers eight players, nine participants with GM, invalid ownership, reconnect, revoked tokens and full/delta resynchronization. Exact delta reconstruction also covers fog-filtered removal of hidden enemies.
- GLB checks validate headers, byte lengths, mesh skin weights, skeleton sizes, named attachments and all 31 animation names in eight generated assets. Additional checks cover graphics bounds/preferences, adaptive hysteresis, shared-resource disposal, full deployment footprints, square-facing sectors and mounted animation states.
- HTTP checks cover model MIME types, gzip, ETags/304 responses, media ranges and invalid paths/ranges.

## Real browser verification

Headless Edge 158 using the machine's Intel UHD graphics; no forced software rasterizer.

- All five presets selected and renderer settings inspected; custom settings and saved preferences have separate module coverage.
- Six map-change cycles across all three maps, solo battle start, selection, camera WASD/QE, minimap positioning, overview, cinematic toggle and screenshots at 1440×900, 1024×768 and 800×600.
- Two separate browser contexts created/joined a room, readied, deployed and entered battle. Server time advanced on both; online speed was disabled. Reload/resume recovered the guest seat.
- Studio loaded 17 categories × five nations, selected every clip, exercised mounted/terrain/attachment preview and completed twelve crowd benchmarks (six counts at each LOD).
- Final recorded browser and studio runs reported no page, shader or missing-asset errors. Navigation-cancelled media requests (`ERR_ABORTED`) are excluded from failure counts; they are not missing files.
- Visual review caught and corrected an overly dense overview fog, overlapping small-screen controls, discontinuous river surface, bridge alignment, costly default skeletal shadows and crew/equipment placement.

## Soak and performance

Nine local participants remained connected through a three-minute combat soak without application errors. The network benchmark asserts exact reconstruction over sixty simulated seconds of combat. Raw measurements, hardware, timings, traffic and limitations are in [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) and [docs/verification](docs/verification/).

## Limits of this verification

These checks do not certify commercial-game art quality, hours-long leak freedom, every physical joint/weapon interaction in every clip, deliberately throttled WAN conditions, or Render free-tier performance. Remaining human playtest/release considerations are recorded in [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md). No production deployment was used as a test environment.

## Commands

```sh
npm run check
npm test
npm run build
npm run build:models
node scripts/browser-battle.cjs
node scripts/browser-studio.cjs
node scripts/benchmark-network.mjs
node --expose-gc scripts/soak.mjs 180
```

The GitHub workflow rebuilds generated vendor/model assets, checks for drift, checks syntax and runs the complete discovered test suite. Browser tooling is optional and documented in the scripts and performance report.
