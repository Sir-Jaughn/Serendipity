# Development roadmap

The existing Three.js / Node / WebSocket architecture is retained. Backups were made before work, including a verified Git bundle and source ZIP in the workspace's sibling `backups/` directory. The installed Master of Command folder was not changed.

| Stage | Current state |
| --- | --- |
| Audit, backup and baseline | Completed; 81 baseline checks passed |
| Critical session and multiplayer fixes | Implemented; lifecycle, rematch matrix and real nine-client checks |
| Input and deployment audit | Implemented; full footprints, atomic groups, cancellation/repeat guards |
| Resource/performance work | Implemented; culling, LOD, GPU crowd skinning, pooling and cleanup |
| Original GLB pipeline | Implemented; reproducible source generators and integrity validation |
| Separate animation studio | Implemented; all classes/nations, frame inspection, attachments and stress counts |
| Infantry/formation pass | Implemented and visually inspected; IK aim/reload, revised faces, national hats, melee and square facing |
| Mounted/support pass | Implemented; horse/rider rig, moving firearm gait, sabres, artillery crew, guns and wagons |
| Environment, effects and camera pass | Implemented; shared tactical terrain, river/bridge, farms, redoubts, wind, smoke/dust and tracking |
| UI/settings pass | Implemented; saved renderer settings, explanatory tooltips, lobby authority controls and smaller-screen layout |
| Regression and release preparation | Automated tests, browser checks, crowd/network benchmarks and local soak; evidence in TEST_RESULTS.md and PERFORMANCE_REPORT.md |
| Production promotion | Deliberately not performed on this branch |

## Art and animation scope

The new models are original authored surface meshes with real skeletons, not renamed versions of the previous cube assemblies. They are still simplified game art. The pipeline is designed for replacement by more finely sculpted compatible GLBs without changing multiplayer simulation.

Marching, firearm poses, reload phases, melee, horse gaits, crew motion and casualties are implemented. Turn, attention, kneel and some reaction variants are available for studio inspection; not every clip has a separate player command or a full context-sensitive transition. Foot-plant IK improves marching, but perfect foot locking on arbitrary slopes and physical horse locomotion are not claimed.

## Release validation still worth doing

- Human visual/playtest review of a full match on the players' actual computers, especially reloads, horse legs, close camera views and Cinematic cost.
- A longer external-network session with deliberately throttled connections and several reconnects. Local tests do not reproduce WAN jitter or Render cold starts.
- Confirm rights to the previously supplied music recording before widening its distribution; the existing asset was retained.
- If checkpoint durability across service replacement is required, choose a genuinely persistent deployment environment. Local checkpoints alone cannot provide it on ephemeral storage.

No paid service, game-file extraction, Unity conversion or production migration is required by this implementation.
