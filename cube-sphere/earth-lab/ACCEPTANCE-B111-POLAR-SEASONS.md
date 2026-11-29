# AFTERFALL B.1.1 – Polar solar lighting and seasonally moderated sea-ice colors
Date 29 November 2026. Sequenced AFTER B.2.1 calibration. Independent draft child branch feature/polar-seasonal-lighting-b111.

## Goal and observed defect
B.1 had mathematical polar day/night but rendered all globe latitudes under a static sun. During the polar night the pole remained visually illuminated. Old sea ice was a uniform color ring from instantaneous monthly 2m air-temperature threshold.

## Implemented
- True sun-vector direction for the 23.44 degree Earth-like obliquity and selected day of the year. Independent control of apparent solar hour at the designated 90 degrees East prime viewing meridian (0 through 24). Both poles correctly receive a positive solar dot product only in their summer hemisphere; the opposite hemisphere experiences physical direct-light absence.
- Three.js global globe directional sunlight updated to the correct declination, a low navigational ambient fill by default and a checkbox to disable the day/night preview for color inspection. Previously fixed studio lighting is no longer used for the globus.
- Local first-person directional sunlight and ambient intensity use the SAME solar world vector projected onto the established tangent frame. Night becomes dark with a small navigational residual; scene fog and sky color also adjust, but no dynamic atmospheric radiative transfer, stars or orbital motion.
- Global clock and month sliders; distinct north/south/equator globus buttons. Dragging the globe changes the camera's longitude/latitude; wheel controls camera distance. The earlier arbitrary automatic planet rotation is removed so chosen solar hour and solar terminator do not drift.
- Ocean-ice visual climate proxy uses an approximate mixture of monthly/annual air temperatures (ocean thermal inertia), latitude-based ice edge and deterministic continuous geographic variability. It is NOT a dynamic sea-ice model or water temperature observation, and creates no ice mesh/mass.
- Seed 206414 land and ocean at BOTH poles are inherited unchanged from the procedural geology. No forced Arctic Ocean/Antarctic continent assumption.

## Scientific and graphical limitations
- Sun angle is mathematically day/night consistent, but no cloud/atmosphere simulation, refraction, polar twilight photometry, lunar/stellar illumination, real sea currents or heat flux.
- Sea-ice colors still represent model diagnostics rather than persistent ice geometry or physically simulated water temperature. Some polar sea-ice extents may require calibration and validation against a chosen fictional planet climate specification.
- Polar night is extremely dark on the globe; ambient remains small for game readability. For detailed biome inspection turn off 'Vis årstidsriktig sollys og polarnatt'.
- Local gameplay movement, collider meshes, seed, physical planetary radius 6371000 meters, the I4 hydrologic coupling, and B.2.1 biome recalibration stay unchanged.

## Acceptance
- Pole orientation: June = north direct-lit / south dark; December = north dark / south direct-lit. Both 0/24 hour polar day and night analytic tests.
- At reference longitude 90 degrees east, equatorial local noon lit, midnight dark.
- Browser test includes month/clock change, toggle daylight rendering, north and south pole checks, full UI and first-person movement and existing 32km hydrology, with manual or CI screenshots.
- Four new polar-lighting/node tests and all previous 64 regression tests pass.
- Remain separate draft PR pending user's visual confirmation; do NOT merge construction branch.
