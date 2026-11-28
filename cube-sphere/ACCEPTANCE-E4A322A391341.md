# AFTERFALL E.4A.3.2.2A.3.9.1.3.4.1 — Planetary Scale Architecture

**Decision:** staged approval only (option 2). This stage introduces an explicit planet profile; it does **not** resize or replace the live Cube-Sphere planet, build biomes, or implement spaceflight.

## Scope implemented

- Added `planet-scale.mjs`: immutable validated SI planet profiles with radius, diameter, surface area, face-center arc, physical mass (when known), surface gravity, rotation period and axial tilt.
- Preserved the active legacy world: `R = 2*16384/π` m, nominal face arc 16384 m, seed 206414, gameplay gravity 9.81 m/s².
- Refactored `cube-sphere/index.html` to read radius, nominal face size, gravity and Earth-like view reference from those profiles rather than their prior independent literals.
- Exposed active and target profiles using `AFTERFALL_ENGINE.getPlanetProfiles()` and `getWorldInfo().planetScale`.
- Added an Earth-size **reference only** with R = 6,371,000 m and mass = 5.9722e24 kg; it does not change geometry, collision, view shader, terrain distribution or save coordinates.
- Added deterministic Node tests for legacy scale, mass-derived gravity, independent planet sizes, and invalid parameters.

## Safety and known limits

1. The current 10.43 km-radius planet is not an astrophysically coherent Earth-like object: 9.81 m/s² is an explicit gameplay gravity, and its physical mass is **unknown** (`massKg: null`). Do not infer mass or use escape-speed/orbital calculations from this combination.
2. The reference Earth-sized planet is **not an active gameplay setting**. Turning it on prematurely would invalidate current geography dimensions, LOD/chunk budgets, horizon assumptions, local visual compensation, and persistence.
3. Same seed does not guarantee the same geography when planetary radius and generation scale change. The next stage must specify terrain migration strategy and stable identifiers.
4. The current visual curvature compensation is still a separate nonphysical rendering warp; the planet's physical radius remains unchanged.
5. Browser WebGL rendering and runtime regressions must be tested on PC and mobile before integration. Unit tests do not prove actual GPU behavior.

## Regression gates

| Gate | Acceptance |
|---|---|
| S01 | Active radius = 2*16384/π m, nominal face arc = 16384 m, gravity = 9.81 m/s², seed remains 206414 |
| S02 | Cube-Sphere topology, player collision, local curvature and shaders unchanged in behavior |
| S03 | Earth reference profile equals 6,371,000 m but is not active or selectable |
| S04 | Planet profiles validate positive finite radius, mass/gravity mode, face arc and rotation |
| S05 | Existing geography, mountain, view, seam, atmosphere, streaming and physics audits still pass on active branch |
| S06 | Browser PC >=60 FPS and mobile >=30 FPS, with stable frame time and GPU memory, when deployed to test |
| S07 | No migration, biome distribution change, terrain resizing, or change to C.3.7 building/terrain-edit requirements |

## Tests

Run `node --test cube-sphere/tests/planet-scale.test.mjs`.

After deployment to a **preview**, open the cube-sphere test page and check:

```js
AFTERFALL_ENGINE.getPlanetProfiles()
AFTERFALL_ENGINE.getWorldInfo().planetScale
AFTERFALL_CUBE_DIAGNOSTICS.runViewTest()
AFTERFALL_CUBE_DIAGNOSTICS.runAtmosphereTest()
```

The last two require developer mode. Also verify movement/collision and that the two globe/view modes remain correct.

## Next separate approval gates

- **A.3.9.1.3.4.2:** Earth-sized planet foundation — large-radius coordinate precision, independent local tangent frames, streaming/LOD, migration-safe saves, new physical planetary parameters; isolated development branch and tests.
- **A.3.9.1.3.4.3:** Continental relief proportions and mountain footprint analysis on the chosen physical planet.
- **A.3.9.1.3.4.4:** Climate/hydrology/biomes; preserve deterministic procedural generation and future C.3.7 excavation, grading and construction integration.

Do not merge the next gate into this one. No automatic switch to the Earth-size profile until stage 4.2 has separate approval and test evidence.
