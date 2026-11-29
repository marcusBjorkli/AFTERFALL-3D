# AFTERFALL A.3.9.1.3.4.3.L1 — Loading & Failure Recovery

Status: **isolated Earth-sized prototype**. The live main game and original C.3.7 remain unchanged.

## Implementation

- Visible boot overlay before dynamic module loading; circular **rotating loading indicator**.
- Deterministic stage-based percentage (0–100) for graphics-module import, initial world/renderer setup, and generation of near-player terrain tiles. The percentage is **not a byte download estimate**.
- At 100% the animation stops and the **Åpne testverden** button becomes enabled.
- If a module import, graphics startup, rendering loop, or WebGL context fails, the spinner **stops**, the loading state becomes **failed**, and an explicit error reason and **Prøv igjen** button appear.
- Watchdog: detect no measured loading progress after 30 s or no completion after 120 s; timeout is suspended for tab-hidden periods for the progress-stall check. Note that a totally blocked browser main thread cannot be handled by a JavaScript watchdog until it becomes responsive again.
- All errors are contained in the isolated preview: none of these modifications are activated in the production game.
- Existing first-person WASD/mobile joystick controls, 64-m chunks, globe, catchment/river/lake diagnostic atlas, 6,371-km radius and seed 206414 remain.

## Automated acceptance

1. Page loads; loading manager is created before any 3D imports.
2. Modules resolve, near terrain loads, indicator shows **100%**, spinner animation has stopped and the button is enabled.
3. First-person movement, collision and globe/hydrology diagnostics remain functional (existing smoke suite).
4. Simulated failure of `earth-app.mjs` import shows `MODULE_IMPORT_FAILED`, does not enable the play button, **stops the animation**, and displays retry.
5. Runtime JS errors, unhandled rejections and WebGL context loss trigger the same fail-state.
6. Local test on Windows PowerShell:
   - `./scripts/Test-EarthLab.ps1`
   - `./scripts/Start-EarthLab.ps1`
7. CPU and WebGL testing from CI is not a substitute for visual/mobile testing. No promise of physically meaningful water geometry, planet-scale streaming or C.3.7 editing is made by this UI change.

## CI notification discipline

Automatic `push` and `pull_request.synchronize` runs are disabled for this prototype. CI runs only on explicit ready-for-review transition or a manual Actions dispatch. Leave PR as draft after a test run.

## Restore/recovery

Use the prototype's retry button to reload if an error occurred. This version does not change browser save files or saved geography. The spinner cannot infer the completion time of remote downloads; it reports stage completion and local tile readiness.
