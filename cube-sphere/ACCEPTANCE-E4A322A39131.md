# AFTERFALL A.3.9.1.3.1 — Procedural Global Geographic Structure
Status: implemented first geography phase, pure JavaScript validations passed, actual browser acceptance pending.
Code commit 865a4a2a57c1f36c3c9195fc994556a479998b28.
Reference branch stable-cube-sphere-e4a322a3912 at 903d062c586dfeb5f32334457ecb35310b931f20.

## Architecture
One seed-only deterministic geography factory, createGeography(seed), accepting unsigned 32-bit integer seeds (0–4294967295). Default 206414; URL parameter ?seed=... and developer-mode world generator. Changing seed reloads the page and discards both in-memory sessions after explicit confirmation. No persistent save migration. No fixed geographical locations. Generator revision A.3.9.1.3.1-geo-v1.
3–5 seed-generated continental source centers and 9–12 seed-generated tectonic regions, spherical random orientations, separated centers, variable angular radii. 3D noise shapes coastlines; an equal-area sample calibrates a target land fraction of 37–53%. Continental source count is not the count of connected landmasses. The plates are stylized weighted tectonic fields, not a physical geological evolution model. Seed-generated rotation axes and speeds determine pairwise convergence/divergence; smooth local weights blend compression, extension and uplift potential. Base geography supplies a continuous signed height and metadata from unit direction. Bounds -500 to +1050 m are conservative base-stage limits; final 4500 m mountains are deferred. Sea level remains 0. Existing reference topology and adaptive quadtree use the same base height function; collision uses the actual triangle mesh rather than an independent height noise. Color thresholds updated for the base relief. Ray origins/ranges expanded to cover stage altitude bounds. No separate mountain meshes.
The underlying geography is independent of chunks, player and LOD; discrete rendered mesh approximations remain resolution-dependent. Water is still a preview, not complete planetary hydrology. No terrain editor, snow/ice simulation, erosion, chain graph or final mountain passes in this phase.

## Automated evidence
100 distinct seeds, 512 equal-area directions per seed, 51,200 base samples and 51,200 reversed-order repeat samples with independent factory instances. All 100 sample vectors distinct; max repeat error 0; land fraction 36.52–54.30%; sampled extrema -473.57 to +957.50 m; all 100 seeds show inland uplift potential above 0.03. Shared-node alias checks 1536, max field difference 2.84e-13 m; 24,578 reference nodes match generator exactly. Reference seed sample land 42.1875%, 3 continental sources, 11 plates, sampled extrema -469.45 and +663.09 m. Sample extrema are not exact global extremes.
All prior pure JS audits pass: 22/22 physics, integration, camera orbit (1800 steps), legacy LOD audit and new hierarchy audit (122 meshes, 321280 triangles, 18944 boundary segments, 1184 seam rays, max seam difference 7.28e-12 m, zero errors). Additionally 1200 physics steps each on actual adaptive triangle data for seeds 206414, 0 and 4294967295: 2 jumps and landings per seed, zero invalid steps and recorded penetration, dry spawn for all three. These are code-level tests, not live WebGL tests. Multi-seed coarse coverage is not exhaustive testing of every possible seed or every full terrain mesh.

## PG criteria status
| ID | Status |
|---|---|
| PG-01 | Pass for 100 sampled seeds; same generator version, independent instances, exact sample repeat |
| PG-02 | Pass for 100 sampled seeds (distinct height sample vectors) |
| PG-03 | Base phase has no manually set land/plate positions; final mountain locations not yet implemented |
| PG-04 | No manually modeled terrain/mountains; adaptive mesh generated from field |
| PG-05 | Base field order independent, reverse sampling tested; final chain graph pending |
| PG-06 | Base field has no player input |
| PG-07 | Spherical coordinate field continuous across all face boundaries; final chain crossings pending |
| PG-08 | Shared continuous base field used at all LODs; approximated geometry changes with resolution |
| PG-09 | Pending ridge network and branches |
| PG-10 | Pass 100-seed coarse test |
| PG-11 | Base field exact repeat, existing hierarchy rebuild tests passed; actual streaming stress pending |
| PG-12 | Shared height field for mesh generation; collision against active triangles; hydrology integration pending |

## M criteria status
M-01–07: pending major chain geometry, peaks, valleys and passes (base geography only).
M-08: preliminary elevation color bands; slope/material and snow classification pending.
M-09: hierarchy geometry audit passed, live visual confirmation pending.
M-10: no missing sampled rays; live collision stress pending.
M-11: physics and mathematical camera regressions pass.
M-12: radius/area preserved.
M-13: browser PC/mobile performance pending; new field is more expensive, no FPS claims.
M-14: geography diagnostics implemented; mountain-specific metrics pending.
M-15: continuous seed-based height field and tectonic metadata available; hydrological graph and drainage not implemented.

## Browser acceptance
1. Load latest index.html with no seed parameter; default seed 206414; dry spawn; game/developer mode intact.
2. Inspect globe, mouse rotation and new continents/ocean basins. Do not expect final Himalaya silhouettes yet.
3. In developer mode run Geografitest (100 frø), copy report, then run Quadtree and physics tests. These synchronous audits may temporarily block the browser.
4. Try another seed using developer input (reload confirmation); verify different geography and repeat same seed via URL. Verify dry spawn and physical controls.
5. Return to 206414; quick planet test and 60 s physics before full long stress. Report active frame timing and any visual discontinuities. Existing performance goals remain unverified for this version.
6. Subsequent A.3.9.1.3.2 generates global seed-derived mountain chain graph (one to two dominant chains, secondary chains, variable lengths/orientations/branches). Final peak height, valley/pass shaping, material/ice and drainage phases follow. 
