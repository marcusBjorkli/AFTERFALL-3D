# AFTERFALL A.3.9.1.3.4.3.2 – Hydrological Network Calibration & Regional Refinement

**State:** isolated Earth-sized laboratory. Implemented on a separate feature branch; **not merged into the active game**. The previously working L1.1 loading screen, physical radius 6,371 km, seed 206414, 64 m local render chunks, local collision and WASD controls are preserved.

## Why this change is necessary

The uncalibrated 32-division globe treats almost every land node as a visible river because a single global cell covers many tens of thousands of square kilometers. Its 6,146 spherical nodes and ~313 km nominal spacing are useful for continent-scale catchment topology, but cannot determine literal riverbanks, small streams, or waterfalls. Every dry node must still have a drainage **receiver**; only some receivers should appear as watercourses.

## Implemented

1. **Land-only contributing catchments.** Accumulate upstream dry-land area and upstream dry cell counts through the priority-flood receiver DAG. Ocean-node surface area is not interpreted as rain or river discharge.
2. **Configurable river selection.** Global visual reaches require both a minimum of eight upstream land cells and 28,000 km² dry catchment area (the cell-count threshold dominates at this grid resolution). Classify selected reaches as *minor*, *tributary* and *mainstem* using 8/20/60 upstream land-cell tiers. These are **relative continental network classes**, not real-world stream orders or guaranteed widths.
3. **Continuity.** Trace selected directed river reaches into confluence-aware chains, preserving downstream receiver IDs and monotone coarse spill levels.
4. **Separated diagnostics.** Count dry drainage links, mapped river links, filtered links, river classes, source counts and region cell spacing independently.
5. **Provisional regional refinement.** Generate a separate local terrain-sampled D8 grid: 16×16 km, 500 m cells, 33×33 grid points. Regional priority flood routes interior nodes to temporary open patch borders or local sea cells, calculates land contributing area and identifies preliminary stream centerlines and lake-depression candidates. Geographic anchoring uses the spherical frame and deterministic seed.
6. **Hydrology globe overlay.** Show only selected continental river reaches, with visually different stream classes; keep lake-basin markers. **Do not turn these lines into local 3D water meshes.**
7. **PC inspection.** Existing 'Kjør diagnostikk' includes `regionalHydrology` with 500 m sample resolution, drainage links, preliminary streams and explicit limitations.
8. **Automated tests.** Validate dry catchment conservation, acyclic drainage, deterministic class filtering, synthetic regional slopes, local depressions, stream continuity and an updated browser smoke test for the calibration summary.

## Key limitations

- **Global graph resolution:** ~313 km between sample points; no validated local riverbeds, shorelines, channel widths, flow rates, waterfalls or sediment transport.
- **Regional model boundaries are OPEN:** the 500 m model is a diagnostic preview and has not yet inherited high-level cross-region inflow/outflow constraints. Adjacent regions may not agree at their boundaries. No permanent local water geometry may use these results until boundary flux/receiver coupling is added.
- **Climatic inputs:** runoff is represented by dry catchment *area*, not rainfall/seasonal flux. Climate/biome modeling is planned separately.
- **Water levels:** priority-flood spill profiles serve as routing heads, not calibrated physical lake levels.
- **Hydraulic edits:** player-made excavation, land reclamation, bridges, building foundations and modified drainage have not yet been integrated.
- **Planet travel:** global coordinates exist, but planet-wide streaming is still unavailable; the local geometry is a limited tangent patch.
- **Version integration:** all changes remain in a draft PR; do not overwrite the active C.3.7/construction world.

## Acceptance criteria

| Gate | Check |
|---|---|
| HC01 | Every land point retains an acyclic receiver, but fewer reaches are painted as rivers |
| HC02 | Dry-land contributing area and cell counts are conserved from sources to outlets |
| HC03 | Stream classification and deterministic trace are repeatable with seed 206414 |
| HC04 | Local 500 m D8 flow finds valid open outlets with strictly decreasing hydraulic head |
| HC05 | Synthetic local depressions create candidates and remain labeled provisional |
| HC06 | Resolution/size limits and numeric input validation prevent accidental huge allocations |
| HC07 | Browser first-person movement, globe, loading and 3-tier hydrology still function |
| HC08 | Real PC evaluation of river density and visual distribution is required before final approval |

## Windows PowerShell

In a local copy of the branch:

```powershell
.\scripts\Test-EarthLab.ps1
.\scripts\Start-EarthLab.ps1
```

The isolated Node server checks JavaScript MIME types, and the loading screen remains active. The CI workflow is intentionally restricted to a deliberate review trigger to avoid GitHub email floods.

## Next development gate

A.3.9.1.3.4.3.3 – Regional boundary flux matching + river/lake bed constraints. Connect the continental drainage receiver to stable adjacent 500 m regions, then refine river centerlines at smaller steps, derive actual terrain-cut channel beds and authoritative waterline geometry. Only after that should rivers, mountain lakes, banks, waterfalls and bridges share the same terrain collision source.
