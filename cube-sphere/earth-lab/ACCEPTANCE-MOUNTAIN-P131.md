# AFTERFALL – P1.3.1: sømløse LOD-kanter og plan for globalt fjellrelieff

Dato: 29. november 2026  
Spillgren: `feature/mountain-p131-lod-seam-stitching` (utgangspunkt P1.3 / `2b6a227`)  
ADM-gren: `feature/adm-mountain-p131-lod-seams`

## Bakgrunn

Brukeren valgte alternativ 1: Korriger synlige terrengoverganger og LOD-sømmer. Spørsmålet om global integrering gjelder hvordan planetens fjellmassiver, høyfjellsdaler og svært bratte terrengvegger fordeles på tvers av kontinenter – ikke bare høydevariasjonen ved ett fjellutsiktspunkt.

P1.3 hadde mørke punkter og linjer langs tile-grenser, særlig i bratte fjellflater. De kom i stor grad fra mørkfargede skjørt (`skirt`) som ble lagt under absolutt alle tile-kanter, også der likeoppløste mesher allerede delte nøyaktig samme vertices. Skjørtene kunne bli opptil 360 m dype og fikk 67 % av toppvertiksenes fargeintensitet; derfor ble noen av dem synlige som mørke diagonaler og stiplete terrenglinjer.

## P1.3.1 gjennomført

1. Fjernet all rendret skjørtgeometri fra lokal terrengmesh, inkludert mørk kantfarge i sesongrecolor.
2. Innførte `terrain-lod-seams.mjs` for deterministisk tile-tile-kantplan. Den grove LOD-flaten får ekstra, ekte terrengvertikser der tilstøtende finere tile allerede har samplingpunkter.
3. Grensecellene trianguleres som en lukket ring, med konsistent orientering, også i hjørner. Indeks- og vertexformat er kompatibelt med Three.js.
4. Den opprinnelige rektangulære samplegriden ligger først i vertexbufferen og brukes fortsatt av `meshGroundY` for kollisjon. Ingen uavhengig klippegeometri blir lagt til.
5. Gjorde LOD-frekvensene til 8, 16 eller 32 segmenter slik at tettere vertex-grid alltid deler samme grunnleggende kantlattice. Deler av P1.3 brukte 12/24 og kunne gi T-junction også uten synlige skjørt.
6. Ved endringer i quadtree-seleksjon sammenlignes deterministiske sømsignaturer. Bare tile med endret nabooppløsning eller endret utvalg byttes ut. Uendrede planer regenereres ikke hver 220 ms.
7. La til `getTerrainSeamStatus()` for faktiske WPF/ADM-telemetridata, og egen P1.3.1 katalogversjon.

## Testresultater / tekniske grenser

- `terrain-lod-seams.test.mjs` tester normalorientering, hjørner, reell delt vertexhøyde, dynamisk LOD-plan, fysisk collision-grid og ren samme-LOD-søm.
- P1.3.1 Playwright/SwiftShader-scenetest, med to reelle hurtigreiser, returnerte: **292 aktive tiles**, **1 204 sømtilpassede celler**, **1 280 ekstra kantvertikser**, **0 skirt-triangler**. Begge posisjoner hadde gyldig kollisjon og null JavaScript-konsollfeil.
- Samme fysiske fjellutsikt som P1.3: spiller ved ca. **2 827 moh.**, fjellrygg ca. **3 889 moh.**, relieff ca. **1 062 m** og geodetisk avstand ca. **4,5 km**.
- Diagnostikkbilder ligger lokalt i `diagnostic-output/mountain-p131-vista.png` og `diagnostic-output/mountain-p131-original-location.png` (ikke fotografier av virkelig Himalaya).
- Visuell gjennomgang av begge skjermbilder bekrefter at den mest fremtredende, mørke kanten på nærliggende LOD-fjell er fjernet. Enkelte svært små farge-/geometriforskjeller og lave polygonflater kan gjenstå; **P1.3.1 gjør ikke terrengmaterialene fotorealistiske**.
- Ytelse på iPhone og ved kontinuerlig rask reise er ikke målt og skal ikke markeres godkjent uten faktisk test.

## Når kommer tydelige dalformer og svært bratte terrengvegger globalt?

Dette deles i to uavhengige leveranser, ikke ett universelt "fjellfilter":

**P1.4 – Global Relief Distribution** (neste terrengfunksjon når P1.3.1 er godkjent)
- Planetdekkende høydefelt finnes allerede via Cube-Sphere + ECEF, og P1.3-forkastninger virker i de **seks geodetisk forankrede hovedmassivene** og **17 sidekjedene**. Dette er global koordinatgeometri, men **ikke en tilstrekkelig global fordeling** av spektakulære terrengformer. Utbredelsen er konsentrert og eksisterende kontinenter har store lavlandsområder.
- Innføre planetomfattende **tektoniske provinser** og varierende erosjonsmotstand / berglandsprogrammer, på kontinentskala og regionnivå.
- Styrket hierarki: kontinentalfjell, hoved-/sidekjeder, høydedrag, dalfører, sadler, fjellpass, klippebelter. Unngå parallelle gjentagelser og isolerte gausskupler.
- Bratte vegger og dype daler plasseres der fjellstruktur, tektonikk og geologiske soner tilsier dem; alle regioner skal **ikke** være Himalaya.
- Bekreftes med equal-area sampling på alle kontinenter, kontroll av både dal- og fjellprofil, sømkontinuitet og faktisk fjernkamera/LOD. Inntil dette er testet, ikke påstå global geomorfologisk dekning.

**ErosionGenerator** (etter grunnleggende P1.4)
- Hydrologisk utformede V-daler, transportert sediment, strandbanker og senere breutskårne U-daler forutsetter felles drenerings-/erosjonsfelt.
- Bruk eksisterende globale mottakerfelt / regional hydrologi som datagrunnlag, men generer ikke ubegrunnede daler ved å kalle vilkårlig terrengstøy "erosjon".
- Oppdater deretter `RiverGenerator → ClimateGenerator → BiomeGenerator → VegetationGenerator` i riktig avhengighetsrekkefølge. Bevar havnivå og begge poler.
- Dette er en funksjonell utviklingsrekkefølge, ikke en lovnad om dato eller ferdig full verden.

**Konklusjon:** P1.3.1 er først og fremst grafisk sømkontinuitet. Global distribusjon av fysiske fjell- og dalformer er eksplisitt mål for **P1.4**, og fysisk vann-/isformet erosjon kommer i **ErosionGenerator etter P1.4**. P1.3 har allerede global koordinatkontinuitet, men planeten er ennå ikke geomorfologisk ferdig.

## Fullført verifikasjon i publisert ADM (WPF/WebView2)

- P1.3.1 publisert til eksisterende Windows-installasjon og ADM startet på nytt. App-prosess: **responsiv**.
- Faktisk Windows UI Automation fant **Spillstasjon → Reise → «P1.3 · Reis til fjelldal»**, trykket knappen og kontrollerte ADM-resultatet.
- ADM viste **«Fjellutsikt lastet – M0»**, **«Fjellrygg: 3 889 moh. · relieff: 1 062 m»**, **«Avstand: 4,5 km · utsiktspunkt: 2 827 moh.»**.
- ADM viste deretter den nye sømtelemetrien: **«LOD-kanttilpasning: 1 204 celler, 1 280 ekstra punkter; ingen mørke skjørt.»**
- Versjonskatalogen kjørte **0 feil** og **14 allerede dokumenterte avhengighetsadvarsler**. Full Node-regresjon: **143 av 143 bestått**. .NET-bygg bestått.
- Testbildene fra P1.3.1 bekrefter vesentlig færre mørke linjer enn P1.3, men dette er ikke en akseptanse av endelig Himalaya-realisme, global daldistribusjon eller iPhone-ytelse.
