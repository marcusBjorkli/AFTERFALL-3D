# AFTERFALL P1.5.2 — Hydrologisk sammenkobling 256→128→32 km

**Utviklingsdato:** 29. november 2026  
**Spillgren:** `feature/erosion-p152-hierarchical-boundary-handoff`  
**ADM-gren:** `feature/adm-erosion-p152-handoff-audit`  
**Basert på:** `P1.5.1` (`55d8f24`).

## Oppdrag

Brukeren valgte P1.5.2 Global–Regional Hydrology Integration med den
tidligere fastsatte forutsetningen at erosjons- og elvemodellene skal dele
samme fysisk meningsfulle hydrologiske grafer. Det er ikke akseptabelt å
late som om H.5.1-grafen (ca. 313 km) gir presise 250 m kanalposisjoner.

## Implementert

```
Pre-erosjon Cube-Sphere-terrenget (uendret; seed 206414)
    ├─ H.5.1: 6-sidig planet-DAG og 96 audit-regioner
    │    → 12 månedsbalanser, elver til hav; ~313km skala
    │    → IKKE påført konkret lokal portdistribusjon
    └─ P1.5.2: deterministisk geodetisk regionnesting
         256km / 2km felles parent-DAG  [Ytre periferi fortsatt ÅPEN]
                  ↓ D8 receiver-krysninger, eksakt Q per 12 mnd
         128km / 1km felles hydrologisk portregister
                  ↓ kanoniske ID-er og geodetiske koordinater
         4 × 64km H.5.2.1, samme 128km mottakergraf
                  ↓ conservation av Q og regionale volumledger
         32km / 250m felles barnemodell / innløpsporter
                  ↓ samme Q i erosjonspilotens incisions
         ErosionGenerator P1.5.2 [KUN NUMERISK, IKKE GRAVD INN]
```

### Detaljer

- `global-regional-hydrology-p152.mjs` etablerer to faktiske,
  **overlappende og geodetisk samsvarende** DEM-er over 128km:
  ytre 256/2km modellens **128/1km child** og indre 128/1km H.5.2.1 parent.
- Hver hydrologisk innløpsport identifiseres med **eksakt grid node-ID**,
  lokal x/z, global 3D-retning, terrengkote og månedlig vannføring.
  Doble IDs og ugyldige portkoordinater avvises. Inngående 128km
  porter **må** ha en fysisk downstream-receiver innenfor parent.
- `multiscale-hydrology-h52.mjs` mottar nå
  `externalParentGateFlows` og legger disse til som **ekstern kilde
  én gang**. Denne transporteres langs samme `downstream`-graf
  både til 32km-barnet og mellom fire 64km-regioner. Månedsregnskapet
  skiller nedbørfeltets egne kilder fra ytre innstrømning.
- `interregional-hydrology-h521.mjs` reviderer det sammenkoblede
  128km vannbudsjettet: lokal avrenning + overført vann fra ytre 256km
  + innstrømning mellom 64km regioner = utstrømning + hav/grenseutløp.
- `watershed-supercluster.mjs` er korrigert: kvadratur for **tørt
  land** utelater nå havnoder. Tidligere inkluderte klustervarealene
  sjøceller i regnskapet, som var et skjult problem i store
  kystkryssende regioner.
- ErosionGenerator bruker oppdatert H.5.2.1/250m Q for sine
  regionale foreslåtte kanalnedskjæringer og proxytransport av sediment.
  Den **avviser** fremdeles uverifiserte regionale/planetære regnskap.
- `erosion-p15.worker.mjs` bygger nå 256→128→32km-hierarkiet
  uavhengig av Three.js-tråden. Spilleren kan beregne ved egen posisjon
  eller bruke **vått referansefelt** (global node 2973 i verdenfrø 206414).
- ADM viser to knapper og status for portantall, volumbudsjett og den
  **uavklarte ytre 256km-forsyningen**. 55° FPS, fjell, globale reiser,
  kollisjon, havnivå og polgeografi beholdes.

## Presisjon og begrensninger

**P1.5.2 gjør ikke den globale 313km H.5.1-grafen til et
hydrologisk korrekt 250m planetdekkende nett.** 256km ytre grense
er fortsatt en åpen rand der tilsig ikke er beregnet fra faktiske
naboregioner. Den ferdige globale fordelingsmodellen må mappe
vannføring til korrekte porter uten å fordele Q tilfeldig eller telle
nedbør to ganger. Erosjon må også respektere naturlige innsjøløp,
nedbørfelt, sedimentbalanse og fullstendig hydrologisk konsistens.

**Ingen permanent terrenggraving** er aktivert.
`applyErosionHeight` forblir pass-through, og den eksisterende
globalt geodetiske topografien og spillerens terrengkollisjon er uendret.

For å holde nettleseren responsiv bruker 3-tier-prøven identisk
grunnleggende klima (`orographic:false`) på alle tre nivåer.
Dette er en **foreløpig klimatisk parameterisering** og ikke ferdig
regnskygge/orografisk modell. Verdiene er modellert, ikke målt.

## Utførte tester

- Syntetisk regnfelt: eksakte månedlige inngangsvolum over 256→128km
  og videre til 32km, uten kunstige stopp ved felles grense.
- Tørt regnfelt: null tilført vann, null fiktive strømkilder.
- Faktisk frø 206414 og våt fysisk region (planetnode 2973):
  85 gyldige ytre geodetiske 128km innløpsporter; for sjette modellmåned
  **261 972 471,466 m³** fra ytre 256km til 128km.
  Årlig overføring **2 641 127 329,291 m³** (modellert).
  Relativt hierarkisk vannbudsjettavvik under **5 × 10⁻¹⁵**.
- WebGL/Playwright i vått referansefelt:
  **3 180** receiver-styrte kandidatkanaler, maksimal foreslått
  lokal erosjon **13,59 m**, sedimentproxy-budsjettfeil
  **3,43 × 10⁻¹⁶**.
- 96 planetære audit-regioner og 505 faktiske globalkanter fra H.5.1
  beholdes kun som overordnet **modellkontroll**, ikke som fiktiv
  lokal tilførsel.
- Ingen global terrengmesh-/kollisjonsendring, ingen JS-feil i
  WebGL-testen.
- Full Node-regresjon, ADM/.NET-build og Windows UI Automation
  skal dokumenteres nedenfor etter faktisk verifisering.

## Videre, før permanent global erosjon

P1.5.3: **Geodetisk naboregionoverføring over ytre 256km**,
mottaker/volumkonservering langs alle kanter og flatesømmer, med
konkret høydetilpasset grensekobling mellom H.5.1 og regionale
vannføringskilder. Deretter sedimenttransport, innsjøer, riktig
nedstrøms vannhøyde, erosjonsbalanse og fysisk mesh/kollisjon.

## Verifiseringsresultater (utført)

- **183/183 Node-tester bestått** ved full regresjonskjøring (31 testfiler).
  Testene inkluderer hydrologi H.5.1/H.5.2/H.5.2.1, kontinental
  routing, vegg-/LOD, fjell, elve-/klimasystemer, 6 flater,
  polar-/havnivå, nye geodetiske 128km-gater, 12 månedsbudsjetter
  og ekte fuktig referanseområde.
- WebGL/Playwright og ekte ES Module Worker:
  **P1.5.2 HIERARCHICAL HYDRO-EROSION WORKER PASS**. Våt region
  (planetnode 2973) leverte **85** landinnløp fra 256km til 128km.
  Modellmåned 6: **261 972 471,4660257 m³ ut**, 
  **261 972 471,46602568 m³ inn**, og
  **35 077 871,97139219 m³** videre fra 128km-kilden til 32km-barnet.
  Erosjonspiloten modellerte **3 180** mottakerstyrte strekninger,
  med maks foreslått lokal nedskjæring **13,59465 m**.
- Erosjons-sedimentregnskap: relativt volum-proxy-avvik
  **3,43 × 10⁻¹⁶**. Dette er **IKKE** ferdig sedimentdeponering.
- Global H.5.1-graf beholder 96 audit-regioner, 505 grenseoverganger
  og månedlig modellert Q, men den grovskala
  `waterFromGlobal313KmGraphInjected` er eksplisitt **false**.
- .NET ADM Release-kompilering: **0 feil, 0 kompilatoradvarsler**;
  prosjektkatalog-smoke **14 systemer, 0 feil, 22 erklærte
  avhengighetsadvarsler, 0 uregistrerte JS-skript**.

## Bekreftet i publisert Windows-ADM (WPF/WebView2)

- `AFTERFALL.Manager.exe` publisert og startet på nytt fra den egne
  P1.5.2 ADM-grenen, responsiv WPF-prosess.
- UI Automation fant **Spillstasjon → Reise →
  «P1.5.2 · Vått referansefelt»**, trykket selve knappen, og
  kontrollerte den ferdige innebygde WebView2-beregningen.
- WPF rapporterte **85 fysiske innløpsporter** fra 256 til 128km,
  maksimum relativt overføringsavvik **4,23 × 10⁻¹⁶**.
- Samme WPF viste **96 globale H.5.1 audit-regioner, 505 regionale lenker,
  131 koblinger over kube-flatesømmer**.
- Lokal 32km / 250m erosjonspilot i dette våte testfeltet modellerte
  **3 180 receiverstyrte kandidatkanaler**, med maksimum foreslått
  nedskjæring **13,6 m**.
- UI viste eksplisitt advarselen **«ytre 256km tilsig er ikke koblet
  til 313km globalgrafen. Ingen permanent graving.»**
- **P1.5.2 WPF/WEBVIEW2 WET REFERENCE PASS**.

Ingen kode er flettet inn i `main`. Denne P1.5.2-branch er isolert
inntil den geodetiske ytre-regionskoblingen og mobil-/ytelsestesting
er behandlet.
