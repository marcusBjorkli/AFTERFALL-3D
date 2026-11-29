# AFTERFALL A.3.9.1.3.4.3.I4 — Connected four-cluster watershed pilot

## Scope (29 November 2026)
Deliver the first *verified* cross-cluster hydrological connection for the physical Earth-sized Cube-Sphere test world. I3 solved only a single 16×16 km local open patch, which could not account for runoff from outside its border. The I4 solver merges 4 adjacent 16×16 km local clusters into ONE 32×32 km hydrological parent sampled at 250 m (129×129 shared vertices, sixteen 8×8 km regional patches). This is a prototype of a **hierarchy**, not a planet-wide water balance.

## Implementation
- A new watershed-supercluster.mjs module calls the existing deterministic D8/priority-flood open-boundary routine on one shared parent DEM. This allows uninterrupted downhill receivers and accumulated upstream land area across previously independent 16 km cluster seams. No independent subdomain can manufacture a new terminal on an interior cluster seam.
- The four physical cluster labels K0–K3 each cover 256 km², with correct split quadrature at shared mid-seam grid vertices. Full 32 km parent area = 1024 km²; the same parent node ID is shared by adjacent clusters. No duplicate vertices on the joint borders.
- A catalog of actual cross-cluster D8 receiver transfers records source node, target node, cluster IDs, upstream contributing **area proxy** (km²) and whether the route is a selected provisional river. The array is derived from existing routing, not interpolated as an invented current.
- The coarse global Cube-Sphere drainage graph provides a common parent *basin candidate ID* and its downstream-to-ocean lineage. The coarse grid is ~312.7 km, so this parent-basin reference does **not** certify local global hydraulic connectivity.
- The 2D inspector displays 32×32 km topography, real 250 m contour/raster data, catchment shading, four cluster labels, boundaries, and a toggle for actual transfer arrows. It also reports raw potential reaches rejected by the transverse-valley test rather than coloring them as water. Click/pan/zoom preserve local player physics.
- Existing 3D inspector and region guides remain independently available. Visual ribbons remain debugging guides, not riverbed or water meshes.

## Audited seed 206414 result
- Parent grid: 16641 vertices, four 16km clusters / 16 8km patches, full area 1024 km², error 0.
- **187** actual downhill receiver transfers between the four 16km clusters.
- **0 validated river reaches cross the 16km cluster seams** in this particular undisturbed lowland DEM. The I4 pilot requires BOTH >=4km² upstream area AND >=0.6m lower thalweg than BOTH 750m transverse flanks. Without that second criterion, 2534 geometrically plausible but unvalidated candidates clustered at the 32km outer boundary and could again be mistaken for natural channels. This pilot suppresses those in the inspector and retains them as an auditable count.
- The whole 32km parent includes 2534 **raw contributing-area candidates**, all 2534 rejected by the provisional transverse-valley test. The earlier raw candidates crossed 57 **8km patch** borders, but these are not validated river crossings.
- 512 open receivers along the outer 32km perimeter; zero false terminal nodes on internal region boundaries or cluster seams.
- Analytic sloping-valley regression produces 217 classified channels and **4 selected 16km seam crossings** when an upstream converging valley is present. This analytic fixture does NOT modify actual planet geology.

## Critical remaining limitations
- The 32km parent has an **open perimeter**; the amount of runoff entering from neighboring 32km parents is NOT known. It is not yet a planet-wide coupled river network or a global watershed solution.
- 'Contributing area' means topographic upstream land area only; there are no measured rainfall intensity, streamflow, river discharge, river bed, erosional incision, water depth, lake elevations, water volumes, riverbank geometry, or physical water surfaces.
- Coupling 32km domains together on a Cube-Sphere requires stable world-space seam IDs, physically consistent upstream boundary inflow, and transitive downstream terminal mapping. No such claim is made yet.
- The radius 6,371km, seed 206414, physical terrain, collision, gravity, player physics and construction-game development remain unchanged.
- Low-relief terrain is not artificially warped to create a river path or curve; stream meandering will require a physical valley/erosion model later.

## Acceptance gates
1. Full 55+ Node tests including I4 test suite pass, preserving all preceding hydrology, geodesy, and browser-server checks.
2. Chromium browser smoke reaches 100%, obtains 4-cluster / 16-region summary, displays 32km map, toggles transfer arrows, probes terrain, pans, zooms, switches 3D and back, and returns to untouched first-person physics.
3. Real Windows screenshot and GitHub CI screenshot show same basin metadata; only declare green if checks complete.
4. Remain on a separate feature branch and draft PR until user visually approves.
