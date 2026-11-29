# AFTERFALL P1.5.4C – hav på fysisk kote null og kystreise

**29. november 2026** · `feature/terrain-p154c-ocean-and-coastal-travel`  
**Basert på:** P1.5.4B fysisk fjernfjell-LOD (commit `c778564`).

## Oppdrag og dokumenterte førbegrensninger

Brukeren valgte alternativ **3**: både fjernfjell-LOD (B)
og global havoverflate (C), i den rekkefølgen.

P1.5.4B er ferdigstilt på egen feature-gren og er
basis for C. Før C eksisterte globalt hav som geografiske
terrengceller under 0m, men ingen fysisk blå havflate
i førsteperson; `physicalWaterMeshes:false`.
Globusreisen nektet reisemål i havet, slik at
kystutsikt var vanskelig å oppnå i praksis.

## Faktiske C-endringer

- `global-ocean-surface-p154c.mjs` bygger synlige,
  geodetisk krummede **vannpolygoner ved kote 0,00m**
  på den samme jordkloden med radius 6 371 000m.
- Havets synshorisont beregnes fra fysisk spillerhøyde
  over kote null: `sqrt((R+h)^2-R^2)`, med et moderat
  ekstra ytterbånd for loddrett terreng og atmosfære.
- Kompakt adaptiv vann-LOD: 4–32km ruter med 16–24
  segmenter, bisection mot den **samme land/sea-masken**
  som den faktiske globale TerrainGenerator bruker.
  Bare vannpolygoner klippes og tegnes; ingen
  kunstige innsjøer eller hav på innland.
- Systemet tegner ikke vann til en ubegrenset horisont
  i innlandet: en geodetisk synlighetsprøve
  utføres før vannmesh opprettes.
- Et felles, fysisk vannmateriale med moderat
  speilrefleksjon, blågrønn farge, naturlig sollys
  og kosmetiske ±0,12m bølger. Middelhøyden og
  hele CPU-vannflaten ligger ved 0,00m. Bølgeskyggen
  gir **ikke** vannfysikk, transport eller erosjon.
- Kystreisekatalogen `coastal-travel-p154c.mjs`
  finner tørre landpunkter ved faktiske, globalt
  genererte strandlinjer gjennom geodetisk
  bisection og kontrollerte lokale helningsverdier.
  Globusens klikk på hav forblir ugyldig som
  **spillerposisjon**, men ny knapp
  **«🌊 Reis til kysten (tørt land)»** lander
  på et verifisert tørt punkt nær havkanten og
  retter blikket mot det faktiske vannet.
- ADM Spillstasjon → Reise inkluderer ny knapp
  og dynamiske diagnostiske tall for fjernfjellmesher,
  kystankomst, antall tegnete vannpolygoner og
  sjøens fysiske kote.

## Regresjon og skjermbasert bevis

- Node C01–C04: kystkatalog, trygg tørr landingskoordinat,
  geodesisk sjøhorisont, sjø ved R+0,
  fysisk klipping av landstrender, ingen falsk
  sjø i tørr innlandsregion, mobile LOD-radius.
- Sjøkatalog etter forbedring: 72 trygge kystområder
  på tvers av alle tre kontinentgrupper i seed 206414.
- Browser Playwright/Three.js WebGL:
  `P1.5.4C REAL COASTAL SEA WEBGL PASS`.
  Kystland h ≈ **1,0 moh**, ca. **370m fra havet**.
  Reell global vannoverflate ble tegnet i
  **20 sjømesher / 18 739 vannpolygoner** på
  undersøkelsestidspunktet, 21 vannruter
  gjenstod i progresjonskøen. Solbelysning,
  55° kamera og 64m fysisk terrengkollisjon beholdt.
- Direkte faktisk screenshot
  `diagnostic-output/p154c-real-coastal-ocean.jpg` viser
  sjøflate som et **blått bånd over lav kystlinje**.
  Denne lave kystkoten gir naturlig meget
  smal havvinkel; havet må ikke bli kunstig hevet
  eller kamerafeltet forstørret for å gi
  falsk dramatisk utsikt.
- P1.5.4B WebGL er re-testet etter havintegrasjon:
  **2 fjernfjellmesher fysisk lastet, 4
  kandidater**, 410km far plane, 55° FOV.
- Full Node-regresjon ved C baseline:
  **219/219 bestått** (39 testfiler);
  .NET ADM build **0 feil, 0 advarsler**;
  katalogtest: **14 systemer, 0 feil,
  26 avhengighetsadvarsler, 0 uregistrerte JS**.

## Kjente, uttrykkelige avgrensninger

- **Fysisk havoverflate på kote 0** er renderet,
  men havet har ennå ikke bølgefysikk, buoyancy,
  marin sedimenttransport eller havstrømmer.
- Fysiske ferskvannselver og innsjøer
  samt hydrologisk gravde kanaler er fortsatt
  **ikke implementert**; de regionale
  avrenningsgrafer H.5.1/H.5.2 har uavklarte
  globale kilde-/innløpseiere. Ingen Q dobbeltelt.
- Nærkollisjonen er fortsatt den opprinnelige
  64m landmeshen. Havflaten er visuell og må ikke
  tolkes som en ny kollisjonsoverflate.
- 410km kameraklippeavstand brukes KUN for
  fjernfjellens selektive LOD – ikke universell
  høyoppløst planetstreaming.
- Estetisk sluttvurdering avhenger av live
  brukerobservasjon i kyst- og fjellområder.

## Endelig aksept i virkelig Windows ADM

- Alle **219/219** Node-testene er kjørt igjen på
  C-versjonen og bestått (39 testfiler).
- Release `.NET` ADM: **0 kompilatorfeil,
  0 kompilatoradvarsler**; catalog smoke:
  14 systemer, 0 feil, 26 arkitekturdeklarasjonsadvarsler,
  0 uregistrerte JS-skript.
- Den nylig publiserte `AFTERFALL.Manager.exe`
  ble startet på nytt og WPF/UIAutomation åpnet
  **Spillstasjon → Reise**. Det fant og trykket
  **«P1.5.4C · Reis til kysten»** direkte.
- Etter WebView2-terrenginnlasting viste den ekte
  WPF-statusen **41 fysiske sjømesher og 39 815
  vannpolygoner på kote 0,00m**, og kystankomst
  **1,0 moh., 0,4km fra havet**.
- UI teksten skiller eksplisitt fra ferskvann:
  **«Elver/innsjøer er ikke fysisk implementert.»**
- Testkonklusjon:
  **P1.5.4B/C WPF BUTTON + OCEAN STATUS PASS**.
- P1.5.4B WebGL-testen er gjentatt på C: 
  **2 fjernfjellmesher i minne og 2 i kø**, 
  **4 synlige geodetiske fjellkandidater**, 
  410km fysisk kameraklipp og uendret 55° FOV.

**Merk:** Et landpunkt 1 meter over havet gir
naturlig bare en smal sjøstripe sett fra øyehøyde.
Dette er riktig fysisk perspektiv, ikke et hav
som mangler i renderer. Fjernere/forhøyede
kystutsikter og marine bølgedetaljer kan
utvikles senere uten falske høyder.
