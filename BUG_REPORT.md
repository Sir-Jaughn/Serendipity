# Overhaul bug report

Development branch: `development/comprehensive-overhaul`. Reviewed 9 December 2026. Production is unchanged.

| Confirmed issue | Change | Verification |
| --- | --- | --- |
| A disconnected seat could block deployment indefinitely | 90-second reconnect grace; host removal; optional AI takeover; forfeiture returns an invalid deployment to the lobby | Lifecycle tests and nine-socket integration |
| Host/GM authority could become orphaned | Immediate host migration and acting-GM succession; explicit handoff controls | Lifecycle and real-socket tests |
| Scenario changes moved a combat host to a different team | Team changes occur only when changing the GM-seat option; former side is restored if available | Lifecycle regression |
| Intentional departures left reusable resume credentials | Connected departures and kicks revoke tokens; lobby cleanup removes stale seats | Lifecycle, socket and repeated-rematch tests |
| Reconnect/rematch state could retain invalid readiness or ownership | Centralized room lifecycle; reconnect recovers abandoned AI corps; lobby reset clears readiness | Lifecycle and 1v1–4v4/unequal-team matrix |
| Client speed button could modify an online state | Online button and keyboard paths are guarded; simulation remains server controlled | Browser UI and existing authority tests |
| Center-only deployment checks allowed formations beyond a zone | Validate the entire transformed formation, escorts, width changes and reshaping; batch operations roll back on failure | Deployment regressions |
| Held keys and interrupted pointer gestures left stale commands | Ignore key repeat; cancel gestures on blur/cancel/lost capture | Source audit; browser camera and input checks |
| Multiple formations converged on one destination | Split frontages by regiment; translate group offsets together; issue one atomic batch | Formation tests and command validation |
| Displayed terrain and authoritative elevation could disagree | Rendering delegates to the same map height function as combat | All-map height regression |
| Large full snapshots repeated unchanged corpses and events | Keyed deltas for units, escorts, casualties, effects and projectiles; three-second recovery snapshots | Exact reconstruction benchmark; socket tests |
| Backlogged clients could accumulate snapshots | Backpressure thresholds; next successful transmission is a full recovery state | Implementation audit; sequence/resync socket test. A throttled-WAN soak is still a release validation item |
| Changing maps or replacing models leaked owned GPU resources | Shared-asset-aware disposal, depth-material cleanup, reusable particles, abortable event listeners and async disposal guards | Disposal regression; repeated browser map cycles |
| Minimap/pan commands snapped back during tracking | Manual pan, minimap, reset and focus stop tracking | Browser camera checks and source audit |
| Overview fog obscured most of the map; small-screen controls overlapped | Reduced fog density, separate camera/minimap columns, responsive toolbar | Screenshot inspection at 1440×900, 1024×768 and 800×600 |
| Mounted shooting stopped horse animation; mounted shooters kept guns during sword combat | Independent shared horse-gait sampling; sabre/musket visibility by combat state | State regression and browser studio |
| Square soldiers all faced the same direction | Four outward-facing sectors in shared formation layout | Formation regression |

## Infrastructure and practical limits

- Default rooms still live in memory. `ROOM_STATE_PATH` enables private local checkpoints, but an ephemeral Render filesystem does not guarantee survival across deployments or service replacement. No paid storage was introduced.
- If a player leaves while completely offline, the server cannot receive that intent. Their browser forgets the seat; server grace/abandonment rules still apply.
- GM succession preserves a successor's existing combat seat. They become acting GM; the normal room creator can still choose a separate ninth GM seat. Reconnecting the former GM does not silently reclaim authority.
- Bodies, projectiles and smoke are deliberately bounded. Bodies are visual records, not simulated ragdolls. Gameplay remains authoritative at regiment level.
- Original authored models and clips are a substantial replacement for the previous primitives, but their style remains simplified. Commercial-game art/animation parity is not claimed. Some special clips are studio previews rather than independent battle orders.
- Three-minute local soak and integrated-GPU measurements are evidence for this build, not an unlimited-session or minimum-hardware guarantee.
