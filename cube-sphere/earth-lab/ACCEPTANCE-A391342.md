# AFTERFALL A.3.9.1.3.4.2 – Earth-Sized Planet Foundation

**Status:** isolated experimental implementation; **not merged** into live world, C.3.7, or `cube-sphere/index.html`.

**Approval:** revised development plan, option 1, with a separately testable Earth-sized environment.

## Scope that is implemented

1. **Physical planetary scale:** 6,371,000 m radius using the previously defined mass-aware Earth reference profile. Reference surface gravity from mass is available; walking/jumping use a constant 9.81 m/s² within the prototype.
2. **Global coordinates:** six-face cube-sphere direction and inverse mapping, with shared canonical directions at cube face edges. Positions and directions remain in JavaScript Float64 on CPU.
3. **Floating local origin:** player is simulated in east/up/north tangent coordinates and re-anchored after 3.4 km. Geometry is converted to local Float32 coordinates for the GPU. This reduces jitter at planetary radius.
4. **Deterministic geography:** seed 206414, three large continental regions, a sea-level test and finite mountain belts. This is a **new Earth-size test generator**; it does not claim that the existing mountain graph or modified geography can be migrated unchanged. The prototype aims for more lowland; terrain distribution is measured with equal-area samples.
5. **Hierarchical terrain:** 8192–64 m adaptive planar quadtree leaves within a limited 16.4 km local tangent cap. Near-level tile is **64 m**, with 8 m vertex spacing. Tiles are built incrementally and disposed as player moves.
6. **Player and collisions:** first-person move, running and jumping, slope limitation, collision height from **visible mesh triangles when loaded**, movement blocked until the relevant mesh is available.
7. **Visual testing:** physically derived local curvature, distance fog approximation, approximate sea coloration, optional global overview of the same terrain seed and diagnostics.
8. **Desktop/mobile input:** WASD, pointer-lock look, jump; virtual joystick and touch look.

## Acceptance and scope boundaries

| ID | Gate | Evidence/status |
|---|---|---|
| E01 | Planet radius is physically Earth-sized (6,371 km) | Unit test |
| E02 | Active old world remains 10.43 km (untouched file) | Isolated branch and code review |
| E03 | Cube-face direction inversion/seams numerically consistent | Unit test |
| E04 | Real curvature and local world precision | Double ECEF/tangent transform unit test |
| E05 | Top-level continents and local elevations deterministic | Unit test; **test geography** only |
| E06 | Local quadtree contains player and has no planar tile overlaps/gaps | Sampled CPU test |
| E07 | Local neighboring 64 m mesh vertices coincide and local collision matches sampled triangles | Unit test |
| E08 | Browser launches, renders, stream/collision and globe controls work | Browser smoke automation; **not full visual QA** |
| E09 | Continuous streaming beyond limited local cap, planet-wide travel | **Not implemented** |
| E10 | Guaranteed crack-free adaptive LOD at every boundary under motion | **Not yet visually approved**; temporary skirts, requires stitching |
| E11 | Realistic rivers/lakes/climate/vegetation/biomes | **Not implemented** |
| E12 | C.3.7 excavation, 0.1 m changes, grading, buildings and bridges | **Not implemented**; local edit resolution preserved as specification |
| E13 | PC >=60 FPS, mobile >=30 FPS across traversal | **Unverified**; real device tests required |
| E14 | Deterministic save/migration of edits to Earth-size world | **Not implemented** |
| E15 | Unified surface-to-orbit render and physics, spaceflight | **Not implemented**; globe is a separate developer view |

## How to run

Serve the repository root using HTTP (ES modules cannot reliably run from `file://`). Open:

`/cube-sphere/earth-lab/index.html`

Use the **Åpne testverden** button after the near terrain tiles are ready. Inspect terrain on foot, press **V** to view globe overview, and use **Kjør diagnostikk** for the physical profile and live tile report.

For CPU verification:

```bash
node --test cube-sphere/tests/planet-scale.test.mjs cube-sphere/earth-lab/earth-model.test.mjs
```

The new CI also runs a Chromium/WebGL smoke test. A browser smoke pass is not equivalent to visual or device acceptance.

## Engineering risks before any live integration

- **Geography migration:** same seed does not imply same landmarks when radius changes. Need deterministic region IDs, migration policy and preservation of earlier saves.
- **World-scale streaming:** 16 km local tangent cap is not a globe-spanning stream. Need spherical regional addressing and tile reassignment across cube faces for unrestricted walking.
- **Hierarchical LOD seam geometry:** skirts hide some gaps but are not watertight stitching; introduce explicit coarser/finer edge transitions and automated continuity tests.
- **Collision:** player currently grounds to the currently rendered terrain triangle mesh in the loaded local cap; it does not yet support full capsule contacts, bridges, caves or altered terrain.
- **Hydrology:** water is currently coloration, not real fluid geometry; global drainage and real rivers require a later coupled system.
- **Performance:** inspect CPU generation spikes, GPU draw calls, memory and shader limits on both desktop and iPhone.

## Next step (requires separate approval)

Continue **A.3.9.1.3.4.2** only after the experimental environment passes visual and physical audits. Later, and separately, approve **A.3.9.1.3.4.3 Continental Relief Proportions**, **A.3.9.1.3.4.4 Biomes**, and restoration of C.3.7 terrain excavation/planering/construction. No move to spaceflight development now.
