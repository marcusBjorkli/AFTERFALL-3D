# AFTERFALL H.5.2.1 – sammenhengende 64 km-regioner

Dato: 29.11.2026
Branch: `feature/h521-regional-network`
Base: H.5.2 `02d4e31`
Verdensfrø: 206414
Jordradius: 6 371 km

## Faktisk implementert

H.5.2 overfører beregnet lokal avrenning fra et 64 km foreldrenett til
ett 32 km barnenett. H.5.2.1 viderefører denne modellen til **fire
tilstøtende 64 × 64 km regioner**, uten at en av deres felles grenser
feilaktig blir et vannutløp.

En felles topografisk og klimatisk mottakergraf på
128 × 128 km med 1 000 m rutenett (129 × 129 = 16 641 felles noder)
representerer alle fire regionene.

En eksisterende 32 × 32 km barnemodell med 250 m rutenett
beholdes og mottar avrenning fra den større forelderen etter
H.5.2-metoden.

### Grensekryssinger

- Hver node har nøyaktig én global ID og én tildelt 64 km-region.
- En nedstrøms lenke som krysser en intern regiongrense, registreres
  som én kilde-til-mottaker-overføring. Identiteten er ekte node-ID,
  ikke kopiert strøm i to separate modeller.
- Vannvolum beregnes som faktisk H.5 månedsvannføring (m³/s)
  multiplisert med antall sekunder i måneden.
- Volumet er utgående i kildeområdet og innkommende i mottakerområdet,
  og aldri lagt til som ny nedbør.
- Egenprodusert lokal avrenning, grenseoverføringer og
  reelt ytre utløp gir en egen massebalanse for hver av
  de fire 64 km-regionene.
- Årsmodell og månedstall bruker den samme topologien for
  alle 12 måneder. Gjeldende parametere er modellanslag,
  ikke målt nedbør eller kalibrert grunnvann.
- Interne grenser har **ingen kunstige terminaler**.
- H.5.2.1 legger ikke til fysiske elvemesher, innsjønivå,
  gravbare vannkanaler eller erosjon.
- WebGL-beregningen bruker en **bilineært interpolert 4km-regnskyggefaktor**
  i stedet for tusenvis av enkeltstående 85km-regnskyggestråler ved
  hvert 250m terrengpunkt. Månedlig lokalklima prøvetas fortsatt ved
  hvert hydrologisk punkt. Dette er en eksplisitt, foreløpig
  geografisk approksimasjon for å unngå langvarig stans i testvisningen.
  Volumregnskapet er fortsatt eksakt for den valgte forcingmodellen.

### Større geografi er fortsatt ukjent

Dette er en **regional** 128 km modell med en fortsatt åpen
ekstern avgrensning. Den globale H.5.1-grafen har om lag 313 km
punktavstand og kan ikke velge eksakte 1 km-regionale innløp.
Vi tilordner derfor ikke fiktiv global vannføring til disse portene.
Global kobling hele veien til havet er en senere milepæl.

### Tørr og våt test

Den aktuelle spillerposisjonen ligger i et område der den foreløpige
klimamodellen kan gi **0 m³** avrenning. Dette er ingen
automatisk feil, men gjorde den opprinnelige H.5.2-knappen
vanskelig å tolke.

H.5.2.1 tilbyr derfor også en tydelig merket
**vått referansefelt**: et dokumentert punkt i samme verden
(global node 2973, frø 206414), uten å flytte spilleren.
Referansen er et beregningseksempel, ikke en fiktiv elv.

### Grafisk kontrollstasjon og avvik

ADM er endret etter rapportert avvik:
**«Det skjer ikke noe når jeg trykker på ▶ H.5.2 vannbalanse».**

Årsak: ADM sendte allerede kommandoen, men resultatet ble skrevet
til en diagnoseboks helt nederst i et vertikalt rullbart panel,
under de øvrige kontrollene. I det tørre startområdet ga
modellen også null avrenning. Begge deler så ut som manglende respons.

Løsning:

- **Fast resultatpanel øverst** i høyre side av ADM, alltid synlig.
- Umiddelbar status («starter», «beregner», «fullført» eller «feilet»).
- Framdriftsindikator ved aktiv, faktisk worker-beregning,
  uten oppdiktet prosentvis ferdiggrad.
- Forklarende 0 m³-melding dersom det valgte området er tørt.
- Egen knapp for H.5.2.1 og et separat merket vått referansefelt.
- Utvidet måndelig diagnosepanel for regionale grenseoverføringer.
- Hydrologiberegningene kjører i JavaScript Web Worker, uten å
  blokkere faktisk WebGL-rendering eller styre spillfysikken.

### Testkrav

- RG01–RG07: felles 128 km-nett, identiske grensenoder,
  12 × 4 lokale månedsbudsjetter, dobbelttelling,
  tørrforcing, naturlig våt klimamodell og inputvalidering.
- De tidligere 85 Node-testene skal fortsatt passere.
- WebGL/Playwright: eksisterende H.5.2-funksjon, H.5.2.1
  i spillerområdet, og separat vått referansefelt i
  faktisk Worker.
- ADM .NET Release-build og begge arkitekturkatalogene.
- Brukerens visuelle vurdering i ADM før eventuell merge
  og produksjonsintegrasjon.

## Neste hydrologiske trinn

Fysisk elvenettverk krever fortsatt en hydrologisk tilpasning
mellom de 1 km-regionale grenseføringene og 250 m
elveløpene, samt etterfølgende erosjon og naturlig
vannflate-/terrenggeometri.

Ingen av disse anses løst kun ved massebalanse.
