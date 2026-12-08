# Changelog

## 0.10.0-dev — comprehensive-overhaul branch

### Multiplayer and controls

- Reconnect grace, optional AI control of abandoned corps, host migration, acting GM succession, authority handoff, disconnected-seat removal and return to lobby.
- Revoked departure tokens and consistent rematch/readiness cleanup. Unequal teams and an optional ninth GM seat remain supported.
- Whole-formation deployment checks, escort validation, atomic movement/formation batches, key-repeat protection and pointer cancellation cleanup.
- Viewer-filtered keyed state deltas, periodic full recovery, client resynchronization, congestion handling and RTT/byte diagnostics. Protocol 8 requires matching clients and servers.
- Optional private local checkpoints; no external storage dependency.

### Models, animation and rendering

- Original modular GLB infantry, mounted, artillery and wagon rigs; close/distant meshes; named weapon attachments; 31 clips per asset.
- Shared baked bone textures, GPU instancing, smooth state transitions, distance-based marching, independent mounted horse gaits, aiming upper bodies, melee weapons and held grenades.
- Crew loading/ramming, cannon recoil, moving wheels, casualties and outward-facing squares. Soldier positions interpolate through formation changes.
- Separate model/animation studio with nation/class/equipment previews, attachment axes, terrain test, playback controls and 100–10,000-model benchmarks.
- Regiment culling, LOD switching, pooled smoke/dust, shared caches and owned-resource disposal. Normal presets use contact shadows; Cinematic can render close skeletal shadows.
- Roads, farmland, fences, redoubts, river crossings, a timber bridge, gradient sky, animated tree crowns and an expanded minimap. Roads, water, farmland and forts affect combat or movement.
- Smooth camera acceleration, tracking, terrain/building clearance and consistent tracking cancellation. Optional FXAA, color grading and depth of field.
- Functional Low/Medium/High/Ultra/Cinematic/Custom settings saved locally, including adaptive render resolution.

### Delivery and validation

- GLB/glTF/binary/texture/decoder MIME types; bounded asset cache, HTTP gzip and ETag revalidation; byte-range media remains supported.
- Automatic module/test discovery, model-integrity tests, nine-client integration, browser checks and reproducible crowd/network/soak tools.
- CI rebuilds both local Three.js bundles and original models and checks generated assets for drift.
- Existing nations, portraits, abilities, ammunition levels, music, sampled sound effects, army builder, fog, maps and GM controls are retained.

This is a development build. It has not replaced the production branch or Render service.
