# AFTERFALL H.5.1 — Planetary seasonal freshwater accounting

Date: 29 November 2026
Branch: `feature/h51-planet-climate-routing`
Base: H.5 `9d039c3`
Earth radius: 6,371 km. World seed: 206414.

## Purpose

H.5 had a local 32 × 32 km parent with conservative climate-driven monthly
runoff and **unknown external inflows**. That is still a valid local diagnostic
but cannot explain where distant water comes from or how it reaches the sea.

H.5.1 routes the same H.5 water-budget model across the **whole 6-face
Cube-Sphere receiver graph**, using canonical face-edge and corner node IDs
and a single global ocean drainage network.

This is the first planet-wide modeled monthly freshwater **volumetric transport
reference**. It is NOT a 250m resolved river network, channel-width solver,
ocean storage calculation or actual water mesh.

## Implemented

1. A new pure `planetary-hydrology-h51.mjs` module wraps the previously
   calibrated global graph without modifying any of its receivers, mountains,
   seed, sea/land masks, game movement or collision geometry.
2. H.5 snow, rain, PET, delayed soil storage and melt accounting executes on
   all terrestrial spherical quadrature node areas. All months are mass-balanced.
3. Every non-ocean upstream node ultimately transfers its estimated freshwater
   to an ocean terminal. No artificial open 32km boundary exists in this
   *coarse global* graph.
4. Eight Cube-Sphere corners, shared edges, and both poles use one canonical
   node each, so area and flow are not duplicated between faces.
5. New **Vannføring (planet H.5.1)** button on the globe displays only *positive
   modeled-flow* coarse selected river guides. Lines are broken into short
   geodesic sections and masked against the procedural land/ocean boundary,
   reducing straight chords and false lines drawn over open ocean.
6. Selecting a month changes the modeled guide colors and active links without
   rebuilding the terrestrial/planet physical geometry.
7. The browser inspection API provides planet water-budget summary, per-node
   probes, per-month ocean budget audit, and visual guide status.
8. The existing H.5 regional 32km map, biomes, solar lighting, EarthLab
   geodesy, and other gameplay systems remain unchanged.

## Numerical findings at seed 206414 and the existing climate model

- Global shared nodes: 6,146 from 6 Cube-Sphere faces.
- Local node separation: approximately 313 km, much too coarse to choose
  accurate streambeds or shoreline geometry.
- Annual global land area mean precipitation: ~825.69 mm under provisional
  climate assumptions.
- Annual global runoff: ~67.20 mm, modeled, not measured.
- Relative global annual water-balance residual: about 4.33e-16.
- January/June modeled ocean discharge and seasonal variation are exposed
  through the browser inspection API. No local 32km external flux is inferred
  from 313km-scale lines.
- Both poles and all 8 Cube-Sphere corners are covered by regression tests.

## Limitations and next step

- Planet-wide freshwater volumes **do not yet provide** valid inflow at the
  boundaries of arbitrary neighboring 32km catchments. Downscaling must
  conserve mass and respect fine local thalwegs.
- A dry local test region can still have zero runoff, even if distant global
  catchments carry water. This is an intentional and accurately reported
  limitation, not a display bug.
- Climate and groundwater parameters are inferred model coefficients, not
  Earth rainfall observations. We do not yet have calibrated stream power,
  lake outlet elevations, riverbed widths or bank erosion.
- Polar snow accounting is a simple conceptual reservoir, not a glacier or
  3D snow/ice simulation.
- The visible globe lines are **diagnostic guide geometry**, NOT physical
  freshwater surfaces in first-person gameplay.
- H.5.2 should create a conservative multi-scale coupling scheme:
  continental parent basin → linked 32km parent inflow/outflow →
  250m local valley graph. Only then should stream centerline geometry,
  cross-parent continuity and terrain/water integration be validated.

## Acceptance

- PH01…PH06 pure Node tests cover annual/monthly conservation, all six
  faces and poles, ocean-only outlets, positive-only display, dry forcing,
  wet forcing, deterministic unchanged terrain/receiver topology.
- Existing 69 H.5 Node tests remain.
- Browser/WebGL smoke checks actual globe preview, model summary, month
  toggling, polar camera, player position preservation and no JS exceptions.
- User visual review is required before merge/publish.
- Git commits only in this dedicated H.5.1 worktree; H.5 detached review
  checkout and construction branch remain untouched.
