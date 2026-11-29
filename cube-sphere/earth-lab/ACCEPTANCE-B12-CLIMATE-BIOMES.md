# AFTERFALL B.1 + B.2 – Global climate, biomes, both poles
29 November 2026. Separate Earth-lab feature branch, not the active construction game.

## User-selected scope
Implement two controlled stages: a world-spanning deterministic climate field (B.1)
and derived biome classes / mapped colors (B.2). **Both poles** are mandatory; the
geography must NOT force today's Earth's Antarctic continent or Arctic ocean.

## B.1 implemented
- Latitude-and-altitude dependent monthly/annual temperatures in °C. The
  reference axial tilt is 23.44°. Solar declination and daily-average incident
  irradiation are computed from day-of-year and latitude, including genuine
  0 h / 24 h polar light cycles at 90° N/S for winter and summer solstices.
- A continuous moisture field based on latitude's ITCZ/subtropical dry zones,
  midlatitude storms and polar dryness. A deterministic broad-wave modulation
  breaks up perfectly horizontal climate stripes. Coast/continentality estimates
  are derived from the SAME immutable continental geometry. One upwind
  ~85 km height sample gives a bounded first-order rain-shadow/upslope proxy.
- Trade easterlies, midlatitude westerlies and polar easterlies are broad
  circulation *bands*, NOT a simulated atmosphere.
- Seasonal temperature and approximate seasonal precipitation, aridity proxy,
  seasonal snow-color fraction on land and sea-ice color fraction on water.
  The cover fractions are artistic/diagnostic climate fields, NOT snow or
  ice masses. No glacier motion, heat/ocean model, water flux or frozen terrain.

## B.2 implemented
- Deterministic biomes from mean annual temperature, warmest month,
  annual precipitation and elevation: tropical rainforest/seasonal forest,
  savanna, hot/cold deserts, temperate/rain forests, steppe, grassland,
  boreal forest, tundra, polar desert, cold permanent-ice CLIMATE and
  alpine environments, plus ocean and seasonally ice-colored ocean.
- Real-time selected palette: biomes, monthly temperature, annual
  precipitation or earlier elevation-only view.
- Month 1–12 slider updates the globus (north/south solar reversal) and
  loaded terrain tile colors without changing mesh vertices/collision.
- Explicit north-pole / south-pole / equator globus camera controls.
  Both +Y and -Y cube face poles get their climate directly from the
  normalized sphere direction; no seam-specific lookups or fabricated
  polar terrain. Polar land/ocean is read from the procedural geology.
- New 'Biomkart' view in the 32×32 km local inspector with the existing
  hydrological view preserved. Sampled nodes are derived from shared
  geographic coordinates, not generated as separate square chunks.
- 'Testinformasjon'/telemetry exposes day, color mode, mean and monthly
  climate, wind class, polar day/night and virtual snow/sea-ice fractions.

## Validation requirements
1. All previous Earth-sized model/geodesy/hydrology/browser tests pass.
2. Independent climate tests validate both 90° poles, solstices, equinoxes,
   cube-face seam continuity, a broad biome distribution, deterministic seed,
   range-limited precipitation, and logical classification without physical
   terrain/planet changes.
3. Browser test toggles global color modes and months, visits both poles
   from orbit, opens/closes climate inspector, probes biome and climate, then
   verifies that FPS/physical player and geometry still work.
4. CI on draft PR runs planetary tests + Chromium/WebGL smoke and captures
   global north/south polar views for visual audit. The base construction
   branch and other AFTERFALL work remain unchanged.

## Scientific limitations – DO NOT misrepresent
This is a FIRST-ORDER statistical climate/biome *prototype*. It is not
a dynamically coupled general circulation model (GCM). Precipitation,
continentality and rain shadow are heuristics; no evolving oceans, cloud
microphysics, storms, atmospheric circulation solver, physical snow/ice
geometry, biophysical vegetation or sediment transport. The previous I4
32 km hydrological drainage network does NOT receive climate discharge yet.
Hydrologically controlled wetlands, floodplains, riverine vegetation and
realistic glacier/ice sheets require subsequent phases. Paint colors
represent climate classifications, not living forests or liquid water.
Planet radius remains exactly 6371000 meters, seed 206414, gravity,
terrain heights, physical Cube-Sphere seams and collision unchanged.
