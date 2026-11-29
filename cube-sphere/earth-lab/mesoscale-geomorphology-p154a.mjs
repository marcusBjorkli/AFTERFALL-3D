/* P1.5.4A – real mid-scale physical uplifts, scarps and structural valleys.
 * Complements multi-thousand km geological provinces: those are invisible
 * to a standing observer in the 5–20km field of view.
 *
 * This is *pre-erosion tectonic / folded geomorphology*, not freeform
 * down-cutting rivers or a camera-only displacement shader. Seed, sea mask,
 * polar seam and all six Cube-Sphere faces remain authoritative.
 */
import {coherentPlanetNoise} from './terrain-generator.mjs';
export const MESOSCALE_GEOMORPHOLOGY_REV='AF.TERRAIN.P1.5.4A.MESOSCALE';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const fold=x=>Math.pow(clamp(1-Math.abs(x)/.76),2.6);
export const MESOSCALE_PROFILE=Object.freeze({
 revision:MESOSCALE_GEOMORPHOLOGY_REV,
 seed:206414,physical:true,
 wavelengthsKm:[133.4,58.2,25.8,13.6,7.4,3.9],
 tectonicAndFolded:true,hydrologicIncision:false,
 riverSystemAlteredOnlyThroughPhysicalRelief:true,
 coastalFade:'applied in earth-model',summitFade:'applied in earth-model'
});
export function mesoscaleGeomorphology(direction){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>!Number.isFinite(v))||
   Math.hypot(...direction)<.5)
   throw TypeError('P1.5.4A requires geodetic unit direction');
 const k=Math.hypot(...direction),d=k===1?direction:direction.map(v=>v/k);
 // All noise belongs to ECEF geocentric coordinates, never quadtree x/z.
 // Warping by a small broad offset makes small ridges bend and bifurcate.
 const macro=coherentPlanetNoise(d,300,15401);
 const province=coherentPlanetNoise(d,687,15402);
 const valley=coherentPlanetNoise(d,1550,15403);
 const crest=coherentPlanetNoise(d,2940,15404);
 const cross=coherentPlanetNoise(d,5430,15405);
 const detail=coherentPlanetNoise(d,10200,15406);
 const mixture=smooth(.52+.49*macro+.36*province);
 // Interlocked short, long and oblique folds. Pure random hills at every
 // pixel would form visually unstructured noise; crest fields produce
 // linear side ridges and raised scarps around nested broad saddles.
 const ridgeA=fold(valley+.14*province);
 const ridgeB=fold(crest+.11*valley);
 const ridgeC=fold(cross+.18*crest);
 const ridgeUnits=(.47*ridgeA+.37*ridgeB+.16*ridgeC);
 const structuralMask=.42+.58*mixture;
 const ridgeMeters=(880*ridgeUnits+320*ridgeB)*structuralMask;
 const escarpment=520*structuralMask*smooth((province+.14*valley+.02)/.30);
 const broadValleys=320*smooth((Math.abs(valley)-.16)/.65)*
   (.55+.45*mixture);
 const surface=145*crest+92*cross+34*detail;
 const signedMeters=ridgeMeters+escarpment-broadValleys+
   surface*(.45+.55*structuralMask);
 // Allow depressed structural valleys but avoid replacing coast or
 // forcing all terrain into a single plateau elevation.
 return {meters:clamp(signedMeters,-370,1350),ridgeMeters,
   escarpmentMeters:escarpment,broadValleyMeters:broadValleys,
   surfaceMeters:surface,structuralMask,reliefType:'folded-tectonic'};
}
