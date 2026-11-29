# AFTERFALL – MountainGenerator P1.2 / Himalaya-inspirert fjellrelieff

Dato: 29. november 2026  
Arbeidsgren: `feature/mountain-massifs-p12-everest`  
Basert på: P1.1 (`15e27aa`). Ingen endring av planetens radius eller verdensfrø.

## Geografisk og visuell intensjon

Brukerens beskrivelse av Himalaya og Mount Everest er en **landskapsreferanse**, ikke et krav om å kopiere Jordens faktiske geografi. AFTERFALL skal ha lange, ikke-parallelle fjellkjeder med forgrenede sidekjeder, dype mellomliggende daler, forrevne rygger og noen få markant dominerende tinder. Vinterlig fargepalett, synsvidde og fjellnatur skal fremstå skaleriktig fra spilleren, uten at fjellene kun blir forhøyede dekorasjonsmesher.

## Implementert P1.2

- **Fysisk maksimumshøyde** utvides fra 4 700 til 9 000 meter i `terrainSample`, `terrainGeneratorHeight` og separat globusvisning.
- Det nordlige hovedmassivet **M0** har nå fjellkjerne på 7 500 meter i generatorens grunnamplitude og en geodetisk forankret, lokalisert spiss med diameter av noen titalls kilometer. `EVEREST_REFERENCE_METERS=8848.86` er en **veiledende topphøyde**, ikke en tvungen konstant kote.
- I deterministisk 2 km prøvegrid (120 × 120 km rundt M0, frø 206414) ligger høyeste målte terrengpunkt på omtrent **8 846 moh.** Ingen utflating mot 9 000-metersgrensen i denne prøven. Mer finmasket testing kan gi et annet maksimum; testen godtar ±120 meter fra referansen.
- Alle 6 hovedmassiver og 17 sidekjeder fra P1.1 videreføres, med sin varierte retning, bredde og geodesiske sammenkobling. Nye topper addere kun et smalt høydefelt til det eksisterende massivet. Underlying planet radius 6 371 000 m, havnivå 0, polarområder og verdensfrø er uendret.
- Høydene leveres videre som **samme fysiske terrengfelt** til terrengmesh, spillkollisjon, dreneringsberegninger og klimatiske høydeeffekter. Globusvisningen beholder visuell overhøyde ×35, men klipper ikke lenger topper ved 4 700 meter.
- Høydemodusen for biomenes fargekart tolker hele det nye intervallet 0–9 000 m. Eksisterende temperatur-/snøfarger gjelder, men fysisk is/småbreer er ikke laget.

## Avgrensninger og utviklingsrekkefølge

Dette trinnet lager **topografi, ikke full fjelløkologi**. Isbregeometri, sediment, permanent snødybde, skydynamikk, skoggrense, fjellvann og reelle elvedaler må følge i `ErosionGenerator → RiverGenerator → ClimateGenerator → BiomeGenerator → VegetationGenerator` når hvert trinn kan bruke korrekt høydefelt.

Fjernutsikt fra førsteperson begrenses fortsatt av lokal terrengrendeavstand (quadtree ±18 km). Fjellkjedens totale utstrekning kan inspiseres i globus, men et 85–175 km fjernt utsiktspunkt garanterer ikke synlig Everest-tind i lokal 3D. Dette krever egen avstandsrendring, ikke kunstig senking av toppen.

## Regresjonskrav

1. Sikre deterministisk topp omtrent 8 849 m, uten et flatt toppplatå, med tydelig høydefall mot skuldrene.
2. Sjekk kollisjon = rendret fysisk terreng også ved høyeste topp.
3. Bevar tørre landkoter, sjøbunn, geografiske sømmer og hoved-/sidefjellstruktur.
4. Verifiser at globusvisning ikke kapper fjellene ved tidligere 4 700 meter.
5. Kjør full Node-testregresjon og, hvis testmiljøet tillater det, nettleser-/ADM-smoke før funksjonen hevdes verifisert i UI.

### Utført validering

- `node --test` av 21 eksplisitt oppgitte testfiler: **126/126 bestått**, inklusive MG09 for fysisk topphøyde og kollisjon.
- `mountain-p12-browser-smoke.cjs` (Playwright/SwiftShader, lokal EarthLab-server): **bestått**, planet initialisert, globus med terrengrelieff, reise til M0 og ferdig lastet terreng.
- Eksisterende `browser-smoke.cjs` stopper på en utdatert H.5.2.2-forventning ved linje 93 (forventet 0 lokale korridorer, faktisk 376). Dette er en **separat regresjonstestkonflikt**, ikke en påvist feil i M0-fjellgenereringen, og er ikke korrigert innenfor P1.2.
- ADM/WPF-publisering og langdistanserendring av Everest-tinden er ikke verifisert i dette trinnet.
