# AFTERFALL P1.5.4B – fysisk fjell-LOD

**29. november 2026**, egen spillgren
`feature/terrain-p154b-distant-mountain-lod`, base P1.5.4A.1.

Tidligere: 68–96 km landterreng, kameraklipping 120 km,
svært grove 16km fjernruter. Fjelltopper over denne
radiusen ble aldri generert selv når høye nok til å synes
over jordkrumningen; storslagne silhuetter manglede.

## Implementasjon
- Ny `distant-mountain-lod-p154b.mjs`: kanonisk katalog over
  faktisk terrenghøyde langs alle seks hovedmassiver og
  sidekjeder, samt Everest-klasse M0-APEX.
- Geodetisk synsvinkel inkluderer `R=6371000m`,
  fysisk observatørkote, virkelig fjellkote og storsirkelavstand.
  Fjell nedenfor geometrihorisonten tegnes ikke.
- Inntil seks samtidige fjernfjell-plater på PC; to på mobil,
  prioritert etter faktisk vinkel/størrelse og avstand.
- 90×90km lokale ECEF-samplede fjellplater, 24–32 segmenter,
  der hvert eneste vertex hentes fra samme `terrainHeight()` som
  hovedterreng, klima og fysisk kollisjon. Sentralt toppvertex
  er samplet presist; kunstig høydeforsterkning er forbudt.
- Fjernplatene tegnes med dybdetest og fysisk belysning, men
  eksponentiell atmosfæredemping anvendes ikke to ganger.
  Delvis atmosfærisk fargedemping brukes i vertexfargene.
- Nærterreng og spillerens 64m kollisjonsruter er urørt.
- Kameraklippeplan 410km, mens den fysiske ordinære
  terrengstreamingen fortsatt er 68–96km. Kameraets
  55° rectilineære FOV er uendret.

## Verifisering
- B01–B04: katalog med ekte høyder, jordkrumning,
  synlighet ved 180km, fysisk samplet toppbevarende
  fjernmesh, gyldighets-/sikkerhetssjekker: **PASS**.
- HV01–HV04: eksisterende fysisk horisont og 64m kollisjon:
  **PASS** med nytt fjernklippeplan.
- Reell Three.js/WebGL-Playwright:
  hurtigreise 185km fra M0-APEX, aktuell 55° kamera,
  **2 fysiske fjernfjellmesher lastet**, 2 i kø,
  4 kvalifiserte synlige kandidater, far plane 410km.
  **P1.5.4B PHYSICAL DISTANT MOUNTAIN LOD WEBGL PASS**.
- Gjenværende forbedring: frustumprioritering og
  jevn overgang mot 96km fysiske nærfliser; dette er
  første fungerende, konservative fjern-LOD, ikke
  fotorealistisk Himalaya eller ubegrenset fjellkjede-streaming.

## Neste fase
P1.5.4C – faktisk global havvannflate ved kote 0,
fysisk krumning og kystreiser. P1.5.5 hydrologisk
konservativ Q-overføring endres ikke i denne versjonen.
