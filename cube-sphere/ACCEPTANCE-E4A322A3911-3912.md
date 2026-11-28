# AFTERFALL A.3.9.1.1 / A.3.9.1.2 — acceptance record
Scale commit: c21c9b204554370cd651e0979dcf001128906fc6
Hierarchy commits: 2cd6279e6fbac8b6d27447c6e38d47155827d34d, 5afaaa703d9f3db2f4dccfd5f2e91dafd1237ba5, d8dbde2010e51f2ba86b7acf38f00f99a0d3a705.
Status: implemented prototype; pure JS and mock runtime tests pass. Actual browser, visual, GPU and mobile tests pending. No edits to stable branches or construction-integration.

## Scale and choices
Six faces with 16384 m nominal side and central great-circle arc; R=2*16384/pi=10430.37835047 m; circumference 65536 m; reference sphere 1367.130551 km². Radial projection is not equal-area and local nominal map distances differ from physical lengths. Seed and angular base terrain height function retained (relief heights in metres unchanged), gravity 9.81 m/s², sea level zero. Existing terrain layout is broadened; new mountains, regional geology and hydrology are not implemented. Existing base topology N=64 and 96 macro footprints retained. Physical movement speeds unchanged; nonphysical test speeds scale with radius. Step fixture threshold corrected to fixed physical distance to avoid scaling the test itself.
Globe: independent orbit vector and up vector; left mouse drag yaw and pitch, unrestricted pole traversal; wheel zoom range 1.25–5 radii; keyboard movement and arrow steering inactive in globe only. Player physical position/heading unchanged while orbiting; no pointer lock in globe mode. Touch drag via Pointer Events exists but full mobile controls not yet tested.

## A.3.9.1.1 criteria
| ID | Acceptance criterion | Evidence |
|---|---|---|
| S01 | Six closed faces, no outer boundary; face side 16384 m and radius within 0.01 m | Pass JS |
| S02 | 150 face coordinate round trips, max error <1e-8 m | Pass, 0 |
| S03 | 816 shared-border coordinate direction checks, <1e-10 | Pass, 1.11e-16 |
| S04 | Existing 3072 legacy LOD pair tests and 49152 seam samples, zero errors | Pass JS |
| S05 | 22 physics cases pass including fixed-step FPS and jumps/falls | Pass JS |
| S06 | Existing camera oracle passes | Pass JS via physics audit |
| S07 | Mouse orbit reaches all 6 faces; orthogonal unit basis errors <1e-10 | Pass, 1800 steps, max orthogonality 1.67e-16; browser input pending |
| S08 | Game/developer snapshots remain independent | Pass store test; UI pending |
| S09 | Start on dry terrain, elevation >=5 m and slope <=25° | Pass JS at reference scale mesh; actual start visual pending |
| S10 | No change to protected branches | Verified blobs |

## A.3.9.1.2 criteria
Adaptive quadtree leaves within 96 macro meshes (4096 m nominal); split sizes 4096,2048,1024,512,256,128,64 m. Each leaf uses 8 subdivisions internally. At finest leaf, nominal interior spacing 8 m. Macro boundaries retain 64 m sample spacing independently of refinement; zipper strips join to same canonical vertex set (no skirts). Coarse boundary resolution is a deliberate compromise; local resolution can vary across strips. 0.10 m is a future edit-grid target, NOT implemented. No full fine-resolution world arrays are allocated.
| ID | Acceptance criterion | Evidence |
|---|---|---|
| Q01 | Seven depth levels, min leaf 64 m, interior spacing 8 m | Pass, depth histogram includes all |
| Q02 | Each macro covered once, total UV triangle area equals macro area, no bad winding | Pass, 122 meshes, 321280 triangles |
| Q03 | No nonmanifold edges or missing/extra macro boundary edges | Pass JS |
| Q04 | Identical seam vertices for coarse and refined neighbors, including cube edges | Pass, 296 pairs, 18944 segment comparisons |
| Q05 | Sample both meshes on shared seams, error <=0.0001 m | Pass, 1184 ray checks, max 5.46e-12 m |
| Q06 | Active mesh collision uses rendered triangle positions; sample ray error <=0.002 m | Pass JS, max 3.64e-12 m, zero missing |
| Q07 | Near player leaf 64 m; deterministic rebuild | Pass sampled focus positions and two rebuilds |
| Q08 | Bounded resident macro registry; prior geometry disposed; no stale mesh commit | Pass mock scene, 96 macro meshes, 186 live geometry objects, 33 cancelled jobs; actual GPU pending |
| Q09 | Normal queued generation cooperatively sliced, 5 ms soft work budget | Implemented; 4036 slices in mock; max single slice 23 ms, urgent full build max 721 ms in mock, so hard latency requirement not met/validated |
| Q10 | Sample actual adaptive terrain physics: 1200 steps, no invalid step or penetration >0.01 m | Pass JS/mock, 48.98 m, 2 jumps/landings |
| Q11 | Return to starting area gives identical settled mesh signature | Pass mock |
| Q12 | Preserve all previous diagnostics, orbit and session modes | Implemented; legacy tests pass; UI/browser pending |
| Q13 | PC sustained >=60 FPS, mobile >=30 FPS, no persistent resource growth over 15 minutes | Pending actual tests; no FPS inferred from sandbox |
| Q14 | 64 m finest-leaf addressing deterministic across future hydrology/building | Canonical coordinates available; future hydrology, edit persistence, building and 0.10 m mesh not implemented |

## Runtime mock evidence before final minor developer-travel optimization
Five stations including seam, corner, antipodal region and return. Settled terrain triangles 47872–91456; leaves 207–549; 186 live mock geometries. 359 geometry creations, 173 disposals, 79 incremental builds, 33 cancelled jobs, no failures; 1200 controller steps, 986 grounded/214 airborne, 2 jumps and landings, 0 penetration. Coarse-only globe 33792 terrain triangles. Mock timings not hardware benchmarks. Final syntax and all pure audits pass. Fast nonphysical developer travel now uses existing collision mesh while refinements run, while physical support can force urgent finest leaf builds. Synchronous urgent build and GPU upload remain possible sources of hitches.

## Browser acceptance
1. Download latest cube-sphere/index.html; verify build A.3.9.1.2, dry spawn, standard WASD/shift/space/mouse.
2. Developer globe: rotate with mouse horizontally, vertically, diagonally and over poles; wheel zoom; confirm WASD/arrows do not move player or globe. Return to first person, position and orientation unchanged.
3. Run integration, legacy terrain, physics and Quadtree audits. Copy Quadtree JSON.
4. Observe leaf depth histogram, pending queue, terrain polygons and frame time while walking and changing mode. Check macro seam and visually inspect terrain/water.
5. Run 60 s physical and quick planetary stress before 15 min tests; check actual GPU count, frame statistics and resource disposal. Report hitches with positions. Mobile testing pending.
6. 0.10 m editing, water geometry and full-scale regional terrain generation deferred; no new Pages deployment.
