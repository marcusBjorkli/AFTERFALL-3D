# AFTERFALL A.3.9.1.3.4.3.I1 — Hydrological Inspection Mode

**Scope:** Separate Earth-sized planet laboratory, seed 206414; does not replace C.3.7 / active main game. The existing A.3.9.1.3.4.3.3 coupled global/regional hydrology is unchanged. User approved an inspection tool after an actual PC screenshot showed nearly invisible orange lines, flat distant terrain and 29 FPS.

## Implemented

- **Inspection-mode button** enters a dedicated overhead perspective camera without moving the player. The player's coordinates, gravity, mesh collision, and existing first-person controls remain unchanged.
- Camera starts 1400 m over local terrain, with 66-degree FOV and oblique aerial view. **WASD/arrow keys** pan, **Shift** accelerates, **Q/E / mouse wheel** lower or raise camera, **mouse/touch drag** rotates yaw and tilt. **+/− buttons** support touch, **Tilbakestill** recenters on player and **Esc/Avslutt** returns to first-person. Hard limits prevent departing beyond ±6900 m from local frame; altitude is clamped to 180–6800 m. No global fast travel is claimed.
- **Visibility improvement:** instead of 1-pixel WebGL `LineSegments`, preview channels are sampled every 110 m, draped over actual terrain heights, and rendered as contrasting ribbons (9/16/28 m widths). Sparse ivory arrowheads show flow direction. 2×2 region boundaries are shown in mint green as 4/7 m ribbons. Strong colors and double-sided, depth-test-free diagnostic materials make them visible in aerial view. These are not actual river widths, carved beds, banks, water meshes or physical flow.
- Overlay geometry is computed once per local cluster. No continuous per-frame rebuilding; GPU buffers are disposed when the local tangent frame rebases. A separate camera uses the *existing* sparse terrain renderer, with its streaming center temporarily following the inspection center.
- While the inspection camera is active, player walking and jumping are paused, first-person pointer lock released, normal fog disabled for visibility, and touch joystick/look controls hidden. Exiting restores first-person camera, fog, original optional stream overlay visibility and real player terrain streaming.
- Inspector telemetry exposes sample counts, arrow counts, region borders, camera altitude and orientation, overlay construction milliseconds, and explicitly flags `physicalWaterMeshes:false`.
- Loaded script dependency and MIME checks include `hydrology-inspector.mjs`; PowerShell and CI include the new deterministic geometry/navigation math tests.

## Acceptance

1. Browser loading screen must still reach **100%**; spinner stops.
2. On entering inspection, top-right panel appears and camera visibly lifts; centerline ribbons show 3 width tiers, flow arrows and shared 2×2 seams.
3. WASD pans the inspection camera but **must not change player coordinates**. Zoom buttons and scroll visibly change altitude; reset returns to player, exit restores first-person view and terrain collision.
4. Existing WASD player collision, globe and hydrology atlas, local server and water-load error handling continue to work.
5. Geometry arrays contain finite coordinates, deterministic for same model/seed; bounds protect against very large workloads.
6. Browser screenshot taken with inspection camera active is archived as `earth-hydrology-aerial-inspection.png`.
7. Observe FPS on Windows PC with inspection on/off. The prior 29-FPS screenshot alone is insufficient to establish a cause. Passing CI WebGL smoke **does not validate visual realism on the user's GPU**.

## Non-goals / honesty boundary

- Region boundaries match only within the tested four-region cluster, not between independent clusters.
- Bright ribbons are *diagnostic graphics* (not actual waterways). No water surface, hydraulic flux, erosion/channel incision or riverbank seam correction is being claimed.
- The 500 m routing resolution is insufficient to locate detailed streams precisely.
- The physical Earth radius (6,371 km), seed, chunk 64 m, global catchment mapping and active-game preservation remain unchanged.

## Local Windows check

```powershell
git fetch origin feature/hydrology-inspector-a3913433i1
git switch -c feature/hydrology-inspector-a3913433i1 FETCH_HEAD
.\scripts\Test-EarthLab.ps1
.\scripts\Start-EarthLab.ps1
```

## Controlled testing / notification discipline

Workflow runs **only** on a deliberately chosen PR ready-for-review transition or manual dispatch. It is not triggered by each push. Keep feature PR as draft after tests and do not merge until real PC visual inspection.
