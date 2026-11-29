# AFTERFALL P1.5.4 – Global distributed TerrainGenerator & runoff ownership

**Dato:** 29. november 2026  
**Spillgren:** `feature/terrain-p154-global-relief-runoff-ownership`  
**ADM-gren:** `feature/adm-p154-relief-and-runoff`  
**Basis:** P1.5.3.

## Brukerkrav og problemdiagnose

Brukeren valgte alternativ 1 – P1.5.4: Global Runoff Ownership &
Conservative Downscaling. Brukeren viste samtidig seks bilder med
overveiende jevne grønne landområder på planeten og presiserte at
**det ikke er akseptabelt med store landmasser uten generert terreng**.

Inspeksjonen av faktisk `terrain-generator.mjs`, `earth-model.mjs`
og `earth-app.mjs` bekreftet to sannsynlige årsaker:
1. Hoveddelen av den fysisk høydeviktige globale topografien var
   begrenset til seks hovedmassiver og atten oppførte geologiske
   provinser. Resten av fastlandet ble generert med lave
   grunnverdier og relativt svak støy, hovedsakelig på lokal skala.
2. Den skjematiske globusen brukte `SphereGeometry(3,128,96)`,
   som undersampler terrengdetaljer ved klodevisning.

Dette er **terrenggenerator- og LOD-problemer**, ikke bare spørsmål
om mer grafisk kontrast. Løsningen ble derfor fysisk generering først,
med hydrologisk kildekontroll som separat følgetrinn.

## Gjennomført – TerrainGenerator

- Ny `distributed-landforms-p154.mjs`: deterministisk global
  fysisk geologisk relieff på **alle tørre kontinentale områder**,
  ikke begrenset til navngitte fjellprovinser.
- Åtte sammenkoblede geografiske lengdeskalaer med omtrentlige
  bølgelengder **2859, 1213, 539, 259, 99, 42, 17 og 8 km**.
- Høydemodellens kombinerte komponenter: brede kontinentale
  oppsvulminger, høyland, platåer, folder, forgreninger, forsenkninger
  og bølgete åsterreng. Ingen tilfeldige hydrologiske elvedaler
  eller usammenhengende kanalgraving legges til.
- `preErosionTerrainSample()` og `terrainSample()` deler
  fremdeles nøyaktig samme fysiske grunngeologi. Dermed blir
  de nye terrenghøydene også inngangsdata til **Hydrology**,
  fysisk lokalt terrengnett og **spillkollisjon**.
- Bevarte eksakte rammebetingelser: verdensfrø **206414**,
  planetradius **6 371 000 m**, havnivå **0,00 m**,
  tørt land > 0, maksimal teoretisk terrengkote **9000 m**,
  hovedmassiver, sidefjell, Everest-klasse, polarområder,
  global grensekontinuitet og kamerafysikk.
- Fjellmasken trapper ned generisk geologisk tillegg på toppen av
  kraftige massiver, slik at verdens høyeste topp ikke blir overskrevet.
  Landskapsdeformasjonen fader mot kystlinjen uten å lage kunstige
  sjøhull. Vegetasjonsfarge alene teller ikke som generert terreng.
- Globusens desktop-geometri økt til **192×144 segmenter**
  (tidligere 128×96); på smal skjerm/pekeenhet beholdes
  den lettere mobilgeometrien. Globe-radial forstørrelse
  er fortsatt en **ren visuell skala**, ikke endret fysisk størrelse.
- Rettet tidligere misvisende kommentar om støybølgelengde:
  fysisk karakteristisk bølgelengde er omtrent `2πR/frequency`,
  ikke `R/frequency`.
- `global-terrain-coverage-p154.mjs` måler **reell**
  dekning av fysisk terreng utenfor navngitte fjellmassiver
  med lik-areal Fibonacci-prøver. Globale topper alene kan
  dermed ikke skjule store tomme landmasser.

### Faktisk målt dekning (2700 lik-arealpunkter)

- **1129 landpunkter**, hvorav **986 punkter utenfor
  eksisterende fjellmassivmasker** (`mountainUplift < 200m`).
- **96,96 %** av landpunktene utenfor massifmasken har
  betydelig distribuert fysisk geologi (`> 15m` tillegg).
- **75,05 %** har **> 200m** distribuert regionalt fysisk relieff.
- Høydeforskjellen fra P10 til P90 for land utenfor massiver
  er **758,74 m**. Dette målet er på tvers av prøvetatte
  geografiske områder, ikke fall over én enkelt dal.
- Testdata er basert på faktiske `terrainSample()` høyder,
  ikke en dekorativ normalmap, tekstur eller fargevariasjon.
- Det er fortsatt ønskelig med naturlig flate flomsletter,
  platåtopper og bassenger der terrenggeologien tilsier det.
  «All land har terreng» betyr ikke at alt land er bratt.

## Gjennomført – Global hydrologisk kildeeierskap

- Ny `runoff-ownership-p154.mjs`: 12 måneders proveniensregnskap
  for H.5.1 kontinental vannføring gjennom eksisterende
  `planetary-boundary-gates-p153.mjs`.
- Sikre eksterne kildeceller skiller seg fra usikre celler som
  kan geografisk overlappe 256km lokalregionen. En konservativ
  områdevakt er definert med 256km-rektangelets halvdia­gonal
  pluss minst **1,30 × grov 313km nodeseparasjon**.
- Langt oppstrøms H.5.1-Q rutes gjennom **samme globale
  receiver-DAG**, men markeres som konsumert ved sitt
  **første inngangskryss**. En bølgende grov elvebane
  kan derfor ikke importere samme kildevann flere ganger.
- Månedsregnskapet deler hver mottatt global Q i
  **førstegangs ekstern proveniens** og **tilbakeholdt/
  mulig overlappende vannføring**, inklusive faktiske
  landmatchende og uavklarte porter.
- Verdier bevares som **diagnostiske estimater** fordi
  grov klimacelles arealavgrensing og faktisk 2km/250m
  nedstrøms mottakerplassering ennå ikke er bevist.
  `globalRunoffInjectedIntoRegionalModel=false`.
- P1.5.4 er derfor **ikke ferdig fullstendig konservativ
  fysisk nedskalering**, men implementerer den nødvendige
  verifiserbare regnskapssperren før vannmengder kan injiseres.
  Den eksisterende 256→128→32 km regionale hydrologien
  beregnes fortsatt uendret som egen konservativ test.

## ADM og testbetjening

**Spillstasjon → Reise:**
- «⛰ P1.5.4 · Kontroller terrengdekning»
  gir prosent fysisk høydevariasjon utenfor fjellprovinsene,
  høydefordeling og reell geografisk dekning.
- «🌐 P1.5.4 · Test hydrologiske kilder»
  viser global førsteinnløpsproveniens og antallet
  usikre/overlappende grovklimaceller.
- «💧 P1.5.4 · Vått referansefelt»
  kontrollerer den eksisterende 256→128→32km modellen.
- «🌐 P1.5.4 · Globalt innløpsreferansefelt»
  undersøker faktisk global H.5.1 Q ved
  deterministisk planetær node **2939** (erstatter
  P1.5.3s node 2537, fordi terrenggeologi endrer
  nedstrøms retning; eksisterende verdenfrø bevares).

## Sikkerhetskrav og gjenstående arbeid

**Fysisk høydefelt er nå forbedret globalt.**
**Hydrologisk ErosionGenerator er fortsatt kun numerisk.**
Ingen permanent erosjonsgraving, sedimentavsetning,
ferskvannsmesh eller fysisk overføring av usikker global
Q er aktivert. Fysisk terreng og hydrologiens
innløpsruting hentes fra samme pre-erosion felt.
Neste nødvendige arbeid er fysisk geodetisk
region-til-region-portkobling på 2km/250m og
verifisert grov-/finareal-eierskap før permanent
global kanalutskjæring kan aktiveres.

## Verifikasjon

- T154 (5 tester): global distribusjon, fysisk høyde,
  land-/havklassifisering, pole- og kubegrensekontinuitet.
- TC154 (2 tester): lik-areal fysisk landrelieff og
  deterministisk global dekning.
- O154 (5 tester): 12 månedsbudsjetter, unik innstrømningsproveniens,
  poler/kontinenter, ingen dobbeltimport.
- Faktisk Playwright/Three.js/WebGL/Worker i P1.5.4:
  **PASS** for globalt innløpsreferansefelt (node 2939).
  Modellmåned 6 global innstrømning
  **283 041 789 151,836 m³**, **5** grov H.5.1
  innløpskanter og **5** matchede 2km kandidatporter.
  Dette er **ikke injisert Q i lokal 2km hydrologi**.
- Samtidig 256→128km regionalt prøvefelt med
  **99** landporter og månedlig overføring
  **313 240 695,2475 m³**, lokal 32km-tilførsel
  **70 161 035,97 m³**. Ingen volumforveksling.
- Numerisk ErosionGenerator beregnet **2678**
  receiverstyrte kandidatkanaler og maks **30,75m**
  foreslått lokal nedskjæring; INGEN fysisk graving.
- Nettlesertesten bekreftet fysisk
  geologisk dekning **96,96%**, større relieff **75,05%**
  og globalt P10-P90 spredning **758,74m**.
- Full Node-/ADM-regresjon og WPF live klikk
  oppdateres nedenfor ved faktisk kontroll.

## Endelig regresjon og Windows ADM-verifikasjon

- **201 av 201 Node-regresjonstester bestått** (35 testfiler).
  Inklusive eksisterende fjelltopp-test ved Everest-klasse:
  høyden er *ikke* klippet kunstig mot maksgrensen 9000m.
- Terrengdekning (2700 lik-areal prøvepunkter):
  1129 land; 986 utenfor fjellmaske;
  **96,9574 % fysisk geologisk dekning**,
  **75,0507 % betydelig distribuert relieff**,
  **758,7394 m** P10–P90 landhøydeforskjell utenfor massiver.
- Faktisk Playwright/WebGL/ES Worker:
  **P1.5.4 GLOBAL RELIEF + SOURCE OWNERSHIP WORKER PASS**.
  Med endret fysiske høydefelt: **5** H.5.1 globale
  inngangskanter til innløpsreferanse 2939,
  **5** geodetisk matchede 2km-kandidatporter,
  **283 041 789 151,836 m³** grov modellert Q (måned 6).
  Denne mengden er **ikke injisert** til regional modell;
  **99** regionale parent/child porter og
  **313 240 695,2475 m³** regional 256→128km Q er egne data.
- **2678** lokale erosjonskandidater med foreslått maks
  **30,75m** nedskjæring, uten fysiske terrenginngrep.
- ADM/.NET Release-build: **0 feil, 0 kompilatoradvarsler**.
  Catalog-smoke: **14 systemer, 0 feil, 25 deklarasjonsadvarsler,
  0 uregistrerte JS-moduler**.
- Publisert og oppstartet faktisk `publish/AFTERFALL.Manager.exe`
  på P1.5.4. Windows UI Automation brukte
  **Spillstasjon → Reise → «P1.5.4 · Kontroller terrengdekning»**.
  ADM viste *97,0 %* geologisk terrengdekning (avrundet)
  og *75,1 %* betydelig regionalt relieff.
- Samme WPF/UIAutomation trykket
  **«P1.5.4 · Globalt innløpsreferansefelt»**
  og leste faktisk innebygd WebView2/Worker-resultat:
  **2596** sikkert eksterne H.5.1 landkilder og
  **9** celler innen mulig kildeoverlapp;
  **5** globale innløpskanter og **1** ut,
  **5** matchende 2km porter, **0** uten landmatch;
  96 planetariske kontrollregioner,
  496 globale regionreceiver-lenker,
  129 Cube-Sphere flatekryssinger;
  99 regionale tilførselsporter og 2678
  regionale erosjonskandidater.
- WPF viste eksplisitt:
  **«Ingen Q-import før fysisk 2km-port er validert.»**
  og **«Ingen permanent hydrologisk graving.»**
- **P1.5.4 WPF/WEBVIEW2 PHYSICAL RELIEF + Q SOURCE AUDIT PASS**.

**Konklusjon:** P1.5.4 forbedrer den faktiske globale landgeologien
og etablerer et verifiserbart første-forbruksregnskap for globale
oppstrøms vannkilder. Den løser IKKE full fysisk global
konservativ nedskalering til 250m eller ferdig sediment-/erosjonssystem.
Dette er klart adskilte framtidige utviklingsoppgaver.
