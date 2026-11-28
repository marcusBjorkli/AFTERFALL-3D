# A.3.9.1.3.2 — Procedural Hierarchical Mountain Chains
Code commit c8fb88d937ee1d2919d20110a937840ede8573b3. Generator A.3.9.1.3.2-ridge-v1.
Status: implemented main spine stage. Browser and visual acceptance pending.

## Architecture
Seed-only ridge system on unit sphere, using independent seeded PRNG, continental source samples and tectonic uplift potential from A.3.9.1.3.1. For each chain, compare 40 candidate curved paths; score land fraction, uplift potential, continental character and spacing from earlier ridges. This is a heuristic, not a requirement that every chain follows a convergent boundary. In particular, seed 54859 has very weak mean compression on its two main spines. Separation is a soft preference; secondary belts may overlap or merge. Long ridges can uplift former sea floor and modify the coastline. These are deliberate first-stage compromises to be reviewed in subsequent geography shaping.
1–2 primary and 1–3 secondary chains, 18–24 km and 8–14 km arc lengths, respectively. Nominal full widths 5–9 and 3–6 km, locally modulated. 33 nodes per primary spine and 21 per secondary, connected parent IDs and prepared branch anchors. Crest profiles 4100–4500 m primary and 2200–2800 m secondary. Actual terrain height = maximum of base terrain and compact tapered ridge uplift contributions; peak cap 4500 m. Uses same global height field for reference and quadtree mesh vertices, actual triangle collision retained. No extra mountain meshes or manual geographic positions. Approximate broad ridge profiles, not final pointed peaks or geological erosion. Detailed branches and massifs follow in .3.3, valleys and passes in .3.4.
Adjusted ray origin and range for 4500 m heights, globe zoom minimum above maximum terrain, dry spawn search below 800 m, temporary elevation colors. Developer ridge selector visits generated apex, not ordinary gameplay fast travel. Existing gameplay/developer sessions and diagnostics retained.

## Automated evidence
100 distinct seeds (including 206414, 54859, 0 and 4294967295); 100 distinct graph fingerprints; 348 chains (153 primary, 195 secondary), 9144 nodes; 25600 coarse height samples and 25600 reversed-order repeat samples, max repeat error 0. All 153 primary chains span multiple cube faces. Primary lengths 18032.92–23947.76 m; sampled graph apex range 4104.44–4497.53 m. Minimum sampled pre-uplift land fraction on any selected chain 70.59%; final sampled global land fraction 37.5–55.86%. 1536 active-world seam field checks max error 9.09e-13 m. Zero errors after endpoint fade correction.
Reference seed 206414: M1 21.143 km, 4134.48 m, +Y/-X/-Y; three secondary chains. User seed 54859: M1 23.914 km, 4181.54 m; M2 19.432 km, 4385.53 m; two secondary chains. Main ridges' sampled node separation on 54859 ~14.5 km, secondary ridges may approach ~409 m. Not a guaranteed separation constraint for arbitrary seeds.
All prior pure audits pass: geography, integration, orbit, physics 22/22, legacy geometry, hierarchy 122 meshes / 321280 triangles / 18944 border segments / 1184 seam rays / zero errors. Additional dry-spawn physical runs of 1200 fixed steps for each of four seeds, 4800 total, 8 jumps and landings, zero invalid steps and recorded penetration. 17 apex support samples across four seeds: all valid, mesh altitude within approximately 0.14 m of field apex. Physical runs are lowland spawn runs, not exhaustive cliff traversal. Tests are code-level, not actual WebGL/browser tests.

## Acceptance criteria
| ID | Criterion | Status |
|---|---|---|
| C01 | 1–2 primary and 1–3 secondary chains per seed | Pass 100 seeds |
| C02 | Primary arc length 18–24 km; secondary 8–14 km | Pass |
| C03 | Primary crest 3800–4500 m, global cap 4500 m | Pass graph nodes and coarse samples |
| C04 | Exact repeated graph and field samples for same seed | Pass |
| C05 | Unique graph fingerprints in 100-seed set | Pass |
| C06 | Parent node IDs valid; branch anchors available | Pass spine connectivity; actual branches pending |
| C07 | Global spherical directions independent of cube faces | Pass; all sampled primary chains cross faces |
| C08 | Shared-edge field difference <1e-7 m | Pass |
| C09 | Existing adaptive seam, winding and collision audits pass | Pass reference seed |
| C10 | Continental/uplift scoring and geographic separation | Implemented heuristic; strict independent ranges and convergent-boundary association not yet guaranteed |
| C11 | Preserve physical controller, camera, globe and existing modes | Regression math passes; real UI pending |
| C12 | Dry spawn and local apex collision support | Pass four seeds |
| C13 | Browser PC >=60 FPS/mobile >=30 FPS and no long-term leaks | Pending |
| C14 | Visually natural sharp peaks, branches, valleys, pass routes | Deferred next stages, not satisfied by broad spine |
| C15 | Water/ice/hydrology and terrain editor | Deferred |

## Practical browser checks
Download latest HTML, use developer world seed 206414 and 54859, rotate globe, inspect ridge structure, visit each main ridge via selector, check first-person movement and return to game mode. Run Fjellkjedetest (100 frø), copy fjellrapport, then Quadtree-test and Fysikktest. Audits synchronous, may block UI temporarily. Run short physical and planetary stress before long tests. Send actual runtime report. No new Pages deployment. 
