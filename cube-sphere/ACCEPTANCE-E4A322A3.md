# AFTERFALL E.4A.3.2.2A.3 — Radial Gravity & Player Physics
Implementation: 5e67cc554520f255585aeadc58d7dd35555e48ca, f392abb4ed11f944dcdf4e0262ccd42254f403be.
Stable reference: stable-cube-sphere-e4a322a21, 4ab598cb06d591fef9b8bcd7ae919949459466ae.
Status: implemented prototype; 22/22 automated test cases passed; full acceptance pending browser tests. No edits to construction-integration.

## Architecture and limitations
Fixed 120 Hz radial-heightfield controller: radial foot coordinate, tangent velocity, radial velocity; 9.81 m/s² constant inward gravity, 80 kg reference mass (does not alter free-fall acceleration), 1.80 m capsule height, 0.30 m radius, 1.72 m eye height, walk 1.8 m/s, run 5 m/s, 1 m jump, 45° slope threshold, 0.30 m step. Implementation choices: 12 m/s² input acceleration, 16 m/s² braking, 0.002 m contact skin, max radial fall speed 60 m/s. Lower capsule hemisphere support is calculated against actual radial terrain triangles using face/edge constrained maxima. This is not general-purpose capsule/rigid-body collision for overhangs, buildings or arbitrary walls. No water buoyancy/swimming, fall damage or game-save migration yet. Ground snapping is restricted to allowable steps; steep uphill blocking and sliding are simplified. The old development movement and stress test remain separate and use nonphysical navigation. Full-height capsule is shown in globe view only. All parameters are provisional.

## Acceptance record
A = automated evidence in JS development environment; P = partial implementation/evidence, practical verification outstanding; I = implemented, not yet independently verified. No real WebGL browser or mobile test performed by implementer.
| ID | Status | Evidence / remaining verification |
|---|---|---|
| AK-01 | A | Six face-center gravity vectors, radial alignment -1. |
| AK-02 | A | Gravity magnitude 9.81 on all six faces. |
| AK-03 | A | Gravity uses global radial vector, not face; controlled physical routes across all edges; live check pending. |
| AK-04 | P | Finite state checked each step within terrain shell; no global center singularity allowed by spawn/controller; broader robustness pending. |
| AK-05 | A | Gravity independent of LOD. |
| AK-06 | A | Body stores foot radius, direction, tangent and radial velocity independently of camera. |
| AK-07 | I | Radial capsule and display orientation; verify visually. |
| AK-08 | I | Camera radius = foot radius + 1.72 m in physical first-person; live check pending. |
| AK-09 | P | 24 edge traversal routes and 16 corner approach/exit routes on controlled spherical fixture; 404 actual mesh support samples; generated-land physical traversal not exhaustive. |
| AK-10 | I | Wireframe capsule toggle in globe view. |
| AK-11 | A | Tangent velocity and parallel transport; fixed-step test. |
| AK-12 | A | Flat fixture walk 1.8 m/s, run 5 m/s. |
| AK-13 | A | Capped acceleration/braking; both speeds settle to zero in test. |
| AK-14 | P | Transport maintains tangent speed; no face-specific transition; verify actual slope effects separately. |
| AK-15 | A | Identical distance 8.8725 m at 30, 60, 144 simulated FPS over 5 s. |
| AK-16 | A | Actual triangle lower-hemisphere support; 404 seam/corner samples; real WebGL check pending. |
| AK-17 | P | 0 recorded penetration in 10 s generated-terrain simulated run and controlled fixtures; not an exhaustive capsule overlap audit. |
| AK-18 | P | 10/100 m fall and generated-terrain run pass; arbitrary wall/overhang collisions not supported. |
| AK-19 | P | Current and neighboring LOD0 enforced by activeSupport; live streaming stress test pending. |
| AK-20 | A | Missing support fixture rejects step and preserves position. |
| AK-21 | A | 60 s stationary controlled spherical ground. |
| AK-22 | A | Angle between mesh outward normal and radial up. |
| AK-23 | A | Analytic 40° ramp traversed uphill. |
| AK-24 | A | Analytic 50° ramp not climbed. |
| AK-25 | P | Downhill tangent gravity on nonwalkable slope; controlled steep ramp test, visual sliding pending. |
| AK-26 | A | Analytic 0.25 m step rule test; actual vertical step geometry pending. |
| AK-27 | A | Analytic 0.40 m step blocked; actual vertical step geometry pending. |
| AK-28 | A | Radial acceleration in free-fall fixture. |
| AK-29 | A | Jump height 0.9999886 m. |
| AK-30 | A | 10 m measured 1.425 s vs 1.427843 s theory. |
| AK-31 | A | Radial velocity zero on landing. |
| AK-32 | P | Landing and standing fixtures passed; repeated live stability pending. |
| AK-33 | A | Air-jump input rejected in fixture. |
| AK-34 | A | Existing mathematical yaw regression passed; live physical camera pending. |
| AK-35 | A | Existing mathematical roll regression passed; live physical camera pending. |
| AK-36 | A | Existing mathematical pitch regression passed; live physical camera pending. |
| AK-37 | I | Camera derived from physical foot state and transported heading; live jump/landing observation pending. |
| AK-38 | I | Physical camera position uses eye offset; controlled ground snap may produce step motion; visual test pending. |
| AK-39 | A | 15,492 orientation oracle samples pass; stable terrain/stress core retained. |
| AK-40 | I | Mouse raw deltas, event intervals, large events >25° and pointer-lock changes recorded. |
| AK-41 | A | Automatic six-face gravity test. |
| AK-42 | A | Jump, air jump rejection, 10/100 m falls. |
| AK-43 | A | Analytic 40/50° slopes. |
| AK-44 | P | 40 controlled edge/corner route tests; actual terrain support 404 probes; live physical route pending. |
| AK-45 | A | 30/60/144 FPS fixture. |
| AK-46 | I | 60 s and 900 s actual controller exploration modes; no guarantee of all faces on generated land. |
| AK-47 | P | Live faults report position, velocity, chunk, physical state; static fixture failures report scenario details, not always a chunk. |
| AK-48 | I | JSON copy/export with textarea fallback; browser check pending. |

## Practical test scenarios
| ID | Verification |
|---|---|
| T-01 | Controlled standing 60 s passed; live pending. |
| T-02 | Controlled walk/brake passed; live pending. |
| T-03 | Controlled running passed; live pending. |
| T-04 | Controlled jump/landing passed; use space in browser. |
| T-05 | Controlled fall 10 m passed; button Fall 10 m for live. |
| T-06 | Controlled fall 100 m passed; no dedicated live 100 m button yet. |
| T-07 | Controlled ramps passed; visual slope test pending. |
| T-08 | Analytic step fixture passed; mesh-based vertical step test pending. |
| T-09 | Nonwalkable slope behavior implemented; arbitrary cliff/wall collision not fully verified. |
| T-10 | Controlled radial physical edge routes passed both directions; generated land route pending. |
| T-11 | Controlled corner approaches/exits passed; generated terrain support checked; practical route pending. |
| T-12 | Continuous 6437.98 m physical run on controlled spherical ground passed; generated land circumnavigation not established. |
| T-13 | Fixed-step simulated FPS comparison passed; real FPS testing pending. |
| T-14 | Orientation math passed; actual physical manual camera pending. |
| T-15 | Browser 15 min physical test pending. |
| T-16 | Core terrain code byte-equivalent after trimming whitespace; rerun geometry and original stress test in browser. |

## Development checks
22/22 tests passed: gravity, standing, walk/run/brake, jump/no air jump, falls, slopes, steps, FPS independence, missing support, capsule triangle support, 404 actual seam/corner support samples, controlled physical routes (40), controlled equatorial run, orientation. 100 m fall 4.5166667 s vs theory 4.5152364 s. Generated terrain pure controller test: 1200 fixed steps, 47.7386 m traveled, 1020 grounded / 180 airborne steps, two jumps and landings, zero invalid steps, zero recorded penetration. JS syntax passed. These are not actual browser tests. Absolute approval gates remain open until real test results confirm them.
