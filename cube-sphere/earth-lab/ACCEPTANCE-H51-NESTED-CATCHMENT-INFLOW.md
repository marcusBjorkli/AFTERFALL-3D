# AFTERFALL H.5.1 — Nested catchment inflow (2048→512→128→32 km)
29 November 2026. Branch `feature/global-watershed-inflow-h51` from `feature/climate-driven-hydrology-h5`.
This is a *bounded continental-scale pilot*, NOT a finished global hydrology engine.

## Scope and implementation
- Four exactly nested, shared-anchor tangent-plane catchment grids, 129×129 nodes each:
  - 2048×2048 km parent, 16km samples,
  - 512×512 km parent, 4km samples,
  - 128×128 km parent, 1km samples,
  - 32×32 km I4 local 250m samples (unchanged).
- The existing physical Cube-Sphere and continental global graph provide geography / basin reference. No change to the physical terrain, seed 206414, Earth radius 6,371km, gravity, player physics or I4 catchment channels.
- Each grid uses exactly the same anchor and procedural height samples on shared nested vertices, preserving source directions and boundary IDs without interpolated "closest rivers".
- Each parent computes H5 provisional seasonal rainfall, evaporation, snowmelt and soil reservoir runoff with conservative water balance.
- **First-entry boundary flux transfer**: The source provenance is *only* water locally generated OUTSIDE the child's extent plus upstream inflow from the next larger level. Acyclic priority-flood receiver links route that source until the FIRST intersected child boundary. The transferred volume is deposited on a geometrically shared node of the finer child, and removed from the parent provenance flow. This avoids double-counting rainfall from the child's interior and re-entering inflows.
- H5 was extended with optional 12-month externally sourced node inflows. Monthly terminal runoff equals locally produced runoff plus external inflow. The annual water balance now explicitly includes external volume: P + F_in = ET + Q_out + ΔS. Existing H5 tests still pass with the default no-inflow option.
- UI: H5.1 catchment layer shows estimated runoff vs routed monthly flux, 32km grid seams, optional shared-border incoming-flux dots, nested child-footprint rectangles in larger-domain map views, and a toggled map-focus mode that hides the left HUD without losing inspection controls. Summary now separates **2048→512**, **512→128**, and **128→32** flows, showing number of candidate crossing receivers, modeled active ports, and water-balance precision. The white/dim rings indicate *geometric candidate ports*; cyan indicates positive modeled inflow (not an actual channel).
- API exposes `getNestedWatershedSummary`, `getNestedWatershedPorts`, updated `getClimateHydrologySummary` and `getClimateHydrologyProbe`.

## Seed 206414 diagnostic after integration
- The 2048km envelope yields approximate area-mean precipitation 451.68mm/year and 17.24mm/year local effective runoff under H5 heuristic PET.
- Modeled first-entry **2048→512km** flux: **383,306,302 m³ per year** (~12.15m³/s year-average). The moving water is from the larger continental catchment, not local 512km precipitation.
- **512→128km** and **128→32km** fluxes: **0** at current lowland spawn and provisional model climate. No new physical river should appear there; there are 7 candidate coarse receiver edges crossing the local boundary but none carries positive estimated flux in this test. Inflow from beyond the open 2048km edge remains UNKNOWN.
- The local 32km steppe shows ~439.33mm annual precipitation and zero effective runoff under current potential-evapotranspiration assumptions. These figures are model outputs, not field measurements. DO NOT claim an extant river from candidate geometry or artificially raise water supply.
- In a separate controlled *wet* scenario with a downhill synthetic model, positive runoff crosses all three internal 2048→512→128→32km interfaces, preserving terminal sums and no new interior outlets or invented channel topology.

## What H5.1 does NOT solve
- The 2048km outer boundary is OPEN and no planet-wide rainfall flux enters it from the rest of the planet. Global coarse catchment IDs are topo references, NOT actual observed incoming discharge.
- 16km, 4km and 1km DEM grids are schematic: a coarse receiver direction cannot determine the position or cross section of a real 250m river. Multi-scale first entry prevents source duplication but can miss routes that exit and later re-enter the child in a physically detailed river model.
- Tangent-plane 2048km raster introduces projection distortion and does NOT replace future global Cube-Sphere face-native basin routing or conservative geographic cell-area integration.
- No physically modeled river, lake water level, erosion, hydraulic resistance, soil permeability, groundwater feedback or stream width/depth.
- The B1.1 seasonal rainfall and PET algorithms are heuristics, NOT observed Earth data; all Q values are *estimated model equivalents* and must not be presented as validated m³/s.

## Acceptance
- Independent Node tests: exact shared border ID, mass conservation of exterior provenance, zero rainfall with external incoming flux, a synthetic wet multi-level catchment, deterministic real seed 206414 with zero artificial rivers. Existing H5 and preexisting planet/biome/physics tests must pass.
- Browser tests: inspect H5.1 map and inlets, switch month and map mode, query exact ports, preserve player position and first-person controls, confirm all prior I4 and polar functionality.
- CI Node + Chromium/WebGL, draft PR. The model remains in its isolated experimental Earth-lab development branch.
