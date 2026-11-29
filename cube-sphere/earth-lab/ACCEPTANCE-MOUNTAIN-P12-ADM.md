# AFTERFALL – P1.2 fjellvisning i ADM (teknisk + visuell prøve)

**Dato:** 29. november 2026  
**Spillgren:** `feature/mountain-p12-adm-visual-test` (bygger på `feature/mountain-massifs-p12-everest`)  
**ADM-gren:** `feature/adm-mountain-p12-visual-test`

## Tilgjengelige kontroller

Spillstasjon → Reise tilbyr nå:
1. **Finn høyeste topp på globus:** velger fysisk høyeste terrengpunkt fra geodetisk nærundersøkelse av M0, åpner globus og sentrerer markøren.
2. **Nærutsikt i førsteperson:** velger ekte tørt terreng innenfor det lokale renderområdet (<18,1 km), krever helning <=25 %, reiser via eksisterende hurtigreisefunksjon og peker kameraet mot toppens fysiske koordinater.

ADM skjuler de originale HUD-kontrollene og videresender trykk på nye kontroller via de samme DOM-id-ene, uten å kopiere fysikk eller terrenglogikk.

## Målinger

- Referanse for høyeste fjell: 8 848,86 moh.
- Høyeste faktisk prøvede terrengpunkt: **8 902,6 moh.** i totrinns geodetisk søk.
- Fysisk maksimal støttet terrenghøyde: 9 000 m; den målte toppen er **ikke klippet**.
- Automatisk valgt utsiktspunkt: terrengkote ca. 8 066 m, ca. 11,0 km fra toppen, lokal helning ca. 1,69 %.
- Globusens radiale relieff synlig. Overhøyde ×35 kun på globuskamera, ikke i spillerfysikken.
- Lokal kollisjon og analytisk høydemodell stemmer overens innenfor nettlesertestens kontrollgrense (3 m).

## Verifikasjon

- `mountain-visual-inspection.test.mjs`: deterministisk topp, samme høyder for mesh/kollisjon, trygg terrengdestinasjon, fysisk geografi.
- `mountain-p12-browser-smoke.cjs`: faktisk WebGL-oppstart, globusfokus, først gammel P1.1 fjellreise, så P1.2 nærreise og komplett lokal streaming. Null JavaScript-konsollfeil.
- Testbilder (lokalt, ikke commits): `diagnostic-output/mountain-p12-globe.png`, `diagnostic-output/mountain-p12-firstperson.png`.
- ADM bygges og kjøres separat i .NET/WPF. P1.2-katalogen endrer ikke andre versjonskataloger.

## Visuell kvalitetsvurdering

**Globus:** hovedmassivet er identifiserbart med høydemarkør. Grov 128×96 globusgeometri fanger ikke alle smale tinder.

**Førsteperson:** til tross for reell høydeforskjell og korrekt reise er silhuetten sett fra det automatiske utsiktspunktet foreløpig relativt jevn og lys. Det er ikke visuelt oppnådd de taggete tindene og dype dalene som Himalaya-referansen beskriver. Klimapalette/snøfarge er foreløpig fargebasert, og lokale fjerne LOD-flater glatter ut fjellets småskala geometri.

**Konklusjon:** fysisk fjellhøyde, rutevalg, kollisjon, globusmarkør og navigasjon er teknisk testet. Den kunstneriske/geomorfologiske Himalaya-kvaliteten er **ikke godkjent**. P1.3 bør prioritere høyfrekvent fjellrelieff, rygger/daler og avstands-LOD, og senere ErosionGenerator skal skape reelle dalprofiler. Isbreer, steilvegger og dynamiske skyer er ennå ikke utviklet.

## Faktisk WPF/ADM-integrasjonstest

- ADM ble publisert til eksisterende `publish`-installasjon, startet på nytt og bekreftet som responsiv Windows-prosess.
- UI Automation valgte **Spillstasjon → Reise** og fant begge faktiske WPF-knappene for P1.2.
- Trykk på **Finn høyeste topp på globus** ga bekreftet ADM-tekst: `Globus: høyeste målte topp · kote 8903 m · referanse 8849 m` og `Målt fjelltopp: 8 902,6 moh.`.
- Trykk på **Nærutsikt i førsteperson** ga bekreftet ADM-tekst: `Fjellutsikt lastet - M0`, `Avstand fra utsiktspunkt: 11,0 km` og eksplisitt advarsel om at den frie sikten til toppen ikke er geometrisk bekreftet.
- ADM registrerte WebGL-oppstart fra korrekt spillgren `feature/mountain-p12-adm-visual-test` på lokal server, uten å erstatte hovedgrenen.
- Nødvendige WPF-komponenter bygget uten advarsler eller feil; ADM-smoketest av den valgte P1.2-katalogen var bestått, men rapporterte 14 allerede eksisterende arkitekturadvarsler om udeklarerte modulavhengigheter.
- Den fulle planetsimuleringens 22 Node-testfiler: **128/128 bestått**.
