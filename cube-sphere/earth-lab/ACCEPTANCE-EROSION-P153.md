# AFTERFALL P1.5.3 – Global H.5.1-vannføring møter 256 km-regiongrenser

**Dato:** 29. november 2026  
**Spillgren:** `feature/erosion-p153-planetary-boundary-gates`  
**ADM-gren:** `feature/adm-erosion-p153-global-gates`  
**Base:** P1.5.2, `3f3be5b`.

## Oppdrag og arkitekturbeslutning

Brukeren valgte alternativ 1: «P1.5.3: Fullfør global hydrologisk sammenkobling» og har tidligere forutsatt at erosjon alltid må utvikles med senere hydrologi som styrende premiss.

P1.5.3 implementerer derfor faktisk **geodetisk kartlegging av global
månedsvannføring over 256km-regionens rand**, i stedet for å behandle
H.5.1 som kun en tilfeldig kontinentveileder. Men vi kan **ikke**
erklære global hydrologi til 250m ferdig: H.5.1 samler regionalt
klimatisk avløp fra over 300km store celler, som geografisk overlapper
den regionale 2km-modellens egne klimakilder. Å injisere all den grove
vannføringen som et nytt tillegg i fine celler uten kilde-eierskap
vil risikere dobbelttelling og fysiske feil i erosjonsdaler.

**Beslutning:** P1.5.3 er en integrert *planetarisk grense-Q audit* og
et fungerende geodetisk portregister. Ingen ukjent vannføring gjøres
til et tvunget 2km terrenginngrep. `globalErosionApplied=false` og
`importedIntoPhysical256kmModel=false` er eksplisitte sikkerhetskontrakter.

## Faktisk implementert

```
Cube-Sphere TerrainGenerator (seed 206414 / radius 6371km)
  └─ immutable preErosionTerrainHeight
       ↓
H.5.1 globalt receiver-DAG over seks Cube-Sphere-flater
  ├─ 96 globale audit-regioner med månedlig konservativ Q
  └─ P1.5.3 planetarisk mottakergraf + geodetisk grenseløsning:
       · global receiver-kant følger nøyaktig en storsirkel
       · gnomonisk projeksjon: storsirkel → rett linje
       · skjæring med 256km / 2km lokal perimeter
       · 12 måneder: lokalt globalt avløp + inn = ut + hav
       · nærmeste **fysiske landpunkt** på 2km-randen, maks 3,2km
       · hver kanoniske source→receiver-kant matches én gang
       · uavklarte kanter rapporteres, aldri fiktiv elv
       ↓
    [AUDIT; vannføring IKKE injisert – fin/grov klimapartisjon mangler]
       ↓
P1.5.2 regionalt konservert volum 256/2km → 128/1km → 32/250m
       ↓
ErosionGenerator numeriske kandidatkanaler; ingen global terrengendring
```

### Modul, tester og ADM

- **`planetary-boundary-gates-p153.mjs`**: sann storsirkelkryssing
  ved gnomonisk tangentprojeksjon, Liang–Barsky clipping mot lokal
  perimeter, kontroll av retning (inn/ut), geodetiske 2km-landporter,
  gruppering av kildekanter og 12 måneders volumregnskap.
- Alle grensekryssinger baseres på den *samme globale receiver-DAG* og
  månedlige H.5.1-Q; ingen tilfeldig genererte sideelver.
- Lokal total planetarisk grov-Q avstemmes:
  `lokale grove klimastrømmer + innkommende global Q = utgående global Q + grovt havutløp`.
  Kantene som har utløp og innløp gjennom en region uten nodemidtpunkt,
  regnskapsføres én gang på hver side, og kansellerer korrekt.
- **Kyst-/øyvern:** en global sjøovergang blir ikke en landelv; hvis
  intet lokalt fysisk tørt landpunkt finnes innen 3,2km, blir kryssingen
  «uløst». Den er fortsatt inkludert i det globale volumregnskapet.
- **Global sporing:** bl.a. hav, poler og flere Cube-Sphere-kontinentale
  posisjoner kontrolleres uten å overskrive global geometri.
- **Web worker**: viser H.5.1-grovgrafens reelle inn/ut-ledger parallelt
  med eksisterende P1.5.2-lokale 256→128→32km-rapport.
- **ADM**: tre utviklingskontroller:
  «P1.5.3 · Test globale innløpskandidater» ved spiller,
  «P1.5.3 · Vått referansefelt» for lokalt 256→128-flyt og
  «P1.5.3 · Globalt innløpsreferansefelt» for faktisk
  positiv planetarisk strøm over en 256km-rand.
- **Ingen kode flytter spilleren** når referansefeltene måles.
  FPS-kamera (55°), planetkurvatur, spillerfysikk og kollisjon
  er urørt.

## Beskyttelse mot vitenskapelig misvisende resultater

En treffende storsirkel viser hvor en **grov matematisk vannbane**
møter regionens rand. Den forteller ennå ikke hvor thalweg finnes
innen 2km-cellen, hvilken 250m-korridor vannet bør følge, om vannet
går i et innsjøløp, eller hvor mye av det store cellens klimapådrag
som allerede ligger i den lokale modellens egne regnkilder.

Derfor:
- ingen automatisert injeksjon av global grov-Q i lokal Q;
- ingen nasjonale/planetære permanente elvekanaler;
- ingen forandring av terrengmesh, kollisjonsmesh, havnivå eller isbreer;
- ingen påstand om å ha lukket fin hydrologi over alle 256km-nabogrensene;
- synlig advarsel i ADM/inspeksjon om mulige overlappende klimakilder.

## Videre før global fysisk erosjon

**P1.5.4 (nødvendig):** felles hierarkisk hydrologisk eierskap av
klimaceller / høydetilpasset vannbane over 256km-regionenes
kanoniske nabogrenser med eksplisitt dobbelttellingsvern og
raster-overføring av store elver ved den korrekte D8-porten.
Først når alle 12 månedsregnskap er globale og regionale konsistente
kan de resulterende 2km/250m elveleiene drive permanent fysisk
`applyErosionHeight`. Inntil da er P1.5.3 en faktisk implementert,
testbar **grense-Q-kandidat-integrasjon**, ikke ferdig planetdekkende
hydrologi.

## Resultater fra faktisk kjørte automatiserte tester

- Full Node-regresjon: **188 av 188 tester bestått** (32 testfiler).
  Den siste tilleggsprøven for en faktisk vannføringskant som krysser
  Cube-Sphere-flategrensen ble lagt til etter fullkjøringen og bestod
  **separat**: GB153-06. Dette gir 189 forskjellige beståtte sjekker,
  men vi hevder ikke at alle 189 ble kjørt i én og samme jobb.
- `planetary-boundary-gates-p153.test.mjs`: **6 av 6 bestått**:
  månedlig konservativt H.5.1 vannbudsjett, ekte storsirkelsnitt,
  globale land/kyst-inntak, geodetiske 2km kandidatport-IDer,
  poler, kildeområder og faktiske kanter over Cube-Sphere-grensen.
- Playwright med WebGL og ekte ES module Worker:
  **P1.5.3 PLANETARY H51 BOUNDARY GATE WORKER PASS**.
  Deterministisk innløpsreferanse (H.5.1 node 2537, seed 206414):
  **2 faktisk innkommende H.5.1-kanter**, **2 landmatchende
  2km-innløpskandidater**, **127 678 384 156,79 m³** grovskala
  modellert grensevann i sjette måned, med samme sum over kandidatene.
  Dette er et betydelig kontinentalt volum, ikke en indikasjon på at
  fine 2km-kanaler fysisk kan bære denne strømmen uten ny modell.
- P1.5.2 underliggende regionale prøve beholdt:
  **95** geodetiske 256→128km porter; **151 657 676,82 m³**
  videreført samme måned, og **58 222 255,19 m³** fra 128km videre
  til 32km. Dette er en selvstendig regional avrenningsmodell;
  ikke regnskapsmessig sammenflettet med den globale 127,7 mrd m³.
  Erosjonspilot: **2355** kanalstrekninger, maks **10,67 m**
  foreslått nedskjæring, ingen fysisk terrengendring.
- Separat regresjon for tidligere vått P1.5.2 referansefelt også
  **WebGL PASS** i ny kode: 85 lokale innløpsporter, 3180
  erosjonskandidater, maks 13,59 m foreslått nedskjæring.
- Global H.5.1 audit: 96 kontrolldelregioner og 505 faktisk
  regionale receiver-kanter. Ingen feil i browser-konsollen
  i smoke-testene.
- ADM/.NET Release-build: **0 kompilatoradvarsler og 0 feil**.
  ADM-arkitektur-smoke: **14 registrerte systemer**, **0 feil**,
  **0 uregistrerte JS-filer** og 23 deklarasjonsadvarsler.
- **Sikkerhet:** Planetarisk grov Q ble **ikke injisert** i lokale
  klimatisk genererte 2km-kilder. Planetens fysiske terreng,
  havnivå og spillkollisjon er uendret.

## Direkte Windows ADM-verifikasjon (WPF/WebView2)

- Oppdatert og publisert `AFTERFALL.Manager.exe` er startet lokalt
  med `afterfall.erosion-p153.project.json` og korrekt egen testgren.
- Faktisk Windows UI Automation valgte **Spillstasjon → Reise →
  «P1.5.3 · Globalt innløpsreferansefelt»**, trykket knappen,
  ventet på den innebygde ES Worker og leste tilbake
  WPF-teksten fra grensesnittet.
- WPF rapporterte:
  **2 H.5.1-kryssende kanter inn, 1 ut** av 256km regionen,
  **2 geodetisk matchede 2km landporter og 0 uten landmatch**.
- Eksisterende lokal H.5.2-kjede rapporterte **95** 256→128km
  innløp med månedsbudsjettavvik **8,79 × 10⁻¹⁶**.
- Global H.5.1-audit ble vist som **96** regioner,
  **505** grensekryssinger og **131** Cube-Sphere-kryssinger.
- Regional ErosionGenerator viste **2355** mottakerstyrte
  kandidatkanaler og maks **10,7 m** foreslått nedskjæring.
- Den viktige advarselen **«Global H.5.1/Q er knyttet til
  kandidatporter, men ikke til lokal avrenning: risiko for
  dobbeltelling. Ingen permanent graving.»** var synlig.
- **P1.5.3 WPF WEBVIEW2 GLOBAL INLET PASS**.

P1.5.3 er implementert og testet i **isolert feature-gren**, ikke
flettet inn i `main`. Dette trinnet er en *verifisert
geodetisk grensekandidatmodell*, ikke ferdig globalt 250m
vannløp-/erosjonssystem.
