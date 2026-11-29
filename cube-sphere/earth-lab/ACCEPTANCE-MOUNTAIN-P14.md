# AFTERFALL – P1.4 Global Relief Distribution & Natural First-Person Perspective

Dato: 29. november 2026  
Spillgren: `feature/mountain-p14-global-provinces-camera`  
ADM-gren: `feature/adm-mountain-p14-global-camera`  
Basert på P1.3.1 (`975a381`).

## Beslutning fra bruker

Brukeren valgte P1.4: fjellkjeder, store dalformer og svært bratte terrengvegger skal finnes på **global skala**, ikke bare rundt én testposisjon. Brukeren rapporterte samtidig et overdrevent «fish eye»-perspektiv i førsteperson og ba om et utsnitt som fremstår mer som normalt menneskelig perspektiv.

### Kamera – korrigert, uten effekter på terrenggeometri

- Tidligere førstepersonskamera hadde **75° vertikalt FOV** med et omtrent 107° horisontalt perspektiv ved 16:9. Denne brede rektilineære projeksjonen ga kraftig perspektivforstørrelse langs skjermkanten og opplevdes som «fish eye».
- Nytt standardperspektiv: **55° vertikalt FOV**, omtrent **85,5° horisontalt ved 16:9**. Kameraet benytter fortsatt standard rectilinear Three.js PerspectiveCamera, **ikke** faktisk fisheye-projeksjon eller linseforvrengningsshader.
- Valgfri vertikal FOV **45–68°** i HTML og via API `setFirstPersonFieldOfView(degrees)`. ADM viser egen justeringsslider.
- Bildeutsnittet beregnes ut fra virkelig viewport-aspektforhold, inkludert høyformat/mobil. Ingen endring av spillerens fysikk, kurvatur, gravitasjon, kollisjon eller perspektiv i globusmodus.
- Teknisk presisering: Et menneskeøye har perifert syn langt utover 55°; en vanlig monitor gjengir et begrenset og betraktningsavstandsavhengig utsnitt. 55° er derfor et **praktisk kameraperspektiv**, ikke en vitenskapelig modell av hele synsfeltet.

### Global terrenggeometri – implementert P1.4

- `global-relief-provinces.mjs` legger til **18 deterministiske geologiske provinser**, **6 i hver av de 3 fiktive kontinentale hovedregionene**, med forskjellig retning, bredde, lengde og geologisk uttrykk. De opprinnelige **6 hovedmassivene** og **17 sidekjedene** bevares.
- Høydefeltene er geodetiske Earth-space-funksjoner (radius 6 371 km, frø 206414), uten lokale chunkfrø, sømbrudd eller separate dekorative fjellmesher.
- Hver provins har hovedkjede, varierbare sekundærrygger, terrengforsenkninger og smale forkastningsskråninger. Den høyeste av provinsenes og hovedmassivenes fysiske bidrag brukes, så store høyder ikke stables kunstig. Underliggende landmaske og havnivå forblir styrende.
- Terreng, klima, globus, lokale mesh og kollisjon bruker fortsatt samme `terrainSample`-høyder. Alt tørt land er over kote 0, makshøyde **9 000 moh.** (Everest-referanse **8 848,86 m**).
- Global diagnostikk: `getGlobalReliefDiagnostics()`, `getGlobalProvinceView(index)`, `travelToNextGlobalProvince()`. Reisevalget finner en **reell lokal utsiktsposisjon** med relativt lav helning og peker kameraet mot den geologiske provinsen.
- Modellens globalutbredelse måles med equal-area sfæriske prøver, og er ikke et ensartet støyfilter over alle verdensdeler. Fiktive geologiske modeller, ikke en kopi av Jordens faktiske fjellkjeder.

### Kvantitativ global test

- Deterministisk likarealutvalg med **8 192 planetpunkter**, hvorav **3 434 var land**:
  - **188 landprøver (5,47 %)** lå i regioner med mer enn 350 m fysisk provinsheving.
  - Berørte prøver pr. kontinental region: **58 (C0)**, **62 (C1)**, **68 (C2)**.
  - **145 landprøver (4,22 %)** oversteg 1 800 moh.
- Samtlige 18 provinsesentra var på land, med fysisk oppheving på >700 m. Utvalgte regionale transekter innenfor 200 km hadde terrengvariasjon over 1 000 m.
- Ingen forhåndsbestemt politisk landinndeling, byer eller virkelig Himalaya-geografi er konstruert. Distribusjonene er fiksjonelle og foreløpige; de beskriver ikke full jordskorpe-/platetektonikk.

### Begrensninger

- Formene er **tektoniske høydefeltvariasjoner**, ikke ferdige vann- eller breutskårne daler. Fysisk `ErosionGenerator` er fortsatt en kontrakt/pass-through. `RiverGenerator` er foreløpig diagnostisk.
- Det finnes ikke faktiske overheng eller huler i høydefeltet; svært bratte vegger kan være ikke-gåbare.
- Høyde alene gir ikke full Himalaya-fotorealisme: isbreer, permanent snøgeometri, vegetasjon og naturlige steinmaterialer mangler.
- På iPhone er ytelsen ved 38 km fjernvisning ennå ikke målt. Dette skal måles før produksjonsintegrering.
- Ikke merge til hovedgren før visuell godkjenning og regresjonstest.

### Status for pipeline

`TerrainGenerator [P1.4 fysisk]` → `ErosionGenerator [ikke fysisk]` → `RiverGenerator [diagnostisk]` → `ClimateGenerator [foreløpig]` → `BiomeGenerator [foreløpig]` → `VegetationGenerator [ikke implementert]`.

Dette er et globalt terrenggrunnlag, ikke en påstand om at det ferdige økosystemet eller all hydrologi er ferdigstilt.

## Utført P1.4-verifikasjon

- Fysisk global sonering: alle 18 provinsesentra ligger på tørt land, med merkbar høydevariasjon, og 8 192 likarealfordelte planetprøver dekker alle tre kontinenter.
- Tydelige bratte skråninger på **hver av de tre kontinentale regionene** ble målt fysisk over 250 m prøvelengde (maksimal lokal høydegradient i utvalgte transekter): **C0 ca. 2,85**, **C1 ca. 2,83**, **C2 ca. 3,12** meter vertikalt per meter horisontalt. Dette er mer enn 100 % helning, men ikke geometrier med overheng.
- Førstepersonkamera: Playwright/WebGL bekreftet 55° vertikalt, **85,57° horisontalt ved 1600×900**, og justerbarhet til 60° og tilbake til 55° uten JavaScript-feil.
- Faktisk dynamisk navigasjon mellom geologiske provinser: P1.4-testen reiste til C0-P2, ca. **2 910 moh.**, med et markant fjellparti ca. 5,0 km unna, og fullførte lokal streaming (292 aktive tiles). Kollisjonskontroll mot analytisk høyde avvek mindre enn 3 m.
- Sømtilpasning fra P1.3.1 videreført: 1 204 sydde celler i den automatiske prøven, ingen visuelle mørke terrengskjørt.
- Skjermbilde `diagnostic-output/mountain-p14-province-natural-camera.png` viser nå en tydelig fysisk klippevegg. Veggen har fortsatt **synlig repetitiv triangulering/striping** ved klippefoten og en forholdsvis uniform fargeflate; det er **ikke** et ferdig naturtro Himalaya-miljø.
- Kritisk skille: Vi har etablert flere **globale tektoniske provinser** og fysiske skråninger. Reell vann-/breformet dalerosjon, langsiktig geologisk sedimenttransport, dynamiske skyer, isbreer og vegetasjon krever egne senere trinn.

- Full Node-regresjon etter endelig P1.4-kildeendring: **156 av 156 tester bestått**, 27 testfiler, null feil. Egen WebGL P1.4-smoke bestått, null JavaScript-konsollfeil. ADM .NET-bygg og prosjektkatalog-smoke bestått (0 katalogfeil, 14 tidligere kjente avhengighetsadvarsler).

## Integrasjon verifisert direkte i publisert ADM

- Windows/WPF-versjonen av ADM ble publisert på nytt og startet som responsiv prosess (PID 30332).
- Windows UI Automation valgte **Spillstasjon → Reise** og identifiserte den faktiske **«P1.4 · Neste fjellprovins»**-knappen.
- Den faktiske **FOV-slideren** hadde 55° som standard. Den ble testet ved **60°**, og WPF viste **«Vertikal synsvinkel: 60° · normalperspektiv»**. Til slutt ble den tilbakestilt til **55°**.
- Trykk på den nye provinsknappen gjennom WPF/WebView2 førte til **«Fjellutsikt lastet – C0-P2»** med bekreftet fysisk fjellrygg **3 694 moh.**, høydeforskjell **784 m** og avstand **5,0 km**.
- ADM beholdt P1.3.1 LOD-kanttilpasning (1 204 celler og 1 280 ekstra punkter) og åpnet testgrenen `feature/mountain-p14-global-provinces-camera`.
- Automatisk validering gir ikke en fullstendig akseptanse av sluttbildet: visuelt sees bratte klipper, men også **repeterende kantfacetter** nederst på enkelte steile vegger. Dette skal prioriteres i en påfølgende render-/materialversjon, ikke skjules med falske terrengmesher.
