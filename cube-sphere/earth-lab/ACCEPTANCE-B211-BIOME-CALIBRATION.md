# AFTERFALL B.2.1 – Natural biome calibration
Date 29 November 2026. Branch feature/biome-calibration-b211, based on B.1+B.2.

## Original measured deficiencies
B.2 global equal-area 10000-point diagnostic: only ~0.02% hot desert, ~0.5% tropical rainforest; no explicit ecotone smooth blending. These are model diagnostics, not independent Earth data.

## Implemented
- More physically motivated first-order zonal annual air temperature: gentler subtropical ocean temperature gradient, inland surface warming in dry subtropical regions, higher-latitude cooling, unchanged altitude lapse class. Deterministic across normalized Cube-Sphere seams.
- Broad humidity bands: equatorial convection, subtropical descent, midlatitude storm belts and polar dry air. Strengths and inland rain-shadow adjusted to permit hot deserts and rainforest where the input climate justifies them. No chosen regional polygon, no forced biome area percentages.
- Climatic dryness ratio relative to estimated evaporative demand (temperature dependent), with cold/warm deserts, semi-arid steppe, savanna and evergreen forests. Derived biome type still represents a *statistical* habitat classification, not a vegetation simulation.
- Continuous soft ecotone RGB using a 3×3 weighted neighborhood in climate temperature-precipitation phase space. Avoid biome-paint hard steps at climatic thresholds without changing any vertex, physical land/sea, water balance, or collision. Coastline is constrained by physical land mask.
- The output version is B.2.1. B.1 remains the earlier first-order climate model; neither stage changes the planet size or seed.

## Audited global equal-area distribution at seed 206414
8192 Fibonacci nearly equal-area points, orography disabled to isolate zonal calibration:
ocean 58.07%; steppe 8.22%; tropical seasonal forest 7.97%; savanna 5.62%; hot desert 5.48%; temperate forest 5.25%; grassland 3.11%; rainforest 2.42%; boreal forest 2.32%; polar desert 0.66%; tundra 0.62%; smaller alpine and polar classes.
These are OUTPUTS, not target quotas. Hot desert and rainforest now have plausible nonzero climate niches. They have not been observationally validated against a real climate atlas.

## Limits
- This is NOT a general circulation model and not calibrated against meteorological measurements.
- Subgrid coastlines still show the original coarse globe mesh; smoothing is climatic phase-space blending, not new geology.
- Seasonal sea ice and snow are still only colored previews.
- No vegetation instances or persistent ecological dynamics; river discharge remains disconnected from climate.
- Keep physical R=6371000m, world seed 206414, polar geography, Cube-Sphere seams and player gravity/collision unchanged.

## Acceptance
1. New 4 deterministic calibration regression tests and all previous tests.
2. Browser boot, month/biome map, player movement, I4 watershed unaffected.
3. Manual global visual check of deserts, rainforest, steppe, tundra and coastlines.
4. Keep feature branch and pull request draft pending user approval.
