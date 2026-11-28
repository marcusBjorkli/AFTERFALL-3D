# AFTERFALL — Approved development sequence (option 1)
## Continental proportions → basic hydrology → C.3.7 construction

**Branch:** `feature/continental-relief-hydro-foundation-a391343` (isolated draft; not the active game)

**Decision:** Finish Earth-sized planet streaming, physical/geodesic representation and continental relief first. Establish deterministic hydrology before excavation, grading, huts, houses and bridges. Do not start advanced water physics or spaceflight now.

### Stable invariants
- Production Cube-Sphere remains on its active physical radius until a tested, migration-safe switch is separately approved.
- Earth-sized lab physical R = 6,371,000 m, seed = 206414.
- Preserve concept of 64 m near-terrain chunks and 0.1 m player edits; no editing or construction feature is yet implemented in the new lab.
- Canonical cube-face seams must not create discontinuities in topological drainage.
- Do not use renderer-only curvature as a substitute for physical Earth-scale geometry.
- Do not allow hydrological preview geometry to be mistaken for walkable or collidable water surfaces.

### Current implementation (first deliverable)
1. **Continental relief foundation:** Earth-lab terrain continues to derive mountains, plateaus and lowlands from fixed global directions. Existing unit tests verify a bounded mountainous share and deterministic elevations, but this remains a new experimental landscape rather than a migrated copy of original mountains.
2. **Global watershed graph:** Canonical shared nodes on six cube faces with weighted spherical areas and 8-neighbor reach connections.
3. **Ocean-oriented drainage:** Priority-flood routing with receiver pointers, strict no-loop flow and upstream catchment area.
4. **River centerlines:** coarse geodesic directed reaches above a configurable contributing-area threshold.
5. **Lake/mountain-lake candidates:** inland depressions with positive required fill depth; no precise shoreline or authoritative lake level yet.
6. **Steep reach candidates:** identify reaches where a later local high-resolution solver may place cascades or waterfalls. A coarse reach *cannot* establish a physical waterfall drop.
7. **Diagnostic atlas:** optional river and lake-candidate overlays on Earth-sized planet globe, not game terrain meshes.
8. **Tests:** deterministic seed, topology seam/corner aliases, catchment outflow, depression routing, acyclic receivers, geometry/terrain regression and WebGL smoke testing.

### Major unfinished acceptance gates
**P01 — Earth-size streaming.** Continuous planetary traversal across face seams, arbitrary regions and rebase cycles. The current lab uses a limited tangent-cap prototype, not a complete planetary streamer.

**P02 — Relief proportions.** Area-weighted biome-independent relief classification and adjustable mountain footprint; cross-check global land/sea fractions, coastlines and lake basins before modifying terrain source. No uncalibrated reduction of mountain *height*.

**H01 — Full hydrology network.** Convert prototype global drainage into stable high-resolution regional river centerlines, with drainage-derived tributaries, lake outlet/inlet connectors, monotone water levels and authoritative lake/river beds.

**H02 — Local water geometry.** Share terrain sampling and waterline classification; ensure no floating water, missing water at junctions, cracked LOD/cube-face seams, doubled river surfaces, underwater trees or missing sand substrate.

**H03 — Waterfall geometry.** Detect short-scale changes in real channel bed elevation. Waterfalls should have physically plausible drops and discharge paths, not long coarse-grid slopes flagged as falls.

**H04 — Interactive hydrology diagnostics.** River IDs, source, outlet, elevation profiles, water depths, local bank sections, test screenshots and automated regression evidence.

**C01 — Construction-first gameplay after H01–H03.** Restore C.3.7 manual digging/planering with editable 0.1 m surface, conservation of material, valid ground surfaces, terrain collision, buildings, foundations and bridges.

### CI requirements
- `node --test cube-sphere/tests/planet-scale.test.mjs cube-sphere/earth-lab/earth-model.test.mjs cube-sphere/earth-lab/hydrology-model.test.mjs`
- Run automated WebGL first-person movement/globe smoke tests; capture screenshots.
- On real devices: PC ≥60 FPS and iPhone ≥30 FPS target (not yet validated).
- No branch merge or active game replacement until all necessary gates pass.

### Next concrete development
1. Fix any remaining browser movement/streaming regression in Earth-lab.
2. Calibrate and expose measured continental relief **area** rather than counting terrain sample points alone.
3. Develop multi-resolution hydrology: use coarse geodesic receivers as a constraint for regional watershed refinements.
4. Only then bind hydrological surfaces, banks, mountain lakes and waterfalls to the same terrain renderer and collision model.
