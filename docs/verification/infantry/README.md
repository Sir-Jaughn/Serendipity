# Infantry validation, 9 December 2026

This report records the first infantry iteration. See the [continuation report](../combined/README.md) for cavalry, gun crews, fatigue, contact separation, the revised pacing results and later multiplayer measurements. The figures below remain the original baseline and do not describe the latest Low preset frame budget.

This iteration implements individual infantry combat for line infantry, light infantry, grenadiers and guards. Regimental orders drive stable soldier serials, individual cartridges and reload deadlines, wounds, casualties, formation slots, movement and melee opponents. The original Three.js renderer and authored models provide the presentation.

Each soldier is identified by the regiment ID and a serial from 0 to 239. Survivor order and cartridge counts use compact byte strings. Wounds and firing participants use bit masks. Formation changes record starting slots and travel deadlines. World positions, stamina and animation poses are derived from these records and the regiment context. The server resolves named victims and bayonet impacts. Clients reconstruct movement and GPU poses from authoritative records.

The line regiment has 60 files and four ranks at its initial strength. Its first three ranks contribute 180 muskets to a coordinated volley in three short discharges. Rear ranks supply replacements. The standard bearer occupies a roster slot, and a survivor takes over when that soldier falls. Medical treatment restores wounds in survivors. Battlefield bodies carry the fallen soldier serial and actual position, with a configurable display limit of 0, 100, 250 or 500.

Volley, alternating sections, sequential ranks and independent firing drills are available through the unit inspector. The muster and online lobby offer Fast, Standard, Historical, Grand and Custom pacing. Historical is the default. Custom reload and hit-rate settings are validated by the server and controlled by the room host.

The browser checks use the normal muster, deploy, inspector and battle controls before loading isolated scenarios through the same engine and renderer modules. Screenshots were inspected for firing stance, barrel effects, smoke and bayonet contact.

| Check | Observed result |
| --- | --- |
| Initial line roster | 240 stable serials |
| Full three-rank volley | 180 cartridges spent, 180 GPU muzzle effects |
| Graphics presets | 180 effects on Low, Medium, High, Ultra and Cinematic |
| Flash position | Maximum barrel-mesh difference of 0.0000077 world units in the isolated test |
| Casualty replacement | Five deaths leave 235 drawn survivors |
| Forward movement | Replacement serial 60 moves through local X positions 0.180, 0.266, 0.406 and 0.475 in sampled frames |
| Bayonet scenario | 60 nearby attacker/opponent pairs, with delayed impact resolution and defensive poses |
| Individual safety | Dead serials are excluded from firing, formation and melee selection |
| Save and snapshot recovery | Survivor order, cartridges, wounds and reload deadlines reconstruct from JSON |
| Regression suite | 100 node tests passed, plus 11 legacy checks |
| Syntax and patch checks | Passed |

The replacement position samples include renderer interpolation. The authoritative target for the replacement is the vacated slot, and its travel record prevents firing while it advances.

The audio measurement renders the actual local musket samples through the compressor and output limiter using an OfflineAudioContext. Each result covers two seconds of output. A 60-musket discharge uses a bounded group of sample voices, and all 180 visual shots retain their own combat records.

| Audio case | Peak amplitude | RMS amplitude |
| --- | --- | --- |
| One musket at distance 8 | 0.1792 | 0.00600 |
| 60 muskets at distance 8 | 0.4443 | 0.02119 |
| 60 muskets at distance 140 | 0.2031 | 0.00911 |

The close volley measures approximately 10.95 dB above the single-shot RMS. The measured peaks stay below full scale. The sample bank includes three musket variations, two cannon variations, filtered reflections and distance attenuation. Musket, artillery, ambience, music and overall effects controls are available in the audio panel. The output voice count is capped at 48.

Pacing was measured in a seeded two-regiment duel at range 20, with 240 soldiers per regiment, stationary orders and no commanders. The engine was stepped through the entire engagement. Routing decided each result while survivors remained.

| Preset | Time to resolution | Survivors on the routing side |
| --- | --- | --- |
| Fast Skirmish | 10.02 simulated minutes | 92 |
| Standard Battle | 25.14 simulated minutes | 85 |
| Historical Battle | 57.35 simulated minutes | 94 |
| Grand Battle | 97.75 simulated minutes | 88 |

After five simulated minutes under Historical pacing, the regiments retained 220 and 223 survivors. These measurements describe this controlled duel. Full battle duration also depends on deployment, combined arms, terrain, orders, morale and support. An earlier baseline duel using the old combat implementation resolved in approximately 127 simulated seconds.

The live multiplayer measurement used Microsoft Edge 158.0.4370.61 on Intel UHD Graphics through ANGLE/D3D11, an 1100 by 680 viewport and Low graphics. One browser player and seven real WebSocket players formed a 4v4 match containing 80 regiments. The browser rendered the battlefield overview while the server ran on the same computer.

| Live 4v4 measurement | Result |
| --- | --- |
| Wall-clock sample | 40.068 seconds |
| Simulated time during sample | 40.050 seconds |
| Achieved simulation rate | 19.99 fixed updates per second |
| Rendered frame rate | 34.02 FPS |
| 95th-percentile frame interval | 42.1 ms |
| Visible figure count at final sample | 11,556 |
| Server simulation update mean | 9.43 ms |
| Server simulation update 95th percentile | 19.76 ms |
| Node process CPU | 25.23% of one core |
| Average outbound traffic per client | 74.68 KiB/s |
| Infantry cartridges spent by final sample | 14,400 |
| Recorded battlefield bodies by final sample | 317 |
| Client state comparisons | Eight matched |
| Backpressure skips | Zero |
| Captured browser or protocol errors | Zero |

The server clock now accumulates elapsed time and executes fixed simulation steps after delayed callbacks. The earlier callback-only clock achieved about 17 updates per second in this workload. Recovery work after a suspended machine is bounded to prevent one callback monopolizing the process.

The multiplayer assertion compares full reconstructed battle state for the seven WebSocket clients. The browser additionally checks every unit's manpower, rounds, morale, health and ownership against the server at the same paused authoritative time. Existing regression tests cover ownership rejection, reconnects, fog filtering, GM control and delta recovery.

The focused regiment benchmark measured 144.0 FPS over 60 sampled frame intervals after warm-up, with the opposing regiment outside most of the camera framing. The 4v4 sample provides the more representative loaded rendering measurement.

This iteration uses the game's original low-poly art and procedural equipment animation. Close melee still permits some intersecting equipment, and movement uses formation steering with local offsets. Further work includes more detailed contact avoidance, independently simulated cavalry and gun crews, extended WAN soak tests and eight simultaneously rendered browser clients. The recorded 40-second local network test and accelerated pacing tests establish the measured scope.

Raw evidence is stored alongside this report.

- [Browser measurements](browser.json)
- [Live 4v4 measurements](network.json)
- [Complete pacing measurements](pacing.json)
- [Three-rank volley](volley.png)
- [Cinematic volley](volley-cinematic.png)
- [Smoke](smoke.png)
- [Bayonet contact](bayonets.png)
- [4v4 overview](4v4.png)

Run the following from the project directory to reproduce the engine checks and pacing scenario.

```powershell
node scripts/check.mjs
node scripts/test.mjs
node scripts/verify-infantry-simulation.mjs
```

The browser scripts use Playwright from the workspace browser-tools directory and the locally installed Edge executable.

```powershell
$env:PLAYWRIGHT_MODULE=(Resolve-Path '../tmp/browser-tools/node_modules/playwright').Path
$env:BROWSER_BINARY='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
node scripts/verify-infantry.cjs
node scripts/verify-infantry-network.cjs
```
