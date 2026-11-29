# AFTERFALL – P1.3: fjellrygger, tinder, dalformer og fjern-LOD

Dato: 29. november 2026  
Grunnlag: Brukerens to vedlegg: P1.2 med nærmest flat horisont ved ca. kote 1 211 m, og Himalaya-inspirert illustrasjon med dype daler, utfordrende klippevegger og flere horisontlag. Illustrasjonen er en **visuell referanse**, ikke et identisk terrengkart, og markerer ikke faktiske fysiske spillobjekter.

## Årsaksanalyse

Den tidligere P1.2-modellen hadde tilstrekkelig absolutthøyde (høyeste topp rundt Everest-referansen), men fotografisk sett manglet kontrast i den lokale terrengsiluetten:
- Store Gauss-profiler og begrenset lokal høydedetalj gav avrundede fjell.
- Distant 8192 m-tile ble rendret med kun 8 segmenter, noe som glattet ut smale rygger.
- Lokal rendringsradius var ca. 18 km, også for høyfjell med naturlig synsvidde mange titalls kilometer.
- FogExp2 hadde så høy tetthet at fjernterreng ble nesten helt oppløst i bakgrunnsfargen.
- Alpine biomer hadde forholdsvis ensartet farge og begrenset bergvegg-/snøkontrast.
- Reiser til selve Everest-klassen ga utsikter fra mer enn 7–8 km høyde; lokale flater fremsto ofte som høyfjellsplatå.

## Endring i TerrainGenerator-feltet

- P1.3 har et eget `ridge-valley-landforms.mjs` som knytter fysiske tektoniske høydeforskjeller til eksisterende primær- og sidefjellkjeder; samme geodetiske felt brukes av alle forbrukere.
- Høydene er deterministiske i ECEF-enhetsretning med fast frø 206414. Ingen lokale tiler/noisekart per chunk, ingen falske separate fjellmesher.
- Flere bølgelengder fra omlag 35 til 1,3 km former uregelmessige fjellrygger, sadler, foldesoner og fysiske topografiske søkk.
- Sparsomt aktiverte, glatte forkastningsskråninger danner brattere klippeformasjoner. I et deterministisk 250 m snitt i M0 ble en lokal stigning på 2,73 m per horisontal meter målt; dette er helning, ikke overheng.
- Kyst/havnivå, tørr landmaske og 9 000 m makshøyde beholdes. Den høyeste beregnede toppen er fortsatt knyttet til Everest-referansen 8 848,86 m, men nøyaktig maksimum varierer med terrengprøvetaking.

Dette er foreløpig **tektonisk topografi**, ikke fluvial erosjon. ErosionGenerator, hydrologiske elvebunner og breerosjon er fortsatt separate fremtidige oppgaver; ikke kall disse formene ferdige elvedaler.

## Render og spillstasjon

- Fjernavstand utvides til opptil 38 km etter spillerens terrenghøyde, i stedet for 18 km uansett forhold. Kameraets far-clip er 62 km.
- Fjerntopografi med høyder over 800 m får økt geometrisk LOD, opptil 24 segmenter per 8 192 m tile. Nærkollisjonen beholder samme fysiske høydekilde.
- Atmosfærisk tåketetthet reduseres for å gi synlig fjernhorisont; den skal fortsatt gradvis svekke kontrast med avstand.
- Vertex-normalenes faktiske helning får bergfarge på bratte fjellsider, mens høye slakere flater gis snø/iskontrast. Klima og årstid endrer palett, men ikke det fysiske terrenget.
- Ny kommando i ADM → Spillstasjon → Reise: **P1.3 · Reis til fjelldal**. Den velger en reell landposisjon med tolererbar lokal helning, synlig fysisk høyereliggende rygg i nærheten og retter kameraet etter faktisk geodetisk vektor.
- Tidligere globusreise, P1.2 toppfokus, testgren-isolasjon og hydrologiske arbeidsflyter beholdes.

## Validering, kjente begrensninger og videre arbeid

- Node-testene inkluderer høydefelt- og Cube-Sphere-kontinuitet, regresjon i hydrologi/klima, fysiske fjellskråninger, flerskala LOD og reell kollisjon.
- Browser-smoke kontrollerer ekte WebGL med real fysisk reise til utsikt, lokal tile-streaming og senterkollisjon i testverdenen. Testbilder lagres bare i `diagnostic-output/`.
- Illustrasjonen er **ikke oppnådd fullt**: ingen fysisk isbre, permanent snømasse, skog/vegetasjon, dynamiske skyer, foss, landsby eller bergmaterialer med naturtro albedo/normal-kart. P1.3 bygger terrenggeometri og en første visuell lesbarhet, ikke full naturgjengivelse.
- Single-heightfield kan lage bratte vegger, men ikke fysiske overheng/huler. Ekstrem slope kan være ikke-gåbar for spilleren; dette er ikke en kollisjonsfeil.
- Noen LOD-sømmer og små mørke piksler kan fremdeles forekomme. ADM/WPF live-vurdering og mobil/ytelse skal registreres separat før produksjonsgodkjenning.
- Dette er isolert utviklingsgren og **ikke merge til main**.

Pipeline: `TerrainGenerator → ErosionGenerator → RiverGenerator → ClimateGenerator → BiomeGenerator → VegetationGenerator`. P1.3 er et forberedende terrengsteg; ingen senere generator markeres ferdig uten implementering og validering.

## Resultat fra automatiserte kontroller

- **136 av 136 Node-tester bestått** (23 testfiler; ingen testfeil).
- **Nettleser/WebGL-P1.3 bestått**: virkelig reise til fjellutsikt, streaming av lokale terreng-tile, kollisjon mot faktisk geometrisk terreng, videre reise til rapportert referansepunkt.
- Automatisk P1.3-utsikt etter endelig topografijustering: utsiktskote **2 827,1 moh.**, berg-/ryggkote **3 888,8 moh.**, fysisk relieff **1 061,7 m**, geodetisk avstand **4,5 km**. Seks punkter langs siktruten viste ikke blokkert sikt (prøvet sikt, ikke kontinuerlig matematisk bevis).
- Referansepunktet fra brukerens første bilde (breddegrad **40,745°**, lengdegrad **4,824°**) fikk fysisk terrengkote **647,1 moh.** med den nye deterministiske topografien. Dette er forventet: P1.3 endrer selve høydefeltet, selv om frø og koordinater er bevart.
- Skjermbildeundersøkelse viser nå faktiske dype landskapsformer og en meget bratt, mørk terrengvegg ved referansepunktet. P1.2-visningens ensartede slette er ikke lenger representativ her.
- Det finnes fortsatt **små mørke punkter og streker i LOD-overganger**, og de større skråningsflatene mangler detaljert bergmateriale. Disse må ikke presenteres som ferdig Himalaya-kvalitet.
- Den lokale SwiftShader-testen hadde **292 aktive tiles** ved panoramaet. Mobil-/iPhone-ytelse og belastning er ikke verifisert; utvidet fjernrendering må profileres.
- ADM-kilde bygget uten .NET-advarsler og ADM-arkitektursmoke passerte. Katalogen meldte **14 udeklarerte avhengighetsadvarsler**, ingen katalogfeil og ingen uregistrerte kildemoduler.

## Faktisk ADM-publisering og betjening

- Den eksisterende Windows/WPF-installasjonen ble bygget/publisert og startet på nytt med P1.3-katalogen.
- Windows UI Automation fant **Reise → «P1.3 · Reis til fjelldal»** i den faktiske ADM-prosessen, trykket knappen og kontrollerte resultatet.
- Bekreftet i ADM: **«Fjellutsikt lastet – M0»**, **«Fjellrygg: 3 889 moh. · relieff: 1 062 m»** og **«Avstand: 4,5 km · utsiktspunkt: 2 827 moh.»**.
- Spillgrenen i ADM er **`feature/mountain-p13-ridges-valleys-lod`**. Ingen endring av `main` eller den eldre P1.2-grenen.
- Denne kontrollen bekrefter at knappen faktisk virker i WPF/WebView2, men erstatter ikke en menneskelig visuell vurdering av naturkvaliteten.
