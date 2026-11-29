# AFTERFALL P1.5.4A.1 – Local daylight on global travel

**29. november 2026** — målrettet reparasjon etter faktisk brukerbilde
med nesten svart landskap i ADM, selv ved 3 242 moh.

## Rotårsaker
1. Spillets tidspunkt er definert med global referansemeridian 90°Ø.
   Klokken 12:00 ved denne meridianen kan være natt eller grålysning
   ved brukerens hurtigreisedestinasjon på andre lengdegrader.
2. `travelToSelectedGlobePoint()` endret lokal tangentramme uten å
   oppdatere `groundSun.position` i den nye rammen. Belysningsretning
   i verden kunne derfor være arvet fra feil geografisk posisjon.
3. Ved vanlig `rebase()` ble heller ikke solretningen reorientert
   etter en ny tangentramme.

## Reparasjon
- `globalHourForLocalNoon(direction)` regner fysisk tidspunkt for
  lokalt solmiddag i stedet for å anta at global 12:00 er middag overalt.
- Første oppstart og hver hurtigreise velger som standard lokalt
  solmiddag slik at fjell, vegetasjon og landskap får reelt dagslys.
- Solens geodetiske vektor, helling og årstid er uendret.
- `updateSeasonalLighting()` kjøres etter hurtigreise og `rebase()`,
  slik at retningslyset følger spillerens nye tangentramme.
- Når spilleren justerer tid manuelt, beholdes denne manuelle
  globale klokketiden ved påfølgende reiser (autolys slås av).
- Polarnatt forblir polarnatt der solgeometrien tilsier det.
- Endrer ikke fjellformene, verdensfrøet 206414, kollisjon, hydrologi,
  FOV 55°, planetstørrelse eller noen tidligere terrenggenereringsdata.

## Test
- `PL05` verifiserer lokale 12:00-beregninger for åtte
  destinasjoner på begge halvkuler og over datolinjen, og ekte
  polarnatt. Tidligere PL01–PL04 må også bestå.
- Den faktiske WebGL-/globe travel-testen reiser til alle tre
  tidligere bildepunkter uten manuelt å endre klokken. Den krever
  positiv solhøyde, lys himmelfyll og 64m fysisk kollisjon.
- Endelig testutfall og commit dokumenteres i sluttstatus.

## Faktiske testresultater
- Node: **PL01–PL05 bestått**, sammen med PA01–PA05.
- Playwright/WebGL: **P1.5.4A WEBGL VISUAL PERSPECTIVE PASS**
  uten å endre tidskontrollen manuelt, etter tre faktiske globale reiser.
- Destinasjon 48,034° / −18,254°:
  **65,34°** solhøyde, himmelfyllintensitet **0,975**.
- Destinasjon −0,867° / 7,031°:
  **65,76°** solhøyde, himmelfyllintensitet **0,975**.
- Destinasjon 49,595° / 56,613°:
  **63,78°** solhøyde, himmelfyllintensitet **0,975**.
- 55° rektlineært FOV og 64m spillerkollisjon beholdt.
- Autodagslyset kan avbrytes ved manuelt klokkeslett på klimakontrollen;
  ingen fysisk modell for polarnatt eller helningen av jordaksen fjernet.
- Direkte oppdaterte testbilder fra spillmotoren:
  `diagnostic-output/p154a1-daylight-site-1.jpg`,
  `diagnostic-output/p154a1-daylight-site-2.jpg`,
  `diagnostic-output/p154a1-daylight-site-3.jpg`.
