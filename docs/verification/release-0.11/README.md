# Release 0.11.0 verification

This release contains the individual soldier systems described in the [combat report](../combined/README.md), the retained targeting optimization described in the [performance report](../performance/README.md), and the additional artillery readiness and inspector fixes below.

A battery needs two surviving crew physically at each gun's assigned station. Crew whose replacement/reassignment travel is still in progress do not make that gun ready. Normal fire and canister wait when no guns are ready. Partially ready batteries scale projectile power, morale pressure and cannon audio reports to the ready gun count. A temporarily reforming battery remains an active combat unit, so its movement delay does not cause a premature defeat.

The inspector shows ready guns and waiting crews. Infantry health retains quarter-point injuries instead of rounding a lost soldier back to full health. Treatment and casualty identity remain governed by the individual roster.

## Checks

All **122 automated tests and 11 legacy checks passed**. Focused tests cover physical crew arrival, partial firepower and morale pressure, blocking canister and normal fire during movement, continued battle participation, snapshot reconstruction, exact cannon audio counts and fractional casualty UI.

The release identifies itself as **0.11.0**, using multiplayer **protocol 9**. Clients with the old protocol must reload. The Node server's `/health` endpoint exposes the version and protocol, plus the Render commit SHA when supplied by the hosting environment. Package and lockfile versions are tested against that endpoint.

The Edge browser test uses the actual engine, renderer, poses, UI panel and audio planning code. Three real crew casualties initiate reassignment and walking through the normal damage path.

| Browser observation | Result |
| --- | --- |
| One simulated second after the losses | 15 living/drawn crew, zero ready guns |
| Ammunition during that waiting period | Unchanged; no cannon discharge |
| First resumed shot | At 1.95 simulated seconds, one gun ready |
| First shot effects / cannon audio reports | One / one |
| After replacements reach their stations | Five ready guns with 15 surviving crew |
| Infantry after one casualty in a fresh scenario | 239 / 240 personnel; 119.5 / 120 health |
| Captured browser errors | Zero |

[Raw browser results](browser.json), [waiting crews](crew-waiting.png), [first ready gun firing](crew-firing.png), [accurate casualty inspector](casualty-inspector.png).

## Scope and remaining limits

The game uses original low-poly art. Equipment clipping and friendly formation overlap still need refinement. Eight rendered clients sharing the local test computer remain below the real-time performance target. The earlier no-draw network control and normal one-rendered-client 4v4 workload passed, as detailed in the performance report. The five-minute server soak belongs to the preceding combat iteration; it is not represented as a new geographic WAN test.

The registered Sites deployment is a static frontend with its existing access policy. Online matches require the separately hosted Node/WebSocket service. A static publication alone does not prove that the backend has been deployed or that WAN multiplayer passed.

## Reproduction

```powershell
node scripts/check.mjs
node scripts/test.mjs
$env:PLAYWRIGHT_MODULE=(Resolve-Path '../tmp/browser-tools/node_modules/playwright').Path
$env:BROWSER_BINARY='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/verify-release-browser.cjs
```
