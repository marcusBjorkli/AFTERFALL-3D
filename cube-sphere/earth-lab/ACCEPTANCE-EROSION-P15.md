# AFTERFALL P1.5.0 — ErosionGenerator: hydrology-first flow-guided regional pilot

Dato: 29. november 2026  
Arbeidsgren: `feature/erosion-p15-hydrology-foundation`  
ADM-gren: `feature/adm-erosion-p15-hydro-audit`  
Forrige stabile fysiske terreng: P1.4.1.

## Mål fra bruker

Brukeren valgte P1.5 ErosionGenerator, med et eksplisitt tillegg: erosjonsmodellen må være konstruert slik at senere hydrologi kan kobles inn. En modell som tilfeldig graver v-daler basert på terrengstøy, eller som genererer uavhengige elver uten felles dreneringsretning, vil derfor være feil arkitektur.

## Følge-riktig rekkefølge og avhengigheter

```
Immutable preErosionTerrainHeight(direction)  [P1.4.1, seed 206414]
        ↓
Hydrology H.5.1 (global coarse receiver; advisory, >300km cells)
        ↓
Hydrology H.5.2.1 (shared 128km parent, 32km/250m child D8)
  priority-flood, downstream DAG, monthly modeled discharge
  4x64km regional ownership with zero internal receiver seams
        ↓
ErosionGenerator P1.5.0
  runoff/upstream Q → slope → source/receiver bed elevation
  → channel incisions + sediment transport-proxy ledger
        ↓
REGIONAL NUMERICAL PREVIEW: pre/post numerical bed samples
        ↓
FUTURE: globally seamless terrain incision after reconciling
  128km outer inlets, lakes and conservative sediment deposition
        ↓
RiverGenerator → Climate → Biome → Vegetation
```

### Utviklet

1. **Immutable kildehøyde:** `earth-model.mjs` eksporterer nå `preErosionTerrainSample()` og `preErosionTerrainHeight()`. Det eksisterende globale `terrainSample()` evaluerer den samme grunnhøyden, og først deretter `applyErosionHeight`. Uten denne delingen ville framtidige terrenginngrep påvirke sin egen erosjonsstyrende D8-mottakergraf.
2. **Hydrologisk graf er fasit:** `buildFlowGuidedErosionField` konsumerer *hydrologiens eksisterende prioritet-flood DAG* (`downstream`, `visitOrder`, `spill`, `landAreaM2`, `elevation`). Den genererer ikke egen nedbørsretning, tilfeldig canyon-retning eller nye lokalt konstruerte elveløp.
3. **Samme Q som H.5.2.1:** `buildH521ErosionPilot` konverterer eksisterende sammenkoblede regionale 32km/250m child-graph og månedlig modellert vannføring, inkludert tilsig fra 128km parent-grafen. For modelltester uten Q tillates en eksplisitt proxy fra nedbørfeltareal (enheten markeres tydelig som proxy, ikke vannføring).
4. **Fysisk negativ høydeendring:** Modellens kanalnedskjæring er begrenset av hydrologisk nedbørfelt, lokal elvegradient, receiver-bed og maksimal nedskjæringskapasitet. Erosjonsprofilen samples som en glatt avstandsbasert endring rundt *eksisterende receiver-lenker*. Dette er faktisk foreslåtte meter fysisk nedskjæring, ikke en dekorativ tegnelinje.
5. **Innsjøvern:** Priority-flood-lake-celler, oppovergående spillveier og havceller grunnes ikke ut av en tilfeldig elveprofil. De krever senere vannstand/innsjøløp-validering.
6. **Sedimentregnskap:** Erodert volum estimeres som *proxy* fra dybde, kanalbredde og lengde, og all proxytransport regnskapsføres downstream til åpne regiongrenser og/eller havutløp. Modellen rapporterer budsjettavvik. Ingen virkelig sedimentdeponering/massebalanse på 3D-triangler ennå.
7. **Grensebeskyttelse:** Kandidatnedskjæring glattes til null på den åpne ytre 32km-randen. Dette hindrer skarpe testpatch-kanter, men **erstatter ikke** sammenhengende global hydrologi. Regionalt definerte kanaler kan fortsatt stoppe kunstig i preview.
8. **Egen worker:** `erosion-p15.worker.mjs` kjører det eksisterende H.5.2.1-vannføringssystemet og P1.5-erosjon utenfor WebGL-tråden. Worker beregner en numerisk pre/post 17-punkts tverrprofil, og returnerer gyldige resultat/feil til UI.
9. **ADM:** I Spillstasjon → Reise finnes «P1.5 · Beregn erosjon fra hydrologi». Den viser faktiske kandidatkorridorer, maks foreslått nedskjæring, sedimentbudsjett og at det fremdeles ikke er utført global terrenggraving.
10. **Pipeline-rapport:** ErosionGenerator er nå `regional-pilot`, ikke `contract-only` eller `global-ready`. `incisionImplemented=false` gjelder **globalt fysisk terreng**; `regionalIncisionPilotImplemented=true` for det isolerte numeriske prøvefeltet.

### Kritiske grenser (fremtidig P1.5.1)

- Den grove planet-grafens ca. 313 km celler er **ikke** de virkelige elvebredene. Bare 250 m barnet er egnet som en første lokal kanalstruktur. Endelig elvebredde, vannflatespeil og sedimentakkumulering krever nedskalering senere.
- H.5.2.1 lukker interne 64km-regiongrenser, men **ytre 128km innstrømning er ukjent**. Å skjære disse korridorene inn over hele planeten nå ville introdusere falske terminaler.
- Grensetransport av sediment kan regnskapsføres, men kan ikke deponeres naturtro uten en større, global sediment-/vannføringsmodell. Proxymassens likhet med utløpsmengden er *ikke* fysisk sedimentkonservering.
- Testverdien for avrenning er månedlig modellert H.5.2.1-vannføring, **ikke** målt elvevannføring. Klimamodellens forcing må fortsatt kalibreres videre.
- Globalt `applyErosionHeight` forblir pass-through. Spilleren, terrengkollisjon, globerendering, elvenett, havnivå, poler og fjelltinder er **ikke** endret av en aktiv regional prosess.
- Ingen framtidig globalt erosjonsfelt skal beregnes i et spillerdrevet lokalt chunk-system. Den autoritative modellen må avledes fra faste globale hydrologiske koordinater og lagres geodetisk, med deterministiske grenseoverføringer.

### Akseptansekriterier

- `erosion-generator.test.mjs`: primitiv hydrologi med D8-priority flood; receiver-retning, stadig fallende bednivå, topologisk sortering, regional numerisk kanalutskjæring, null-endring mot patchkant, havnivåbeskyttelse, Q-adapter, sedimentbudsjett og fravær av global mutasjon.
- `erosion-p15-browser-smoke.cjs`: faktisk nettleser / WebGL / Web Worker, H.5.2.1 månedlig Q, pre-erosjon terreng, numerisk tverrprofil og avviksrapport. Ingen innblanding i planetens fysiske render/kollisjon.
- Globale og regionale hydrologitester, Cube-Sphere-kontinuitet, fjell-LOD, polar-/klimaprofil, ADM-katalog og WPF-start må være uendret.

**Viktig:** P1.5.0 er en fungerende regional erosjonsberegner, men er *ikke* det samme som en ferdig fysisk erosjonsgenerator integrert over hele planeten.

## Verifiserte testresultater fra P1.5.0

- **170 av 170 Node-regresjonstester bestått** (29 testfiler), herunder hydraulisk prioritet-flood, generatorrekkefølge, havnivå, Cube-Sphere, fjellrendering, klima og hydrologi.
- **Faktisk Playwright / WebGL / ES module Worker bestått:** H.5.2.1 beregnet et 128 km parent-nedbørfelt og et felles 32 km / 250 m child-nett med den samme månedlige modellerte Q.
- I testområdet ved den eksisterende spillerposisjonen: **3 204 D8 receiverstyrte kanalstrekninger** med beregnet kandidaterosjon, maksimal nedskjæring **2,187 m**, relativt sediment-proxybudsjettavvik **1,07 × 10⁻¹⁵**.
- Prosessen er kun en modell: H.5.2.1-kilden har ikke målt Q, og begrensede månedlige vannmengder gir derfor beskjedne nedskjæringer. Vi har **ikke** økt parameteren kunstig for å få flere meter graving.
- **Globalt spillterreng ble ikke endret**; 6 371 km planet-radius, verdenfrø 206414, kontinental geografi, polarvisning, 55° FPS-kamera og eksisterende kollisjon forblir uendret.
- ADM .NET Release-build: **0 advarsler, 0 feil**. Katalogkontroll: **14 systemer, 0 feil, 17 registrerte avhengighetsadvarsler, 0 uregistrerte JS-filer**. WPF/WebView2-reise kontroll og live erosjonsstatus kontrolleres separat.

## Verifisert Windows ADM / WPF-operasjon

- ADM `publish/AFTERFALL.Manager.exe` er bygget og startet på nytt med P1.5-katalogen.
- UI Automation fant faktisk **Spillstasjon → Reise → «P1.5 · Beregn erosjon fra hydrologi»**, og trykket knappen i WPF. Den innebygde WebView2 kjørte arbeidet via separat ES Worker.
- Live status fra ADM: **«P1.5 · Hydrologisk pilot · 3 204 mottakerstyrte kanaler, maks 2,2 m nedskjæring. Kun beregningsforhåndsvisning – ikke global graving.»**
- Funksjonalitet er verifisert mot samme testregion som nettlesertesten. Dette er ikke en akseptanse av ferdig global erosjon.
