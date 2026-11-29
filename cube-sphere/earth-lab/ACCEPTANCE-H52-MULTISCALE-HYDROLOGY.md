# AFTERFALL H.5.2 – regional vanntransport på tvers av nedbørfelt

Dato: 29.11.2026
Utviklingsgren: `feature/h52-multiscale-hydrology`
Basert på: `1890482` (H.5.1)
Seed: 206414 · jordradius: 6371 km

## Formål

Arbeidet retter den neste hydrologiske begrensningen etter H.5.1:
de fire eksisterende 16 km klyngene er koblet innen ett 32 km rutenett,
men tilrenning gjennom ytterkanten er ikke kjent. Grove vannføringsføringer
på den planetariske 313 km grafen kan ikke brukes som autoritative
innløp i et 250 m elveløp.

H.5.2 implementerer derfor det første **verifiserbare koblingstrinnet**
fra en større regional forelder til det eksisterende barnet. Det
etablerer beregnings- og testinfrastruktur for ekte månedlige volumoverføringer
uten å late som om alle geografiske skalaer allerede er koblet.

## Geometri og beregning

- Forelder: sammenhengende 64 × 64 km mottakergraf på 1000 m, 4225 noder.
- Barn: 32 × 32 km, 250 m, 16641 noder, 4 × 16 km klynger / 16 × 8 km regioner.
- Begge genereres fra samme tangentanker og terrenghøydefunksjon.
- Forelderen følger eksisterende topografiske mottakere; alle ytterkanter
  er fortsatt åpne utløp, siden den planetariske grafen ikke definerer
  deres presise eksterne vannmengder.
- Forelderrunoff som er generert utenfor 32 km barnedomenet, følges
  i den grovere mottakergrafen til *første* passering gjennom
  barnets yttergrense. Dermed importeres ikke barnets egne kildevolumer
  en gang til som fiktiv tilførsel fra forelderen.
- Krysningssteder kobles deterministisk til fysiske 250 m randnoder.
  En mottakerrand som får vann inn, er ikke samtidig et åpent
  utløp; den gis intern nedstrømsforbindelse. Andre ytre grenser
  er fortsatt åpne.
- Beregnet tilrenning (m³/s) legges til barnets H.5-volumstrøm og
  føres nedover den eksisterende, asykliske mottakergrafen, uten
  å endre gamle H.5-resultater i de eksisterende datastrukturene.
- Kystkrysninger holdes separat fra landporter og oppgis som
  direkte kysttransport i massebalansen, ikke som elver på land.
- Modellen beregner alle 12 måneder fra nedbør, PET, snøsmelting,
  jordmagasin og forsinket avrenning, med eksplisitte parametere.

## Massebalansekontroll

Hver måned kontrolleres:

`generert ekstern forelder = innløp til barn + direkte kysttransport + utløp på forelders ytterkant`

`barnets utløp = barnets egen genererte avrenning + importert innløp`

Feil større enn relativt 1e-10 avvises. Ingen volumkilde
opprettes i koblingsleddet.

Enhetstester med en syntetisk sørgående dal gir 31 randporter med
positiv vannføring. Global mottakergraf, terrengfrø og spillfysikk
endres ikke.

**Eksisterende spawn** ligger i en klimatisk tørr region for de
aktuelle modellparametrene. Der beregnes null effektiv avrenning,
og H.5.2 legger korrekt ikke inn falske vannmengder.

Et separat referansefelt med eksisterende klimamodell (global node 2973,
frø 206414) ga derimot i juni **76,73 millioner m³** beregnet
innstrømning til 32 km-domenet gjennom **53 aktive porter**.
Dette er et modellresultat ved annen geografisk posisjon, ikke et
inngrep i spillerens omgivelser eller en målt elv.

## Visuell og interaktiv testing

- Nytt diagnostisk API: `requestMultiscaleHydrology()`,
  `getMultiscaleHydrologyStatus()`,
  `getMultiscaleHydrologySummary()`,
  `getMultiscaleHydrologyMonth(month)`,
  `getMultiscaleHydrologyGates(month)`.
- Beregning i en dedikert `hydrology-h52.worker.mjs`, slik at
  WebGL-rendereren fortsatt kan kjøres uten blokkering av
  hovedtråden.
- H.5.2-status og massebalanse vises i ADM via spillkontrollene.
- 2D hydrologikart kan vise importporter hvis
  nedbørfeltets geografiske anker stemmer med kartet. Positive
  porter merkes turkise, tørre kandidatporter merkes gule.
  Markeringsgrafikken er diagnostisk – ikke vanngeometri.
- Når spillet kjører inne i ADM, skjules den store HUD-
  og inspeksjonsmenyen fra WebGL-visningen. De relevante
  klimakontrollene, kartfunksjonene og hydrologiknappene er
  samlet i et eget WPF-panel ved siden av spillbildet.
- Når spillet åpnes utenfor ADM, beholdes de eksisterende
  nettleserkontrollene for kompatibilitet.

## Kritiske begrensninger

1. **Ingen full Cube-Sphere → 64 km grensevolumkalkyle enda.**
   Den nåværende planetariske 313 km-mottakergrafen er for
   grov til å velge et bestemt innløp i et 64 km nedbørfelt.
   Tilsig utenfor forelderen er derfor fortsatt eksplisitt ukjent.
2. 64 km/1 km kan ikke gi meterpresis elvegeometri.
   Overføringsporter er diskrete modellpunkter, ikke
   korrekt målte elvebredder, bunnkoter eller vannlinjer.
3. Dette implementerer ikke fysisk vannflate, sjømagasin,
   erosjon, erosjonsdaler eller nye terrain meshes.
4. Den lokale H.5.2-modellen kan produseres for et valgt
   geografisk anker, men genererer ikke automatisk hele
   planetens 64 km nedbørfelt ved spilling.
5. Klimadata og reservoarkoeffisienter er modellerte
   estimater, ikke kalibrerte feltmålinger.

## Validering

- 10 nye H.5.2-tester (MS01–MS10) av hydrologiske overføringer,
  12 månedlige volumbudsjetter, intern klyngepassering,
  tørr og våt klimapåvirkning, randporters reelle innvendige
  mottakere og uendrede globale mottakerdata.
- 85 av 85 Node-regresjonstester, inkludert alle tidligere H.5.1.
- Playwright/WebGL tester gjennom faktisk nettleser inkludert
  beregning i Worker, periodevalg, klima, inspektørmodus,
  polområder og spillbevegelse.
- Visuell vurdering av riktig Git-versjon i ADM før
  integrasjon eller publisering.

## Videre hydrologiutvikling

H.5.2.1: koble flere 64 km foreldredomener over felles grenser
med eksplisitt inn-/utløpsregister og global basin-ID,
deretter validere massestrøm hele veien til havet.

H.5.2.2: forbedre nedskalering til sammenhengende 250 m
bekkedrag og samløp, med topografiske korridorer, ikke rettlinjer
mellom randenes tilfeldige punkter.

H.5.2.3: koordinere vannføringen med innsjøvolum, faktiske
vannhøyder og terrengkutt – først når mottakergrafen er
validerbar over alle relevante grenser.
