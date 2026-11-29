# AFTERFALL H.5.2.1 – visuell validering, globusreise og ADM-layout

Dato: 29. november 2026
Spillgren: `feature/h521-visual-validation-travel`
Basert på hydrologi H.5.2.1 (`63f8e53`)

## Brukerobservasjoner

1. Globusen kan vise hele planeten, men spilleren kunne ikke velge
   en ny geografisk posisjon fra globusvisningen.
2. ADM hadde en stor hydrologimeny og en separat lang vertikal
   spillmeny i en høyre kolonne som bare var 340 piksler bred.
3. Hendelsesloggen nederst i Spillstasjon hadde bare ~70 px høyde,
   slik at loggførte hendelser ikke kunne leses.

## Implementert – virkelig globusreise

- Dra på globusen for å rotere den, bruk musehjul for zoom.
- Et lite klikk/tapp på den faktiske 3D-sfæren raycastes fra
  WebGL-kameraet mot globusmeshen. Valgt enhetsvektor brukes videre
  som nøyaktig Cube-Sphere-geografisk retning.
- Globe-marker: turkis ved tørt land, rød ved hav.
- Visning av geografisk breddegrad, lengdegrad og terrengkote.
- Havområder kan ikke velges som bakkebasert hurtigreisedestinasjon.
- Klikk velger mål; «Reis til valgt landpunkt» bekrefter selve reisen.
  Dra for kamerarotasjon utløser aldri reise.
- Hurtigreise gjør ny lokal tangent-frame ved valgt globale retning,
  nullstiller fall-/hoppfysikk og aktive bevegelsesinput, frigjør
  de gamle terrengmesher og strømmer inn de nye.
- Spilleren holdes i ro mens nærmeste nye mesher og
  kollisjonsgeometri lastes. Visuell sanntidsstatus viser faktisk
  antall innlastede nærfliser / totale nærfliser.
- Fysisk planet, seed 206414, jordradius 6 371 km,
  topologi, hydrologi og terrenggenerator endres ikke.

## Implementert – ADM layout

- Sidekontroller delt i fire arkfaner:
  **Hydrologi**, **Reise**, **Klima**, **Inspeksjon**.
- H.5.2 / H.5.2.1-knapper og resultatstatus ligger samlet i
  **Hydrologi**-fanen. Ikke flere lange menyer stablet over hverandre.
- Globusreise er en egen fane, med status for faktisk valgt
  geografisk punkt, land/hav, kote og innlasting.
- Hendelseslogg med fleksibel vertikal plass (3:2 for
  renderer/logg) og GridSplitter som lar testeren dra skillet.
  Den visuelle godkjenningen ligger sammen med loggen.
- Hendelsesloggen viser fortsatt faktiske ADM- og
  renderermeldinger, ikke estimert simulert fremdrift.

## Validering

- `globe-travel.test.mjs`: 6 testcaser, inkludert
  poler, null-vektor, hav, tørt land og skille mellom klikk/dra.
- Playwright på faktisk WebGL-renderer:
  klikk på globus med 3D-raycasting (hav ble avvist), eksplisitt
  valg av annet tørt landpunkt og påfølgende teleport til
  geografisk ulik posisjon. Nærmesh/kollisjon bekreftet etter
  innlasting; planetens radius uendret.
- Regresjonstester (globus + eksisterende hydrologi)
  skal alle bestå før integrasjon.
- ADM kompilering/publisering og faktisk WPF-visning
  valideres før testversjonen godkjennes.

## Begrensning

Denne endringen påvirker ikke det hydrologiske skalanettet eller
bygger fysiske elver. Hurtigreise lagrer ikke posisjon i en
permanent spillagrefil; dette er fortsatt et utviklingsmiljø.
En havdestinasjon avvises fremfor å opprette midlertidig
plattform eller endre terreng.
