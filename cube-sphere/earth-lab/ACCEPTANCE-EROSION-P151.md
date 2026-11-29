# AFTERFALL P1.5.1 – Global hydrologisk sammenkobling for erosjon

Dato: 29. november 2026
Spillgren: `feature/erosion-p151-global-catchment-coupling`
ADM-gren: `feature/adm-erosion-p151-global-audit`
Bygger på: `P1.5.0` på `feature/erosion-p15-hydrology-foundation`.

## Brukervalg
«1» = P1.5.1 – Global hydrologisk sammenkobling.
Erosjonsgeneratoren skal aldri forme sideelver eller daler uavhengig av faktiske
dreneringsretninger, eksisterende globalt vannbudsjett og sammenhengende
nedbørfelt. Vann må kunne fortsette gjennom geografiske regioner og
Cube-Sphere-flategrenser før permanent global erosjon tillates.

## Teknisk leveranse

**Globalt vannbudsjett, implementert:** `global-hydrology-coupling-p151.mjs`
legger en deterministisk geodetisk 6-flate / 96-regioners audit-partisjon
over den eksisterende H.5.1 planetariske grafen (Cube-Sphere 32 divisjoner,
nominelt ca. 313 km mellom noder). Samtlige hjørne-, kant- og polnoder
har felles kanonisk identitet og tilordnes nøyaktig én audit-region.
Ingen nye mottakere eller elveveier opprettes. Alle regionkryssinger er
de faktisk eksisterende `downstream[from] = to`-lenkene.

For hver av **12 måneder** oppsummeres:
- lokal avrenning i m³/s, fra eksisterende H.5.1 `monthlyLocalRunoffMm`;
- innstrømning til regionen langs kanoniske receiver-lenker;
- nedstrøms vannføring ut av regionen gjennom samme lenker;
- havutløp og eventuelle budsjettavvik;
- det eksisterende akkumulerte vannføringsfeltets samsvar med receiver-DAG,
  også gjennom poler, kube-kantknutepunkter og globale regiongrenser.

Regnskapsidentitet (per region og måned):
`lokal avrenning + innstrømning = utstrømning + havutløp`.

**Global erosjonskobling, implementert på kontrollnivå:** P1.5.1s
`buildH521ErosionPilot` får nå den faktiske verifiserte planet-koblingen,
bekrefter frø, antall sider, hydrologisk konsistens og rapporterer at
den lokale 250 m erosjonsmodellen bruker en globalt revidert nedbørfeltgrunnstruktur.
Arbeidsprosessen i `erosion-p15.worker.mjs` beregner H.5.1-globalbudsjettet
før den fortsetter H.5.2.1 med månedlig modellert Q og lokale kanalprofiler.

**ADM-integrasjon:** `Spillstasjon → Reise → P1.5.1 · Global hydrologi +
erosjon` gir rapport for antall globale audit-regioner, overføringer,
kubegrensekryssinger og havutløp samt regionale 250 m kandidater for erosjon.

## Eksplisitt, kritisk avgrensning

Det er avgjørende **ikke å kalle dette ferdig global erosjon**:
- Den globale mottakergrafen er på **omtrent 313 km celleskala**, ikke 250 m.
- De 96 globale regionene er regnskapsregioner og har ikke nødvendigvis
  samme grenser som spillets 128 km / 32 km hydrologiområder.
- Global vannmengde er modellert og regnskapsført over hele planeten,
  men **den romlige tilordningen av denne vannføringen til konkrete
  innløpspunkter på hvert 128 km-områdes ytterkant er ennå ikke løst**.
- Lokal 250 m erosjon forblir en matematisk forhåndsvisning som kan
  avsluttes på testområdets ytterkant. Det blir **ikke** lov å grave den
  rett inn i permanent terreng eller hevde at alle små bekker er løst.
- Innsjøer, elvebredder, elvesediment/deponering og fysisk erosjon over
  havnivåets kystgrense er fortsatt ikke fullt integrert.
- `applyErosionHeight` er fortsatt pass-through: planetfrø 206414,
  jordradius 6 371 km, fjelltopper, havnivå 0, poler, visuell kurvatur,
  55° FPS-kamera, lokal terrengkollisjon og eksisterende H.5.2.2-korridorer
  skal ikke endres.

## Videre arbeid – realistiske deltrinn

**P1.5.2 (anbefalt):** Hierarkisk kartlegging av 128 km foreldregrafers
ytterpunkter mot en faktisk sammenhengende høyere-oppløst global dreneringsmodell
med entydige kanoniske port-IDer og beviselig volumkonservering på tvers
av naboregioner. Først etter dette kan de lokale 250 m receiver-kanalene
kobles til riktig vannføring ved grensen.

**P1.5.3:** Hydrologisk konsistent erosjon med eksplisitte regionoverganger,
avsetninger, innsjø-/utløpsprofiler og sammenfall mellom synlig terreng,
spillfysikk og vannflate. Dette kan planlegges, men ikke påstås ferdig.

## Testkrav

- Opprettede globale receiver-lenker = 0.
- Intern globale audit-region-utløp = 0.
- Hvert av de 6 Cube-Sphere-ansiktene og alle 8 hjørner må bruke
  de samme nodene som H.5.1.
- Samtlige 12 månedsregnskap må avstemme internt og mot havet innen
  relativt avvik 1 × 10⁻⁹.
- Ingen nedbør må gi null innskutt vannføring, null regionkryssing med
  positiv Q og null havferskvann.
- Global Q må ikke brukes som en fiktiv 250 m segmentstrøm; hold dem atskilt
  helt til faktisk konservativ geodetisk downscaling foreligger.
- WebWorker/ADM må returnere en eksplisitt advarsel om 128 km-grensen.

## Testresultat P1.5.1

- **177/177 automatiserte Node-tester bestått** (30 testfiler), null regresjoner.
- `global-hydrology-coupling-p151.test.mjs`: 6 testgrupper for
  96 kanoniske regioner, 12 separate månedsbalanser, alle 6 sider, 8
  hjørner, poler, regionale krysninger, vannveier fram til havutløp,
  idempotente nedbørfelt og null-regn uten falske vannkilder.
- `erosion-generator.test.mjs`: 10 testgrupper for hydrologisk D8
  nedskjæring, volumregnskap, global pre-erosion høyde, grenseutløp,
  månedlig Q og eksplisitt avvisning av uvalidert globalt vannbudsjett.
- **Faktisk WebGL/Web Worker smoke bestått:** 96 globale regioner,
  **505 geografiske regionkryssende receiver-lenker**;
  maksimal regional relativ vannbalansefeil **2,75 × 10⁻¹⁶** for den
  valgte måneden, uten ugyldige interne hav- eller landeendepunkt.
- Den lokale H.5.2.1 250m erosjonspiloten beregnet samme **3 204**
  kanalstrekninger og maks **2,187 m** foreslått nedskjæring som i P1.5.0.
  Sedimentproxy avstemmer med relativt avvik **1,07 × 10⁻¹⁵**.
  Dette er ikke en økning i faktisk gravd terreng.
- ADM Release-build: 0 feil / 0 kompilatoradvarsler. ADM-katalogtest:
  14 registrerte systemer, 0 feil, 0 uregistrerte JS-filer,
  19 eksisterende deklarasjonsadvarsler.
- **Både P1.5.1 globalt månedsvannbudsjett og P1.5 lokal erosjonspilot
  er numeriske modeller.** Ingen endring av høyder, havnivå,
  spillerkollisjon eller hydrologiske vannmesher.

## Faktisk Windows/ADM-verifikasjon

ADM ble publisert på nytt og startet som responsiv WPF-prosess.
Windows UI Automation valgte **Spillstasjon → Reise** og trykket på
**«P1.5.1 · Global hydrologi + erosjon»**. WPF viste det følgende faktiske
resultatet fra innebygd WebView2/Worker:

- **96** globale audit-regioner.
- **505** regionale receiver-lenker.
- **131** koblinger over Cube-Sphere-flategrenser.
- H.5.2.1 lokal erosjonspilot: **3 204** prøvekanaler og
  maks **2,2 m** foreslått nedskjæring.
- Synlig sikkerhetsadvarsel: **250 m innløp er ikke koblet til planetgrafen;
  ingen permanent graving**.

Utvendig hovedgren `main` er ikke endret. Funksjonen er fortsatt
avgrenset til arbeidsspesifikk `feature`-gren for videre visuell og
hydrologisk godkjenning.
