# AFTERFALL A.3.9.1.3.4.3.I2 — 2D topography + refined provisional drainage

## User-observed problem (29 Nov 2026)
The I1 oblique 3D inspection shows a comb of regular orange headwaters, a nearly flat green slab, and dotted or fragmented 3D ribbons. The visualization cannot establish natural hydraulic routing or topographic correctness.

## Implemented — paired, non-destructive changes

**A. Topographic diagnostic map (new, inspection default)**
- Rendered in a 2D Canvas independent of GPU depth fighting, sampled from the SAME 16×16 km coupled drainage grid, without invented peaks.
- Heights use a continuous color ramp within the local measured range; all elevations remain the original meters above sea level. The normalization is explicitly disclosed in the HUD.
- Marching-squares contours interpolate only actual model nodes. Sample interval auto-adjusts based on measured relief.
- Toggle: relief, contours, modeled receiver-terminal catchments, selected channel centerlines and flow-direction glyphs, sparse **sheet-runoff receiver arrows**, provisional lakes and shared region seams.
- Click probes node elevation, upstream area and terminal ID. Drag pans the map; mouse wheel and +/- zoom. 2D/3D switch; 3D existing functionality preserved.
- Inspector camera remains independent of player physics; 2D mode skips WebGL terrain generation while hidden.

**B. Drainage refinement (pilot, not a final network)**
- Local grid changed from 500m to 250m in the actual running inspection pilot (4225 shared vertices vs 1089).
- I2 uses topography-first exterior ports: the measured low-elevation eastern boundary overrides the continental graph's conflicting 313km-scale southerly hint. The original global-guided policy remains available for baseline regression.
- Selected stream threshold increased to >=4 km2 and >=64 contributing 250m cells; tributaries >=256 cells; mainstem >=640 cells. This removes many disconnected parallel headwater fragments rather than drawing all local runoff as rivers.
- Measured original spawn: 500m/2.5 km2 model had 474 selected reaches; I2 250m/4 km2 preview has 101. These counts depend on seed and local patch.
- Shared four-region nodes, mass conservation and no interior terminal validated in node tests.
- Existing priority-flood/D8 solver and 3 external outlet ports **have not been replaced**. Contours/selected reaches are diagnostic. The natural-network problem is reduced but **not resolved**.

## Critical limitations
- The 16km local patch has approximately 25m actual modeled relief. A colored map is not evidence for mountains in this patch.
- Cross-cluster coupling, globally consistent water flux, erosion/incision, material surfaces, shorelines, channel widths, and final water elevations are NOT implemented.
- Local catchment polygons are constrained by current 3 provisional exterior ports; they are not planetary watershed boundaries.
- The Earth-sized planet radius, seed 206414, player position, collision, gravity, and separate active construction game are unchanged.

## Acceptance
- I2 page reaches 100% and defaults to 2D hydrology map when entering inspection.
- Map must show physical elevations and normalized color ranges, contour segments, arrows, seam outlines, layer controls, and click probe.
- Toggle to 3D and back; inspector panning must never alter actual player coordinates or collision state.
- Deterministic 250m model with conserved area; 3D guide geometry and existing planet/coupling tests still pass.
- Browser smoke screenshots for 2D and 3D; verify actual user GPU manually before merge.
- Do NOT merge draft PR until user confirms 2D usability and accepts next hydrology modeling scope.
