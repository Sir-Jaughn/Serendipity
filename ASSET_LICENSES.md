# Asset provenance and licenses

## New original assets

`dist/assets/models/*.glb` and their authored source geometry/animation in `scripts/model-source.mjs` and `scripts/props-source.mjs` are original Serendipity work. No model, animation, code or sound was extracted from Master of Command or its trailer.

The generated model assets are dedicated under **CC0-1.0**, to the extent the author can make that dedication. See `dist/assets/models/LICENSE.txt`. `manifest.json` records model sizes, geometry and skeleton counts; the source generators are retained for editing and regeneration.

Terrain texture noise, uniform palettes, standards, landscape dressing, sky, smoke sprites and UI styling are original procedural work. Existing generated unit portraits and their prompts remain in `dist/assets/portraits/` and `dist/assets/portraits/nations/`. Reference images were used as visual guidance, not copied as model textures.

## Bundled libraries

- Three.js and its GLTFLoader, OrbitControls and post-processing addons: MIT; license copied to `dist/vendor/THREE-LICENSE.txt`.
- `ws`: MIT; distributed by npm with its package license.
- esbuild: MIT, build tooling only. linkedom: ISC, test tooling only. Optional browser QA uses Playwright (Apache-2.0); it is not downloaded by game clients and is not a required production dependency.

## Existing sound and music

The existing sample bank records CC0 provenance for rubberduck's *25 CC0 bang / firework SFX* and Thimras's *Battle at sea*. Exact sources, filenames and preparation are retained in [CREDITS.txt](dist/assets/audio/sfx/CREDITS.txt). These are adapted powder/firework/cannon effects, not a claim of authentic historical musket recordings. Footsteps, hoof beats, military signals and acknowledgements use the existing local synthesis.

`dist/assets/audio/malbrough.mp3` is the recording supplied by the user in the previous build. This overhaul retains it; its recording rights have **not** been established by this asset audit, and it is **not** covered by the CC0 dedication for new models. The age of the underlying composition does not establish the recording's license.

No newly added third-party artwork, animation pack, recording, paid asset or runtime CDN dependency is included.
