# AFTERFALL H.5 — Climate-driven runoff budget for the I4 watershed parent
29 November 2026. Branch: feature/climate-driven-hydrology-h5, base: feature/polar-seasonal-lighting-b111.
This module does NOT modify construction gameplay, geodesy, physical terrain or I4 river generation.

## Implemented
1. **Climate forcing:** for each dry-land node of the existing 32×32 km, 129×129-shared-vertex I4 grid, sample each of 12 months using B.1.1 temperature, monthly precipitation, potential evapotranspiration and one reference upwind orographic factor. Reference earth radius = 6371000 m, seed 206414.
2. **Conservative surface/storage model:** partition monthly precipitation into snow and rain depending on monthly temperature; release snow using an empirical temperature-linked melt factor, subtract only physically available liquid as potential evapotranspiration; partition residual into immediate runoff and delayed soil/groundwater stock. Simulate three preceding climatological warmup years to initialize the January carryover snow/soil stocks. Report both storage stock changes and outgoing runoff. These coefficients are tunable **assumptions**, NOT observed field calibration.
3. **Discharge equivalents:** convert effective runoff depth on each dry shared grid-vertex quadrature area to cubic meters over the calendar month. Propagate this volume through the existing I4 **unchanged acyclic downstream receiver tree**, in reverse visit order, giving **monthly mean m³/s equivalents** at every node, all outer open terminals and all 187 preexisting cross-cluster receiver transfers.
4. **Audited conservation:** compare sum of dry-land precipitation against evapotranspiration + outlet runoff + net year-end snow/soil storage changes. Also compare monthly source generated runoff against summed terminal discharges, with machine-precision tolerances. These are internal mass-balances, not validation of Earth's water cycle.
5. **2D inspection:** third tab **'💧 Vannbalanse H.5'** displays 32×32 km local effective runoff in mm per month or routed upstream discharge proxy in m³/s, with existing cluster seam boundaries, K0–K3 labels and probe of specific node/month. Switch months without rebuilding terrain or receiver graph. Source and discharge results are always marked **MODELLERT / IKKE MÅLT**. Existing topography, biomkart and 3D views remain.
6. **No invented rivers:** the I4 geometric valley/4km² tests remain unchanged; H5 does NOT automatically classify flow paths as validated channels, change their width, create water meshes or carve terrain. Even if climatic runoff exists, it requires a validated thalweg to appear as a drawn stream.

## Real lowland baseline (seed 206414, I4 test spawn)
- 32×32km parent: 16641 grid samples, 16 8km regions, 4 16km clusters, 187 connected receiver transfers.
- Annual modeled precipitation ~439.33 mm (area mean). Current **dry steppe** evapotranspiration assumptions consume all liquid precipitation; therefore local effective runoff = **0 mm/year** and model downstream **0 m³/s**. This is a valid *dry climate scenario*, not a missing hydrologic connection.
- Classified I4 streams remain zero; no fake water or edge channels are introduced. To simulate an active river in nature, the world must provide adequate runoff from distant catchments (not present at the open 32km parent edge), or a locally wet watershed with a validated valley.
- Separate analytic positive-water fixture with wetter rainfall produces nonzero discharge and the same downstream receiver tree transfers it with exact mass conservation. A synthetic annual freeze/thaw fixture demonstrates seasonal snow accumulation, melt and lagged baseflow.

## Open limitations
- 32km parent **open exterior** lacks any rainfall-fed inflows from neighboring parents. It is not a planet-wide routed water transport solver.
- B.1.1 is a statistical climatic parameterization, NOT observed precipitation, real PET, snowfall observations or GCM. Source Q has *units* m³/s but is a **rough modeled equivalent**, not a verified real stream discharge or water depth.
- The groundwater bucket has no soil permeability, evapotranspiration feedback, true infiltration or separate water table. Snow/glacier mass and soil reservoirs are conceptual state variables, no physical terrain/water meshes.
- Basin boundaries and geographic 250m resolution constrain predicted runoff; actual stream thresholds, river beds, lakes, erosion and biome feedback remain future work.
- There is no ocean/ice mass simulation or interaction with player water physics.

## Acceptance gates
- Five H5 regression cases: source/ocean water balance; wetter vs drier; snowpack and melt; cross-border receiver IDs; seed 206414 I4 topography. Existing hydrology and planetary tests must all pass.
- Browser test checks 32km flux map, dry-case honesty, monthly switching, panel toggle, probe, back to old map, first-person WASD and planet fixed.
- Linux GitHub Actions runs Node and Chromium/WebGL; PR remains draft until user's manual visual approval.
