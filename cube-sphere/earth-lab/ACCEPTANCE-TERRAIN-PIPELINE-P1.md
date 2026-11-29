# AFTERFALL – TerrainGenerator / seksstegs verdenspipeline P1

Dato: 29. november 2026
Arbeidsgren: `feature/terrain-pipeline-p1`
Utgangspunkt: H.5.2.2 (`53d8299`)
Verdensfrø 206414 · fysisk jordradius 6 371 000 m.

## Grunnleggende diagnose

Det opprinnelige terrenget var **ikke globalt høydefritt**:
earth-model.mjs hadde kontinentalmasker, rygger opptil omtrent
4700 m og et fysisk terrengmesh. Men spillerens vanlige lave
startområde hadde **svært liten lokal høydeforskjell**:

- 1 km tverrsnitt rundt spawn: 1,65 m høydeforskjell;
- 5 km: 8,23 m;
- 16 km: 24,79 m;
- 32 km: 44,02 m.

Det er utilstrekkelig som detaljert testgrunnlag for små
erosjonsdaler og dreneringslinjer. Samtidig brukte
`globeGeometry()` en **eksakt kule med radius 3** og kun
terrengfarge per vertex; fjellhøydene ble ikke brukt til
radial forskyvning. Globusens geometri fremsto derfor glatt
selv når terrengdataene inneholdt fjell.

## Seksstegs pipeline, eksplisitte kontrakter

1. **TerrainGenerator** – IMPLEMENTERT P1:
   Beholder kontinentmasker/fjellbelter og legger til moderat,
   kontinuerlig, globalt forankret tredimensjonal støy på ca.
   0,7–20 km skala. All høyde måles i meter og forutsettes
   være deterministisk fra frø 206414. Kystfading og
   havnivået 0 beholdes. Ingen lokale chunkgrenser brukes i støy.
2. **ErosionGenerator** – INTERFACE, IKKE LØST:
   `applyErosionHeight` er inntil videre en identitet.
   Ingen kunstige, tilfeldige elvedaler markeres som hydrologisk
   beregnet erosjon. Neste realiserte trinn må bruke
   avrenning og vanntransport for å produsere sediment- og
   erosjonsfelt som også benyttes av terrengmesh og kollisjon.
3. **RiverGenerator** – DIAGNOSTISK:
   Adapter rundt H.5.2.1/H.5.2.2. Bruker samme fysiske
   terrenghøyder som tileMesh, skygging og kollisjon.
   Topografiske mottakere og konservative vannføringer er
   beregnet, men ikke fysiske elvebunner/vannflater.
4. **ClimateGenerator** – FORELØPIG:
   Bruker H.5/B.2 temperatur, nedbør og årstid.
   En **innledende klimatisk forcing** må inngå som input
   i hydrologi/erosjon før den endelige klimaattributeringen,
   ellers oppstår en kausal sirkel i pipeline.
5. **BiomeGenerator** – FORELØPIG:
   Eksisterende klimabaserte biomeklasser og palett brukes.
6. **VegetationGenerator** – KLARGJORT, IKKE IMPLEMENTERT:
   Egen modul og kontrakt, men returnerer ingen trær/planter.
   Artstyper, økologisk suksesjon, hogst og regenerasjon gjenstår.

`world-generation-pipeline.mjs` dokumenterer og validerer
rekkefølgen. Hvert trinn har en eksplisitt status;
ufullførte trinn blir ikke feilaktig vist som fullført.

## Hva som faktisk er endret

- `earth-model.mjs`: felles `terrainSample` bruker
  TerrainGenerator P1 og ErosionGenerator-kontrakten.
  Dette forsyner tile-mesh, visuell 3D, bakkenivåkollisjon,
  regional hydrologi og klima med **samme** nye kote.
- `earth-app.mjs`: globalvisningen får **radialt deformert
  globe-mesh** fra de faktiske koteprøvene, og et kontrollerbart
  analyse-API for terrengvariasjon, maksimumsstigning,
  generatorrekkefølge og status.
- **Viktig skille:** Globusrelieff vises med **×35 visuell
  overhøyde** slik at 4700 meter kan sees på en globe med
  radius tre skjermenheter. Dette brukes bare i den globale
  forhåndsvisningen. Fysisk jordradius, kote og
  kollisjon bruker ingen overhøyde.
- Høydemodellen er med vilje moderat. Verken gamle fjellbelter
  eller verdensfrø er fjernet eller byttet ut.

## Verifikasjon og omkalibrering

Det tidligere testgrunnlaget var laget under antakelsen om
«praktisk talt flat lavlandsflate» og forventet null
interne bekker og en bestemt kompassretning for bassengets
utløp. Disse forventningene er foreldet når TerrainGenerator
legger inn ny lokal geomorfologi. Testene er rebaselinert mot
**sammenheng, faktisk laveste utløp, lukket massebalanse og
mottaker-ID-er** i stedet for gammel høydeprofil. Andre
verdens-/planetregler er ikke svekket.

Faktisk global WebGL-test med pipeline P1:
- 8 km terrengprøve ved spawn: 173,86–207,89 m,
  faktisk variasjon 34,03 m; 289 prøver.
- Maksimal målt stigning i rutenettet: ca. 0,723 %.
- Tile-kollisjon og analytisk terreng innenfor toleranse.
- Globe radiell fordeling: 2,95250–3,06937
  displayenheter ved ×35 visuell overhøyde.
- Verdensradius: fortsatt 6 371 000 m.
- Globusklikk på terreng/ hav registrerer reell
  raycast mot den forskjøvne globale meshen.

## Hva som IKKE er oppnådd

- Ikke validert **fysisk hydrologisk erosjon**.
- Ikke et sammenhengende sedimentbudsjett, dalprofiler
  eller korrekt bredde og bunngeometri i elver.
- Ikke full kontinental/planetær ekstern vanntransport.
- Ingen fysisk generert vegetasjon, treregistrering
  eller gjenvekst.
- Lokale 250 m-elvelinjer er fortsatt diagnostiske;
  en fysisk RiverGenerator må bygge på et konsistent
  ferdig erosjonsfelt i neste utviklingstrinn.

## Neste anbefalte milepæl

**Pipeline P2 – ErosionGenerator**:
Bruk én globalt forankret drenerings-/høydegrunnflate,
derive avrennings- og erosjonsbudsjett over et
valgt 32–128 km valideringsfelt, sammenhold høyde før/etter
og sjekk at terrengmesh, kollisjon og RiverGenerator
bruker nøyaktig samme post-erosjon-koter.

Først deretter H.5.2.3 med fysisk vannflate og elvebredd.
