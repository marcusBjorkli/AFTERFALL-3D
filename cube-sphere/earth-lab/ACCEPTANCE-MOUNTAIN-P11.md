# AFTERFALL – TerrainGenerator P1.1 / fjellmassiver, tinder og sidekjeder

Dato: 29. november 2026
Testgren: `feature/mountain-massifs-p11`
Forrige kontrollpunkt: Terrain Pipeline P1 (`99deb1d`).

## Bakgrunn
Den tidligere EarthLab-modellen hadde seks lange, smale fjellbelter
med fast retning, men uten eksplisitt fjellhierarki. Den kunne
representere store høyder, men fjellkjedene manglet klart
forgrenede sidekjeder, topper, sadler og adskilte massiver.

## Fysisk generator og terreng
Ny `mountain-generator.mjs` modellerer:

- **6 hovedmassiver**, med ulike globale retninger, lengder,
  bredder, amplituder og ikke-periodisk forløp.
- **17 sidekjeder**, med ulik forgreningsvinkel (+/- 37–67°),
  bredde, utstrekning og høydefordeling. Sidekjedens akse
  parallelltransporteres korrekt langs hovedkjedens geodesiske
  kurve, slik at lokal koordinatretning ikke skrår radielt.
- **Lokaliserte tinder og naturligere sadelområder** som
  geodetisk forankrede og gradvis avtagende høydebidrag
  ved hovedkjedene. Det brukes flere globalt sammenhengende
  frekvensbånd i støyen for å bryte opp regelmessige rygger.
- Alle lagene påvirker den **fysiske terrenghøyden** i
  `terrainSample`; fjellene er ikke separate kunstige mesher
  og ingen visuelt hevede topper skilles fra kollisjon.
- Interseksjoner velger det kraftigste høydebidraget,
  ikke summen av to fjellkjeder. Dette reduserer
  unaturlig dobbeltheving der kjeder møtes.
- Tørt land forblir over kote 0, havbunnen forblir under
  kote 0. Verdensfrø 206414 og fysisk radius 6 371 km
  er uendret. Høydeklipping ved maks 4700 meter består.
- Startposisjonen fra Terrain Pipeline P1 beholdes når
  den samme fysiske høydemodellen bekrefter trygg helning.

## Samspill med videre generatorpipeline
MountainGenerator er et **deltrinn i TerrainGenerator**.
Høydedata leveres videre til samme ErosionGenerator-kontrakt
og blir konsumert av eksisterende drenering/hydrologi,
klimamodell, biomfarge, spillrendering og kollisjonsgeometri.
Følgende systemer er fremdeles ikke ferdige:
fysisk erosjon, sedimentregnskap, gravde elvebunner,
hydraulisk vannlinje og fysisk vegetasjon.

Den globale globusvisningen beholder den tidligere
**35 ganger visuelle overhøyden**, som bare gjelder
globalt inspeksjonsmesh. Alle fysisk brukte høyder
og lokal 3D-rendering er uoverdrevet.

## Visuell teststasjon (ADM)
Under **Spillstasjon → Reise** finnes
`⛰ Reis til neste fjellmassiv`, som går gjennom
M0–M5 og flytter spilleren til et naturlig landbasert
utsiktspunkt (85–175 km fra hovedmassivet etter lokal
helningstest), orientert mot fjellkjeden.
Det opprettes ikke kunstig flat byggegrunn eller
falske utsiktspunkter.

Under **Spillstasjon → Inspeksjon** beholdes
generatorpipelinediagnostikken. Den viser fysisk
terrengrelieff, ikke bare globusfarge.

## Validering
- Unit: M0–M5, 17 sidekjeder, divergent geometri,
  kontinuitet ved Cube-Sphere-kantene, topper/sadler,
  determinisme, ikke-negative landkoter og konsistent
  tile-kollisjon.
- Full regresjon av eksisterende planet- og hydrologimoduler
  før godkjenning.
- WebGL headless: globus med radialt fjellrelieff,
  faktisk hurtigreise via fjellvisningsknappen,
  to ulike massiver i samme økt, kollisjonsmesher
  klare ved ankomst, null konsollfeil.
- ADM-smoke, WPF-kompilering/publisering og faktisk
  kontrollknapp må verifiseres før ny versjon
  presenteres som godkjent.

## Videre anbefaling
P1.2 bør gi flere sekundære dalfører på tvers
av massiver, med sporbar skillelinje mellom
landformer fra tektonisk grunnstruktur og virkelig
nedbør-/vannføringsdrevet erosjon.
Deretter ErosionGenerator P2. Før fysisk elvevann
tegnes, må terreng, dalprofil og drenering
bruke samme post-erosjon-felt.
