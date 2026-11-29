# AFTERFALL A.3.9.1.3.4.3.3 — Global/Regional Watershed Coupling (pilot)

**Status:** isolated EarthLab experiment, *not* merged or deployed to the original game. User approved hydrology before huts, bridges and terrain editing.

## Starting data and why this stage exists

The user's actual A.3.9.1.3.4.3.2 diagnostic reported 6,146 coarse global Cube-Sphere nodes (312.7 km nominal cell scale), 413 mapped river reaches, 151 provisional lake basins, and one 16 × 16 km / 500 m regional raster with **128 open boundary outlets**, 392 provisional stream reaches and **no inherited global boundary conditions**. Such a raster cannot preserve watercourses when divided into chunks. This stage addresses a *bounded* 2 × 2 region cluster, not global planet-wide hydrology.

## What is implemented

- A **single canonical 500 m grid across four neighboring 8 × 8 km regions**, sharing exact seam node IDs, spherical directions, heights and consistent receiver pointers. Unlike the former four independent rasters, internal tile boundaries cannot become artificial hydrological outlets.
- Coarse *parent* global watershed receiver is located by proximity to the cluster's spherical anchor. Parent downstream direction selects the preferred **external** outlet side. This is a qualitative global-to-regional coupling, not a resolved 312-km-to-500-m riverbed, and it can imply local flooding if terrain is incompatible.
- Up to three separated external ports on that side, plus any genuine local sea cells. A single priority-flood run routes the entire four-region cluster through those ports with strictly falling hydraulic spill heads.
- Dry-land contributing-area conservation from all cell contributors to the terminal outlets; no precipitation/discharge mass is invented.
- Configurable classification of local candidate channels into minor, tributary and mainstem relative to region size, with directional connections across region seams.
- Local depression candidates grouped as **provisional** lake/mountain-lake basins with candidate inlets/outlets. They are not confirmed shorelines or physical hydraulic lake elevations.
- Browser button **Koblede regioner** shows optional diagnostic colored stream guides above terrain. These colored lines must not be confused with real river water, beds or collision meshes. Automatic removal on player coordinate rebase.
- Extended PowerShell diagnostics and controlled CI. Startup loading screen, local Node MIME server, and all existing terrain/planet physics remain.

## Explicit limitations and necessary future work

1. **Global flux not resolved.** The global 313 km graph carries upstream contributing *area*, but not meteorological runoff, flux rate, or high-resolution river centerlines. This stage only uses the nearest parent's downstream **direction**.
2. **Only within-cluster continuity.** A four-region cluster is internally connected and seam-matched; *adjacent clusters* still require shared global tile IDs, flux exchange and synchronized lake outlet levels.
3. **Unvalidated water surfaces.** Provisional lake spill heights can be unrealistically elevated by forced external ports. The 500 m network does not drive water mesh, terrain carving, groundwater, full waterfalls or flood simulation.
4. **No planet-wide traversal.** The first-person engine is still limited to the local tangent cap; rendered 64 m terrain chunks and 500 m diagnostic hydrology are separate levels.
5. **No terrain mutation.** The C.3.7 excavation, material conservation, planering, buildings and bridges remain unchanged and intentionally inactive in this experimental world.
6. **Performance and visual geometry** must be checked on the user's Windows PC and mobile before any merger. Node/WebGL smoke tests do not establish geophysical realism.

## Acceptance tests

- HG01 — shared region seam IDs, no internal seam outlets, actual cross-boundary river links.
- HG02 — acyclic flow, strictly decreasing receiver head, conserved dry catchment and chain continuity.
- HG03 — deterministic parent boundary direction, same seed and params reproduce results, all limitations flagged.
- HG04 — synthetic closed basin generates provisional lake/outlet candidate and no false validated shoreline.
- HG05 — reject bad inputs, cap grid size <=128 cells per axis, avoid unbounded allocations.
- HG06 — real seed 206414 pilot confirms dry area conservation and bounded geography.
- Chromium test — loading reaches 100%, player's collision and WASD pass; inspect hydrology atlas and local preview button; diagnostic specifies no physical water meshes.
- PC manual — compare generated guides with actual terrain, inspect lines at chunk seams. Do NOT accept riverbank geometry based on current preview.

## Next proposed milestone (requires approval)

A.3.9.1.3.4.3.4 — Cross-cluster runoff/flux exchange and monotone channel-bed refinement, followed by physically aligned waterline geometry. Only after resolved lake/river boundaries should bridges and editable construction terrain be reintroduced.
