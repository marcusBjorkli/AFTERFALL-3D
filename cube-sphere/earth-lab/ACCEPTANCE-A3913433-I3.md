# AFTERFALL A.3.9.1.3.4.3.I3 — Open-boundary, terrain-steepest drainage preview

## User observation (29 November 2026)
In I2, the colored side river followed the corner/outer edge of the square 16×16km diagnostic tile. Grounded analysis found **128 of 128 selected I2 river reaches within 250m of the outer boundary**, despite an upstream accumulation maximum of only ~3.52km² in the interior. The I2 algorithm selected 3 constrained exit ports on the east boundary, which made edge-hugging receiver paths appear to be rivers. Those are artifacts, not evidence for a valley.

## Actual implementation
- Keep the historic global-guided and topography-first three-port outlet policies unchanged for comparison. Add opt-in **open-boundary** policy, which treats every 250m sample on the 16×16km perimeter as an eligible outlet rather than directing runoff to three artificially selected spots.
- Keep priority flood for depression spill heights. Add an optional steepest-filled D8 receiver calculation: each interior node chooses the steepest strictly descending neighboring spill head (corrected for diagonal distance); the original flood tree is a fallback in numerical flats.
- Re-sort nodes in monotonically increasing spill head for catchment accumulation to maintain DAG/area conservation.
- I3 running EarthLab preview uses open-boundary, steepest-filled, 250m sampling, >=4km² candidate channel threshold. The analytic terrain and physical planet unchanged.
- Add a **log-scaled upstream contributing-area overlay** to the 2D inspection map. Blue areas indicate modeled contributing area, NEVER rivers, water surfaces, hydraulic flow volume, or excavated valley.
- The UI explicitly reports zero selected river channels when the actual DEM does not support threshold-crossing interior convergence. The 3D overlay retains seams but **does not invent any new rivers**.

## Measured validation (seed 206414, spawn)
- I2 topography-first priority-tree: 128 selected river reaches, all 128 at the box boundary. Derived directly from the model, not just the screenshot.
- I3 open-boundary steepest-filled: **0** selected river reaches at 4km²; 256 perimeter outlets; 0 artificial boundary rivers; exact accumulation conservation and zero internal artificial seam terminals.
- Synthetic meandering analytical valley (ONLY regression fixture, not a game terrain substitution): >200 modeled selected reaches, >80% in the interior, stable descending flow and exact area conservation. This proves the new solver can form interior channels when the elevation field actually converges.
- Regression tests distinguish visual inspection (Canvas) from hydraulic computation; no source claims surface water.

## Remaining critical limitations
- Open outer boundaries are *local-only*: neither incoming runoff nor neighboring hydrological-cluster connectivity is currently known. This algorithm cannot produce an upstream-fed river that enters the 16km domain from the outside.
- Only a static 250m terrain DEM is used. The actual 16×16km test lowland has ~24.8m relief and lacks a resolved interior valley; that cannot be fixed by changing route rendering.
- There is no rainfall, runoff coefficient, discharge, velocity, erosion, channel incision, bed/shoreline mesh, modeled water depths, globally coupled basins, or planetary 1:1 river continuity.
- Do not construe zero channels as absence of *water*; it means no selected reaches according to provisional dry-area threshold.
- Physical radius 6,371km, seed 206414, gravity, collision, independent construction branch and first-person player control are unchanged.

## Acceptance
1. Browser boot reaches 100%; I3 is visibly identified and opens a 2D topographic inspection map.
2. Turn on contributing-area overlay; show local sheet runoff and 250m contours; UI explains 0 classified channels at current threshold.
3. Changing layers, probing elevations, panning/zoom and switching 2D/3D must not move the physical player.
4. Synthetic converging valley benchmark must show interior selected reaches and acyclic spill-head descent.
5. 46 previous regression tests plus 4 new ND tests must pass. Browser smoke and actual PC test must pass.
6. GitHub PR stays draft until direct user visual acceptance; do not merge onto main game.
