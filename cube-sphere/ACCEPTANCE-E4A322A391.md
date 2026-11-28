# A.3.9.1 — Early Gameplay Integration
Status: implemented in cube-sphere-integration, awaiting actual browser acceptance. Final code commit a773f8fbc7ca481ce7cb58ee00682f29a8cf1ef1.
Stable A.3 reference: stable-cube-sphere-e4a322a3 at 180f71e66e6d253e05cfda5cfdea261e9713d629.
A.2.1 stable reference and construction-integration verified unchanged.

## World scale decision
Interpret 4096 x 4096 m per face as nominal map coordinates and 4096 m great-circle distance across the center of a projected face. All six faces are needed (one original plus five other faces). Radius 2*4096/pi = 2607.5945876 m, circumference 16384 m, nominal coordinate area 100.663296 km², actual reference-sphere area 85.4456594 km². This is a radial cube projection, not equal-area. Local meter distances differ from nominal coordinates. Terrain relief changes actual terrain area. N=64 intervals per face, PATCH=16, 96 footprints; nominal spacing 64 m, footprint 1024 m. The original fine terrain resolution is not restored yet; future scaling must use hierarchical chunk streaming and localized elevation detail. LOD distances/hysteresis scale with radius. Heights remain in meters, physics parameters unchanged. No hydrology migration.

## Shared runtime
One renderer, topology, chunk catalog, active mesh registry, physical controller, camera and diagnostics implementation. Default game mode uses physical movement and dry spawn. Developer mode retains all previous tools and fast movement. Independent in-memory session snapshots preserve player body, heading, pitch, direction, travel and camera mode. Mode transition prohibited during active tests or automatic edge route; pointer lock released, pending inputs cleared. Developer operations cannot mutate player state through public diagnostic movement APIs in game mode. Both modes use the same immutable base terrain and caches; diagnostics counters remain shared, not isolated telemetry. No persistent saves, inventory, survival or touch UI yet. The engine facade window.AFTERFALL_ENGINE provides read-only world/player state, mode switch, face-coordinate conversions, and terrain queries for future integration. No new public deployment.

## Development evidence
- 150 face coordinate round-trips: maximum coordinate error 0.
- 816 shared-border coordinate checks: maximum unit-direction error 1.11e-16.
- Session storage test: game state preserved after developer mutation, independent nested objects.
- Dry spawn: +X, node 254, elevation 10.5143 m, slope 9.0651°.
- Rescaled physics audit 22/22 passed; geometry streaming audit 0 errors, 3072 pairings, 49152 seam samples, max seam difference 1.82e-12 m.
- JS syntax check passed. The above are development JS tests, not live WebGL/UI runs.
- Physical stress timing now records frame gaps >1 s separately instead of contaminating active FPS, and does not advance physics during that gap. Actual timing behavior still needs browser testing.

## Browser acceptance
1. Starts in game mode on dry land; WASD, shift, space, mouse/piltaster work.
2. Walk to a recognizable point. Record engine snapshot; enter developer mode; jump to an edge, perform test, toggle globe, then return to game. Original player position, heading, body and travel restored (before next simulation tick).
3. All old developer buttons and reports accessible, including geometry, camera, both stress modes, fall and capsule visualization.
4. Test switch while stress active: rejected; after stop, permitted.
5. Integration audit ok; rerun physics and terrain audit; 60 s physical stress.
6. Full 15 min stress regression on enlarged world if short tests pass. Mobile and actual FPS remain open.
7. Original construction integration and both stable branches remain unchanged.
