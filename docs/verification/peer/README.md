# Browser-host multiplayer — 0.12.0

Native WebRTC data channels carry commands and compact state between guests and a dedicated authoritative Worker in the hosting browser. Manual invitation/reply exchange supplies signaling. No Node multiplayer server, hosted signaling service or TURN relay is used. Optional Google STUN discovers direct internet routes; LAN-only mode disables it. Protocol 10 requires matching updated clients.

## Verified

- [Live GitHub Pages check](live-ui.json) at <https://sir-jaughn.github.io/Serendipity/>: default STUN discovery, invitation links in existing and freshly loaded tabs, two commanders, a real owned movement order, deployment, battle and host shutdown. Approximately 28.87 FPS per browser over a three-second idle/movement observation at Performance settings. No model errors, lost WebGL contexts, page errors, WebSockets or discarded Worker simulation time. Both clients ran on one machine; this does not verify a connection between separate internet networks.
- [Rendered two-player interface](ui.json): real Edge pages used Host, invitation, reply, Ready, deployment and battle controls. Twenty regiments, two owners, no browser errors. Ending the hosted room disconnected the guest. No WebSockets and zero Node rooms. [Host screenshot](host-lobby.png), [guest screenshot](guest-lobby.png), [battle screenshot](guest-battle.png).
- [Eight native WebRTC clients](eight.json): 80 regiments, ten per owner, same complete battle JSON at simulation time 30.90 seconds on all eight clients. Foreign corps orders rejected. A disconnected guest completed a fresh invitation/reply exchange and recovered the same identity. No WebSockets, Node rooms or browser errors. Renderer excluded to isolate the transport and Worker.
- The 30-second eight-client observation plus command/reconnect setup advanced 33.20 simulation seconds. Worker debt finished at 0.0076 seconds; no fixed-step time was discarded. Outbound logical payload increased by about 9.4 MB across all eight recipients (including local host delivery). This is not a WAN or bandwidth-free claim.
- Automated suite: 126 tests plus 11 legacy checks passed. Application, server and authoring modules passed syntax checks.
- Bounded reliable packet framing reassembles large Unicode snapshots; rejects invalid, reordered, excessive and expired fragments. Authority validates owners, protocol, room capacity, command size/rate, fog privacy and resume tokens. Public player snapshots contain no resume secrets.

## Limits

Two rendered clients plus eight transport clients were tested locally. Eight rendered clients previously fell below the rendering target on the shared test machine; that result remains unresolved. No eight-device internet match or restrictive-NAT connection was verified. Direct connection can fail on some networks because no relay fallback exists. The host's upload and CPU affect every guest. Browser background scheduling/sleep can delay simulation; keep the host visible and awake. Closing/refreshing the hosting tab ends the room. Logical host/GM handoff does not transfer the Worker; no physical host migration or persisted browser recovery exists.

Invitations include connection descriptions and network discovery information; exchange them privately with intended players. Each invitation pairs one guest. No new join is permitted after deployment; existing seats may resume. GitHub Pages only serves static files. An existing Render service must be suspended separately to stop its traffic.

## Deployment

The public repository's `gh-pages` branch contains the static `dist/` files at its root plus `.nojekyll`; GitHub Pages publishes that branch's root. Source and tests are retained on `release/browser-host-0.12.0`. The existing `main` branch was not updated. GitHub Actions built the client and models, checked deterministic generated files, checked syntax and passed the full suite for the initial source release. The invitation fix was subsequently verified locally and on the live URL. Future deployments must update the static publishing branch as well as the source branch.
