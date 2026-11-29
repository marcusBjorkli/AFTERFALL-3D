# AFTERFALL P1.4.1 — Forbedret klippegeometri og fjelloverflater

Dato: 29. november 2026  
Spillgren: `feature/mountain-p141-cliff-surfaces`  
ADM-gren: `feature/adm-mountain-p141-cliff-surfaces`  
Oppgave: bruker valgte alternativ 1 etter P1.4. Skjermbilde av P1.4 ved C0-P2 viste bred, tilnærmet sammenhengende klippevegg med gjentakende trekant-/tannformer langs skrentfoten.

## Årsaksanalyse

- Ujevnt samplet skrent i en grov quadtree-tile genererte lineære trianguleringer gjennom en smal 790 m høydeovergang. Fra et nært førstepersonsperspektiv ble trekantenes bunnlinje til repeterende «tenner».
- P1.4 brukte 16/32 segmenter på mange fjern-LOD flater og `computeVertexNormals()` som avhenger av polygoninndeling og tile-kant. Normalskifte kunne forsterke den geometriske rytmen.
- Fargeavledning ble styrt både av høyde og mesh-deriverte normaler; eksponert berg ble derfor ofte underrepresentert lavere i fjellterreng.
- Dette var et kombinert **terrengprofil-, meshoppløsnings- og lys/materialproblem**; det kunne ikke korrigeres ved bare å legge et annet bilde over klippen.

## Implementert

1. **Fysisk profil:** Fjellprovinser får en litt bredere, lavfrekvent geodetisk forvridd overgang over forkastningsskråningen. Dette bevarer reelle bratte høydeforskjeller, men reduserer nesten-vertikale spisser som var undersamplet av mesh-rutenettet.
2. **Målt lokal relief:** `cliffTileMetrics` bruker høydene fra den samme terrengmodellen. Maksimal helning, terrengspenn og lokal kurvatur brukes for å klassifisere visualiseringsbehov.
3. **Adaptiv LOD:** `refinedCliffSegments` velger 8/16/32/64 segmenter ut fra faktisk målt høydeforskjell. Kun særlig bratte, synlig nære felter får 64-segmentsrutenett; fjerne felt prioriterer færre triangler. De eldre P1.3.1-sømplanene gjenbrukes med nøyaktig delte geografiske kantpunkter.
4. **Fysiske klippenormaler:** På et begrenset antall bratte nær-/mellomdistanseflater beregnes en deterministisk enhetsnormal fra felles terrenghøyder med fast 48 m derivatsteg. Dette er kun lyssetting, ikke ekstra kollisjonsgeometri.
5. **Bergfarge:** Mer eksponert stein bestemmes av fysisk helning, ikke vilkårlig høydefarge; svakt koordinatforankret støymønster gir små fargenyanser. Snø/isdemping følger høyde og helning. Temperatur- og nedbørsoverlegg beskyttes mot steinfarging.
6. **Fysikk og klima:** All nærkollisjon beholder nøyaktig de samme fysiske 64 m chunkene og åtte segmentene; 6 hovedmassiver, 17 sidekjeder, 18 geologiske provinser, frø 206414, radius 6371 km, havnivå 0, genereringspipeline og førstepersonskamera 55° beholdes.
7. **Diagnostikk:** Nytt `getCliffSurfaceStatus()` viser faktisk antall detaljerte tiles, normalberegnede tiles og samlet vertexantall. ADM Reise-fanen viser disse dataene uten å kopiere generatorlogikk.

## Kvalitetsvurdering

**Før:** `diagnostic-output/mountain-p14-province-natural-camera.png`. Brå, regelmessige lange tannmønstre i klippefoten.

**Etter:** `diagnostic-output/mountain-p141-cliff-surface.png`. Den fysiske klippeskråningen fremstår mykere, kanttannene er mye mindre og lokalt fordeling av rock/biom gir tydeligere skille. I enkelte betraktningsvinkler finnes fortsatt **svak, finkornet striping** langs en lang, forholdsvis uniform forkastningsskråning.

**Begrensning:** Dette er fremdeles et kontinuerlig *heightfield* uten overheng, naturlige steinsprekker, sediment, isbreer, fjellskog eller glidende erodert dalbunn. Den medfølgende Himalaya-illustrasjonen er fortsatt en kvalitetsreferanse, ikke nådd bildekvalitet. Terrengprofilendringen kan flytte enkelte høydekoter noe, men samme frø og land/havmaske bevares.

## Kontroll og akseptansekriterier

- `cliff-surface-refinement.test.mjs` verifiserer flat vs skrent, segmentvalg 8/16/32/64, deterministiske 3D-normaler på nabotiles, frakobling av høydekote fra terrenghelning og typekontroll.
- Eksisterende Cube-Sphere-, LOD-kantsøm-, hydrologi-, klimaprofil- og fjelltester skal fortsatt passere.
- WebGL/Playwright på SwiftShader verifiserer fysisk C0-P2 fjellreise, 55° normalt perspektiv, fysikk/kollisjon, ingen JavaScript-konsollfeil, ingen mørke skjørt og faktisk forekomst av adaptiv detaljering.
- I en fullført nettleserprøve etter LOD-prioritering: **292 aktive tiles**, **38 med ekstra tessellering**, **31 med fysisk normalberegning**, **2 226 tilpassede LOD-celler**, og maksimal målt prøveskråning **2,01 m/m** ved scenen.
- Separate kontinentale gradientkontroller (250 m): **C0 2,02**, **C1 2,40**, **C2 2,61 m/m**. Bratte fjell er fysisk tilstede over hele den tredelte planetprototypen.
- Viktig: denne headless-testen representerer ikke iPhone-ytelse. Hverken fotorealisme eller mobiloptimalisering markeres godkjent før separat test.

## Automatisert teststatus 29.11.2026

- P1.4.1 full regresjon: **161 av 161 Node-tester bestått** (28 testfiler, ingen feil).
- P1.4.1 Three.js/Playwright faktisk WebGL-test: **bestått**, 55° vertikal synsvinkel bevart, C0-P2 korrekt reise, fysisk kollisjon innen 3 m, 0 JavaScript-feil.
- Gjennomført render-test med prioritert terrengdetaljering: 292 aktive tiles, **38** oppgradert LOD og **31** med analytiske normaler; **2 226** sømtilpassede celler, ingen kunstige mørke skjørt.
- Headless SwiftShader-test med samme 1600×900 scene gjennomført på ca. 49 sekunder. Denne målingen sier **ikke** noe om faktisk iPhone-ytelse.
- ADM .NET Release-build: **0 feil, 0 kompilatoradvarsler**. ADM-katalogkontroll: **13 systemer, 0 feil, 14 allerede eksisterende udeklarerte avhengighetsadvarsler, 0 uregistrerte JS-filer**.
- Visuell kvalitetsvurdering etter siste test: De store repeterende trekantformene fra P1.4 er tydelig redusert, men mindre repetitive farge-/skyggepartier og forholdsvis ensfarget berg er fortsatt synlig. **Ikke endelig visuell godkjenning.**

## Direkte verifisert i publisert ADM (WPF/WebView2)

- ADM er publisert til den eksisterende `publish`-installasjonen og startet som responsiv Windows-prosess.
- Windows UI Automation valgte **Spillstasjon → Reise**, fant justerbart førstepersonskamera og bekreftet standardinnstilling **55°**.
- **«P1.4 · Neste fjellprovins»** ble trykket gjennom WPF og førte til faktisk lokal reisefunksjon på `feature/mountain-p141-cliff-surfaces`.
- ADM bekreftet **«Fjellutsikt lastet – C0-P2»**, faktisk rygg **3 694 moh.**, høydeforskjell **784 m**, og synlig rygg **5,0 km** unna.
- ADM viste de nye faktiske P1.4.1-metrikkene: **38 terrengfelt med ekstra oppløsning**, **31 felt med fysiske klippenormaler**, **2 226 sømtilpassede celler**, **2 656 ekstra sømvertikser**, ingen mørke skjørt.
- P1.4.1 er verifisert i lokal isolert testgren og **ikke flettet inn i `main`**. Mobilytelse må kontrolleres særskilt.
