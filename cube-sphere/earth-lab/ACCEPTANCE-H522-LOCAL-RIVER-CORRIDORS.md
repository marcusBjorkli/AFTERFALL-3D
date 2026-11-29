# AFTERFALL H.5.2.2 – lokale elvekorridorer fra regional hydrologi

Dato: 29.11.2026 · Frø 206414 · testgren feature/h522-river-downscaling.

## Implementasjon
Den 128 × 128 km H.5.2.1-modellen danner et felles regionalt
mottakernett. H.5.2.2 bruker dens bevarte, månedlige vannvolumer
til å velge reelle 250 m dreneringslenker inne i et 32 × 32 km
lokalområde. Hvert valgt elvesegment er knyttet til identiske
node-ID-er, og vannføringen hentes direkte fra H.5.2.1-modellens
mottakerbaserte månedsvannføring (m³/s).

Det dynamiske, visuelle kartet benytter fire delsegmenter per 250 m
receiver-akse; prøver terrenghøyder for hvert punkt og glatter
senterlinjens krumning innenfor en begrenset korridor.
Den geografiske himmelretningen og lokalt koordinatsystemet kobles
via planetens faktiske tangenttransformasjon. Diagnostiske linjer
legges ca. 1,5 m over faktisk terreng for inspeksjon.

Brukeren kan vise/skjule disse elvekorridorene direkte i WebGL eller
ved å bruke **Vis elvekorridorer H.5.2.2** under
**ADM → Spillstasjon → Hydrologi**. Beregningen utføres i en Web Worker.

Fordi det kan finnes elvekorridorer mange kilometer fra spillerens
nåværende posisjon, finnes også knappen **Reis til beregnet elvekorridor**.
Den velger nærmeste beregnede vannførende og landbaserte mottaker,
flytter spilleren via eksisterende globusreise, venter på kollisjon
og gjenskaper diagnostikk-overlayet i det nye lokale koordinatsystemet.
Dette er en testforflytning; det oppretter ikke fysisk elv.
Ved 0 tilgjengelige vannførende lenker forklares dette tydelig i ADM,
og brukeren kan velge et våtere område gjennom Reise-fanen.
Status og nøkkeltall (elvekanter, klyngepasseringer, km drapert
korridor, maksimal prøveavstand, eventuell visuell begrensning)
kan avleses fra spillets diagnose-API og ADM-panel.

## Kritiske begrensninger
- Det er **kun visuell hydrologisk diagnostikk**, ikke ferdige
  vannmesher, vannlinje, vannspeil, fysisk erosjon, gravbare kanaler
  eller vannkollisjon.
- Tilsig utenfor 128 km er fortsatt ikke kjent; planetarisk graf
  med grov oppløsning kan ikke gi nøyaktig fysisk elveposisjon.
- Valgte 250 m lenker kan være del av den naturlige flomruten,
  men smoothing av centerlinjer er en **presentasjonskurve**, ikke
  en fysisk beregnet meander- eller dalmorforlogi.
- Maks 1800 lenker vises som standard; dette gjelder bare visning.
  Alle vannbalanser og mottakerlenker i hovedmodellen opprettholdes.
- Ingen endring av spillerens fysikk, planetstørrelse, global
  topologi eller prosedyregenerert terreng.

## Testkrav
- H.5.2.2 LR01–LR08: 250 m receiverkobling, 62,5 m prøving,
  korrekte massebalanser, uendret avrenning, 16 km-passeringer,
  korrekt tørrforcing og deterministiske avvisninger.
- Full regresjon av H.5.1/H.5.2/H.5.2.1 samt globusreise.
- Faktisk WebGL arbeidstråd og visuell 3D-overlay må verifiseres
  med automatisk nettlesertest og til slutt i ADM.

## ADM-grensesnitt
Den lyse bakgrunnen på faneinnholdet var ikke tilsiktet:
en systemstandard for WPF TabControl/ScrollViewer ble ikke
eksplisitt overstyrt. Nå har **hele fanekontrollen og innholdet
i alle fire faner** den mørke bakgrunnsfargen `#102533`,
med tekst i `#DFEAF0`. Dette harmonerer med eksisterende
ADM-panel og beholder tydelig lesbarhet.
