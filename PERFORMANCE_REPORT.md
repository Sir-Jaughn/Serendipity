# Performance report

Measured locally on 9 December 2026. Raw records are in [docs/verification](docs/verification/). These are reproducible measurements, not promised hardware limits.

## GPU crowd benchmark

Headless Microsoft Edge 158, Windows, Intel UHD Graphics through ANGLE/D3D11, 1440×900 viewport, device pixel ratio 1. Five seconds per sample after warm-up; original French line-infantry GLB, marching, no game HUD/combat/online load. The studio uses one instanced crowd and shared skeletal animation textures. All soldiers are drawn. Both meshes retain full equipment in their source buffers; unused modular parts are excluded by index buffers.

| Soldiers | Close FPS | Close p95 frame | Distant FPS | Distant p95 frame |
| --- | --- | --- | --- | --- |
| 100 | 144.0 | 7.1 ms | 144.0 | 7.1 ms |
| 500 | 109.5 | 14.0 ms | 126.6 | 13.9 ms |
| 1,000 | 75.0 | 27.7 ms | 92.1 | 20.8 ms |
| 2,500 | 40.5 | 48.4 ms | 52.6 | 34.7 ms |
| 5,000 | 23.3 | 83.3 ms | 31.1 | 62.5 ms |
| 10,000 | 12.7 | 152.7 ms | 17.2 | 118.0 ms |

Thousands of animated figures are practical at the lower counts/LOD on this machine. Ten thousand figures are a stress case, not a playable minimum. A full eight-corps infantry-heavy army can contain substantially more soldiers than the 10,000-model studio test. Battle culling, draw distance, camera framing and LOD matter; the test does not certify 4v4 at every camera angle or setting. Start with Medium/Low and adaptive resolution on integrated graphics, and use close inspection for a small part of the army. Cinematic adds depth of field and close skeletal shadows and can be expensive.

The studio's GPU-memory figure estimates tracked model/instance/animation buffers. It is not driver VRAM usage and excludes browser overhead and render targets. Offline studio network values correctly show N/A.

## Network benchmark

Twenty-Hz authoritative simulation, ten-Hz state sampling, sixty simulated seconds of combat, full recovery every three seconds. Every delta reconstruction was asserted equal to its authoritative viewer snapshot. JSON values were not quantized. Numbers include GM recipients and do not include TCP/TLS overhead.

| Match + GM | Full snapshots only | Delta + recovery | Reduction | Mean per client |
| --- | --- | --- | --- | --- |
| 1v1 | 135.6 MiB | 7.9 MiB | 94.2% | 45.0 KiB/s |
| 4v4 | 773.0 MiB | 60.3 MiB | 92.2% | 114.4 KiB/s |

Keyed casualty/effect/projectile patches avoid repeatedly replacing large collections. Clients sharing the same fog visibility reuse immutable snapshots and encoded patches; per-socket sequence numbers, recovery and backpressure remain independent. Fog filtering occurs before sharing/diffing. No per-soldier animation state is transmitted.

## Nine-client real-time soak

180 real seconds, 9 local sockets, one active 4v4 battle plus GM. No application errors. 108 ping samples: median 15 ms, p95 44 ms. Mean event-loop delay 29.3 ms, p95 42.9 ms. Mean traffic 99.0 KiB/s/client. Post-GC heap after warm-up remained approximately 7.0–7.1 MiB; RSS was about 78–83 MiB.

The soak samples process memory and local network behavior, not browser GPU memory or Internet latency. It is too short to establish leak freedom over hours. A prior run concurrent with heavy browser QA had materially worse latency; shared broadcast encoding was added before this final run. Free hosting bandwidth, cold starts and CPU quotas still constrain actual usage. No paid persistence or hosting plan is assumed.

Repeated browser map cycles retained approximately 182–188 uploaded geometries and 15 textures after asset warm-up, rather than growing on every return to a map. This is a bounded local observation; cached shared assets deliberately remain resident.

## Reproduce

```sh
npm ci
npm run build
npm run build:models
npm start
# In another terminal; Playwright is optional test tooling:
node scripts/browser-studio.cjs
node scripts/benchmark-network.mjs
node --expose-gc scripts/soak.mjs 180
```

Browser scripts use `GAME_URL` (default `http://localhost:4174`), `BROWSER_BINARY` and optional `PLAYWRIGHT_MODULE`. Start the preview with `PORT=4174` for the defaults. They use an existing local Playwright installation; no browser testing dependency is required to play. Standalone benchmark outputs go to the workspace's sibling `tmp/` directory. Avoid running GPU benchmarks concurrently with other heavy tests.
