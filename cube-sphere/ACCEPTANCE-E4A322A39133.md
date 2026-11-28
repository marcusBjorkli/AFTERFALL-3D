# A.3.9.1.3.3 — Procedural Mountain Massifs, Peaks & Branching Ridges
Code commits 7e5369d95a71adebe6119eaca940c644189f0c8d and 6916dbaae7f22a7be329ec39f10c2937594a8b4c. Generator A.3.9.1.3.3-massif-v1.
Status: implemented; development validation passed; actual WebGL, visual and performance acceptance pending.

## Physical terrain and globe
Physical radius 10430.37835047 m, nominal face 16384 m, height cap 4500 m, unchanged gravity and Quadtree. 4500 m is 43.14% of radius, explaining exaggerated silhouette at actual scale. No seed-dependent physical radius changes. Globe now defaults to separate cartographic atlas at 6% radial relief, maximum possible visible height 270 m (2.59% of radius), with unchanged sea-level radius and angular locations. Optional Physical height 100% retains original physical terrain view and collision-capsule visualization. Mouse orbit retained in both modes. Atlas uses 24578 canonical reference nodes, 49152 land triangles, separate clipped water preview, two disposable geometries where water exists; not an independent physical world. Atlas released when leaving compressed view. Its coarse resolution and existing water-preview limitations remain. Actual terrain, collision, movement, elevation readings and physical diagnostics never use atlas geometry. Globe diagnostic verifies scale numerically; no actual browser rendering inspected by implementer.

## Mountain detail
Independent detail PRNG stream preserves existing main chain metadata exactly for tested seeds. 8–16 first-order branches per main chain, 4–8 per secondary chain; second-order branches every third first-order branch. Seed-derived direction, length, width and taper. Stable parent/anchor IDs. First-order lengths 1.2–4 km primary, 0.7–2.5 km secondary; second-order 0.4–1.5 km. Anisotropic summit caps and sharper ridge cross sections, compact continuous influences combined by maximum; seed-derived rock rib texture applied per influence before max to avoid winner-switch height discontinuity. Target crest capped at 4500 m. This is a geometric landscape proxy, not a geologic erosion or overhang model. No manually placed mountains, separate physical mountain meshes or predetermined geographic directions.

## Acceptance tests
| ID | Criterion | Evidence |
|---|---|---|
| D01 | 100 distinct seeded graphs, independent repeat and reverse sample exactness | Pass 100/100, zero repeat error |
| D02 | 8–16 / 4–8 first-order branches per chain, second order attached to first | Pass sampled seeds |
| D03 | All branch parent/anchor links and spherical coordinates valid | Pass, zero anchor mismatch |
| D04 | All target peaks reached by continuous field and <=4500 m | Pass, 3278 peaks |
| D05 | All main chains preserve lengths, heights and cross-face structure | Pass 100-seed range checks; exact original spine metadata checked in four seeds |
| D06 | No seam or mesh audit regressions | Pass reference seed |
| D07 | Peak neighborhood profile is evaluated rather than assumed | 13112 offset samples; 2189/3278 generated summit targets exceed at least 3 of 4 samples by >15 m at 150 m nominal arc offset. Not all target peaks are separate local maxima. |
| D08 | Atlas relief 6%, <=270 m above sea, physical height unchanged | Pass four seeds |
| D09 | Active terrain support at sampled peaks and branches, valid physical steps | Pass 41 support targets and 4800 steps across four seeds; actual traversal of steep slopes not exhaustive |
| D10 | Visual rounded atlas, natural cliffs and ridges, actual mouse and mode isolation | Pending browser check |
| D11 | PC >=60 FPS, mobile >=30 FPS, resource stability | Pending browser check |
| D12 | No changes to protected branches | Verify blobs |

## Development evidence
100 seeds incl. 206414, 54859, 0, 4294967295; 348 chains, 4149 branches (1135 second order), 33936 branch nodes, 502 branches crossing cube faces, 3278 summit features, 13112 peak-offset probes. Exact repeat errors 0, anchor error 0; maximum sampled relief-profile inclination ~82.28 degrees (not full rendered surface slope survey). 1536 shared-field checks max error 1.59e-12 m. Reference 206414: 43 branches, 34 summit features. Seed 54859: 50 branches, 39 summit features. Original main spine metadata identical in four checked seeds. Existing geography, integration, orbit, physics 22/22, legacy and hierarchy 122 meshes / 321280 triangles / 18944 segments / 1184 rays all pass. Atlas max displayed reference sampled height 241.43 m, ratio 2.31%; scale error 4.51e-12 m.
4 seeds, 1200 lowland physics steps each, 8 jumps and landings, zero invalid steps and recorded penetration. 41 selected apex/branch mesh support probes all valid; largest field-to-mesh height difference 42.86 m. This is terrain approximation error, not a seam gap: sharp relief is under-resolved in places by current 8 m interior / 64 m macro edge spacing. Adaptive slope/curvature detail and seam refinement should be improved before full landscape acceptance. All tests are JS development tests, not actual browser/GPU performance. Detailed valley carving, passes, snow/ice and hydrology deferred. No Pages deployment.

## Browser acceptance
Download latest HTML, confirm version .3.3. Test default atlas and 100% globe mode, rotate all directions, confirm return to original physical position. Inspect both main chains with seed 54859 and reference seed 206414; visit mountain ridge; test movement and camera. Run Fjellkjedetest (100 frø), Kopier fjellrapport (includes atlas), then Quadtree-test and Fysikktest. Record FPS and hitches during actual movement, and any broad/rounded ridges, coarse boundary artifacts or coast preview defects. Do not approve final geographic aesthetics based solely on numeric checks.
