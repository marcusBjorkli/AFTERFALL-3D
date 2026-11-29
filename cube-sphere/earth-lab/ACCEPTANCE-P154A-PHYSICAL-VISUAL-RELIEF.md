# AFTERFALL P1.5.4A – Global physical first-person relief & horizon verification

**Dato:** 29. november 2026  
**Spillgren:** `feature/terrain-p154a-visual-horizon-refinement`  
**ADM-gren:** `feature/adm-p154a-horizon-audit`  
**Basis:** P1.5.4 `c6d8493`.

## Problem i faktiske brukerskjermbilder

Brukeren valgte **1 – P1.5.4A: Global Terrain Visual Refinement** fordi
store landpartier fremdeles ble gjengitt med en nesten rett horisont i
førsteperson, til tross for numerisk global terrengdekning.

Tre rapporterte fysiske landposisjoner:
1. **48,034° N, −18,254° Ø**, oppgitt kote ca. 2 496 m.
2. **−0,867° N, 7,031° Ø**, oppgitt kote ca. 342 m.
3. **49,595° N, 56,613° Ø**, oppgitt kote ca. 381 m.

Code review bekreftet:
- Det globale P1.5.4-høydefeltet hadde kontinentale langbølgete
  strukturer med beskjedne **direkte synlige** 1–20km-former.
  Særlig `terrainDetailMeters` hadde kun få titalls meter
  synlig detalj på den korteste relevante skalaen.
- 22–38km fysisk terrengradius og 62km førstperson-kameraklipping
  var for korte til å vise naturlige horisonter fra høyereliggende
  landskap; den grove randen kunne bli oppfattet som en rett skyline.
- Biomefargen på moderat bratt terreng ble for uniform; fysisk
  gradientbasert bergfarge ble tidligere stort sett bare tydelig
  ved bratte vegger / svært høy kote.

## Faktiske implementerte endringer

**`mesoscale-geomorphology-p154a.mjs`**
- Nytt deterministisk `ECEF`-samplert **fysisk** pre-erosion
  geomorfologisk høydefelt; skalaer cirka
  **133, 58, 26, 14, 7,4 og 3,9 km**.
- Koblede ikke-parallelle tectoniske folder, rygger, forgreninger,
  brede geologiske forsenkninger og lokale bratte
  erosjonspregede, men **ikke hydrologisk eroderte**, skråninger.
- Terrenget genereres globalt; maskeres ikke til eksisterende
  18 fjellprovinser. `earth-model.mjs` konsumerer dette feltet
  **før** ErosionGenerator. Fades langs kystlinjen og over
  høye massiver, slik at kystens sjø/landmasker og Everest-klassen
  forblir korrekte.
- Det nye høydefeltet er **identisk fysisk kilde** for WebGL-mesh,
  64m kollisjon, lokalt kamera og global/regional hydrologimodell.
  Ingen dekorative fjerne fjellmesher eller kamera-forstørret terreng.

**`terrain-horizon-visibility-p154a.mjs`**
- Tidligere ca. 22–38km syns-/mesh-radius er utvidet til
  **68–96km desktop**, med **64km mobile streaming-cap**.
- Kameraets far plane økt fra 62km til 120km;
  **55° vertikalt rectilineært FOV** er uendret, som brukeren
  tidligere ba om for å unngå fisheye.
- 16km grove `selectTiles`-ruter legges til som faktisk
  fysisk fjernterreng; 64m nærkollisjons-chunks og 8-sample
  collision grid er beholdt.
- LOD-seam planner deler faktisk matematisk kantgeometri,
  ikke fallskjerm-lignende «skirts». 16–32 segmenter for
  fjerntliggende 16km-ruter tilpasses fysisk terrenggradient.
- Atmosfærisk fjernperspektiv tilpasses med tetthet
  cirka 0,000023 ved lave høyder til 0,0000065 i fjell.
  Ingen endring av gravitetskonstant eller planetens radius.

**`earth-app.mjs`**
- Økt jordfarget/bergfarget variasjon på moderate fysiske skråninger
  etter geometriens målte normalretning. Klima-/temperaturkart
  beholder sin kvantitative palett. Ingen ny vann-/vegetasjonsmesh.
- Ny funksjon **«🏔 P1.5.4A · Mål fysisk horisont»** under
  Spillstasjon → Reise i ADM og tilsvarende WebGL-kontroll.
- Den beregner vertikal silhuett **fra øyehøyde 1,72m**
  i geodetisk tangentplan med ekte jordkrumning, 24 retninger,
  radius 1–64km. Den måler spillerposisjon og de tre
  historiske testpunktene. Inkluderer en global 180-punkts
  lik-areal horisontkontroll.

## Før/etter for tre faktisk rapporterte områder

Metrikk A = 8km-ringens høydeforskjell, målt på 24 kompassretninger.
Metrikk B = prosent horisontretninger med **synlig terreng >1° over øyet**
ved 5–48km. Begge er beregnet på fysisk høydefelt, ikke på et
fargekart eller en nærvisningsskjermdump.

| Landpunkt | P1.5.4 høydeforskjell 8km | P1.5.4A høydeforskjell 8km | P1.5.4 1° silhuetter | P1.5.4A 1° silhuetter |
|---|---:|---:|---:|---:|
| 48,034° / −18,254° | 403m | **1 407m** | 0% | **12,5%** |
| −0,867° / 7,031° | 176m | **1 173m** | 4,2% | **62,5%** |
| 49,595° / 56,613° | 269m | **1 151m** | 0% | **16,7%** |

Resultatene gjelder den samme geografiske posisjonen,
men **fysisk kote endres**, slik at kamera fortsatt står 1,72m
over det endrede terrenget. Målingene er direkte sammenlignbare
som en test på lokal terrengvariasjon og skyline, men ikke et
eksperiment med identisk observatørkote.

### Global representativitet

180 reproduserbare lik-areal geodetiske prøvepunkter:
- **74** var land (resten hav).
- **94,59%** av landpunktene hadde terreng høyere enn
  observatørens øye med minst 1° i minst 10% av 16 undersøkte
  kompassretninger.
- **91,89%** av landpunktene hadde minst 400m fysisk høydeforskjell
  på en ring 8km fra observatøren.
- **4 av 74 landpunkter** oppfylte ikke det visuelle
  skyline-kriteriet. Dette er ikke automatisk feil:
  kystflater, platåtopper og naturlige høyderygger kan
  ha faktisk horisont uten overliggende terreng.
- Eksisterende trygge startpunkt ved ca. **53,879° N,
  −54,332° Ø** er blant de svakt profilerte områdene,
  med ca. **146m** 8km-ringvariasjon. Dette beholdes
  med hensikt: å flytte startpunktet stille ville bryte
  tidligere eksisterende spillerposisjonsavtaler.

## Reell visuell WebGL-kontroll

`terrain-p154a-browser-smoke.cjs` bruker den faktiske
spillerens globusreise, identiske geodetiske koordinater,
WebGL/SWIFTSHADER og `window.AFTERFALL_EARTH_LAB`.
Screenshots er tatt med **riktig lokalt soltidspunkt**
fordi global standardklokke er referert til 90° Ø og ellers
kan feilaktig vise natt ved de tre lokasjonene.
Screenshots er derfor reelle spillframes med ekte lysvalg,
ikke eksternt genererte eller manipulerte fjellbilder.

Se:
- `diagnostic-output/p154a-site-1.jpg`
- `diagnostic-output/p154a-site-2.jpg`
- `diagnostic-output/p154a-site-3.jpg`

Observasjon: Horisontlinjene er nå ikke lenger brede,
rett-linjede flater i disse tre utsnittene; terrengformer
og dype sidefall er tydelig synlige. Grafikk er likevel en
**enkel prototyp**: lav biomedetalj, manglende vegetasjon,
ingen fysisk sediment/erosjon, ingen ferdige isbreer
og ingen fotorealistiske steinmaterialer.
**Estetisk sluttgodkjenning tilhører brukeren**, ikke
en numerisk test.

## Hydrologi, stabilitet og bevisste begrensninger

- Verdenfrø **206414**, jordradius **6 371 000m**, havnivå
  **0,00m**, tørt land alltid >0, maks fysiske terrenghøyde
  **9 000m**, og lokalisert Everest-klasse beholdes.
- TerrainGenerator → ErosionGenerator → RiverGenerator →
  ClimateGenerator → BiomeGenerator → VegetationGenerator:
  eksisterende eksplisitt pipeline-order beholdt.
- Ingen global Q injisert i lokal hydrologi; H.5.1
  kildetildeling fra P1.5.4 fortsatt revisjonsdata,
  ikke bevis på ferdig fysisk nedskalert drenering.
- Ingen graving i vannskiller eller formgivning av
  elvedaler uten hydrologisk mottakergraf.
- Fjernterreng er fysisk data, men full nærkollisjon brukes
  bare på lokale 64m-ruter og skal ikke aktiveres på fjerne
  16km-mesher.
- Den visuelle referansen er **ikke lik Himalaya-bildets
  estetiske kvalitet**; den er en fysisk relieff- og
  geometritest under nåværende generatorkjede.

## Test og publisering

Testresultater, Windows ADM UI-klikk, versjonscommit
og GitHub publisering føres på nedenstående linjer
etter faktisk validering.

## Faktisk automatisert sluttverifikasjon

- **210/210 Node-regresjonstester bestått** (37 testfiler),
  inkludert PA01–PA05 (geodetiske horisonter, Himalaya-klasse
  fjelltopper, tre skjermbildekoordinater, 180 punkters global
  dekningsprøve), HV01–HV04 (64m nært terreng / 16km fysisk
  fjernterreng, 96km stream), alle eksisterende
  Cube-Sphere-/hydrologi-/eroderingstestene og
  `ridge-valley-landforms` med oppdatert gyldig radius.
- Browser `terrain-p154a-browser-smoke.cjs`:
  **P1.5.4A WEBGL VISUAL PERSPECTIVE PASS** på alle tre
  faktisk rapporterte posisjoner, med reell globusreise,
  lokal 64m kollisjonsmesh, 55° førstepersonskamera og
  aktivt ekte 71–96km terrengnett. De samme tre jpg-ene
  er automatisk produsert som direkte WebGL-skjermbilder.
  Ved måletidspunktet gjenstod fortsatt hundrevis
  av *fjerne* terrengruter i asynkron lastingskø;
  nærkollisjon var ferdig. Dermed er screenshots en
  funksjonell visualisering, ikke et ferdig fully-streamed
  globalt landskap eller en måling av stabil mobil ytelse.
- Eksisterende `erosion-p153-browser-smoke.cjs` bestod med
  ny fysisk geometri: **P1.5.4 GLOBAL RELIEF + SOURCE OWNERSHIP
  WORKER PASS**, nå med 96 H.5.1 regioner,
  518 globale regionale receiver-kryssinger,
  2 faktiske og geodetisk matchede grove innløp
  ved referanse 2939, estimert
  **9 583 735 991,16 m³** global månedlig Q ved dette
  regionale snittet, 81 regionale 256→128km
  porter og **673** mottakerstyrte prøvekanaler.
  Endringer i disse detaljene er ventet fordi fysisk
  topografi endrer den globale dreneringsgrafen.
  **Ingen** global Q ble injisert i regional runoff,
  og ingen permanent erosjonsgraving ble gjennomført.
- ADM/.NET Release-build: **0 kompilatorfeil**, og
  arkitektursmoke: **14 systemer**, **0 feil**,
  **26 deklarasjonsadvarsler**, **0 uregistrerte JS-moduler**.
- Den forrige P1.5.4A Windows ADM-verifikasjonen med
  en faktisk WPF-knapp viste 24 geodetiske
  horisontretninger på spilleren. Startposisjonen
  ved ca. 227 moh. hadde 0% rygger >1°,
  hvilket samsvarer med den rapporterte
  flate/åpne kystgeografien. For P1.5.4A
  overstyres **ikke** brukerens spillerposisjon
  automatisk for å fabrikkere en vakker panoramavisning.

## Endelig direkte WPF/UI-aksept

Etter publisering og ny oppstart av `AFTERFALL.Manager.exe`
ble **Spillstasjon → Reise → «P1.5.4A · Mål fysisk horisont»**
utløst via faktisk Windows UI Automation, og resultatet ble
lest tilbake fra WPFs tekstelement. Skjermen rapporterte:
- **227 moh.** på beholdt trygg spillerstart og 0,0% hevede
  silhuetter over 1° i 24 retninger (en reell relativt flat lokalitet).
- **68km** fysisk terreng-streaming for dette lavlandet.
- **94,6% av 74 landprøvepunkter** i global lik-areal audit
  har terreng over 1° i minst 10% av retningene.
- **P1.5.4A WPF/WEBVIEW2 GLOBAL PHYSICAL SKYLINE PASS**.

Dette demonstrerer faktisk knapp/tilbakemelding i ADM og
en global målbar utbredelse av relieff, men
**ikke** et løfte om at alle landområder ser ut som Himalaya.
