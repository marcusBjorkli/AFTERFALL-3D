/* AFTERFALL P1.5.4 — distributed pre-erosion continental terrain.
 * User feedback: global globe has excessive featureless green flats outside
 * only 18 special mountain provinces. All land receives geographically
 * continuous broad geological variation and local ruggedness. This module
 * does NOT fabricate hydraulic river valleys: erosion still belongs to
 * ErosionGenerator and is constrained by H.5.1/5.2 receiver networks.
 *
 * Frequencies are 3-D spherical noise cycles: approximate wavelength
 * λ≈2πR/f, NOT 6371km/f. Tangent normal vectors are not used as seeds.
 * Continuous across ±X/±Y/±Z seams, polar latitudes and 64m chunks.
 */
import {coherentPlanetNoise} from './terrain-generator.mjs';
export const DISTRIBUTED_LANDFORMS_REV='AF.TG.P1.5.4.DISTRIBUTED';
export const DISTRIBUTED_LANDFORMS_SEED=206414;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
const ridge=v=>Math.pow(clamp(1-Math.abs(v)),3.5);
export const DISTRIBUTED_LANDFORMS_PROFILE=Object.freeze({
 revision:DISTRIBUTED_LANDFORMS_REV,
 landCoverage:'all-positive pre-erosion continental land',
 globalDeterministic:true,coastlineContinuity:true,
 mountainClassPreserved:true,
 seededFrom:DISTRIBUTED_LANDFORMS_SEED,
 hydraulicErosion:false,sedimentTransport:false,
 physicalPreErosionTerrain:true,
 wavelengthBandsKm:[2859,1213,539,259,99,42,17,8],
 caveat:'tectonic uplift, folded terrain, hills and broad valleys; no hydrologic incision or river water meshes'
});
/** Native ECEF displacement; large continental provinces are not an
 * eligibility mask. Even outside named massifs lowland height varies at
 * 100–3000km, 10–60km and sub-10km scales.
 */
export function distributedLandRelief(direction){
 if(!Array.isArray(direction)||direction.length!==3||
    direction.some(v=>!Number.isFinite(v))||
    Math.hypot(...direction)<.5)
   throw TypeError('Distributed relief requires valid Earth direction');
 const length=Math.hypot(...direction);
 const d=length===1?direction:direction.map(v=>v/length);
 const macro=coherentPlanetNoise(d,14,15141);
 const geology=coherentPlanetNoise(d,33,15142);
 const belts=coherentPlanetNoise(d,74,15143);
 const folds=coherentPlanetNoise(d,155,15144);
 const valleys=coherentPlanetNoise(d,405,15145);
 const hillside=coherentPlanetNoise(d,950,15146);
 const slope=coherentPlanetNoise(d,2300,15147);
 const texture=coherentPlanetNoise(d,5050,15148);
 // Continental swells: broad plateaus, uplands and lower sedimentary plains.
 // They do not form artificial parallel mountain stripes.
 const zone=smooth(.46+.44*macro+.28*geology+.10*belts);
 const broadMeters=85+670*Math.pow(zone,1.4);
 const plateauZone=smooth((geology+.10)/.65);
 const plateauMeters=(200+130*zone)*plateauZone;
 const ridginess=.24+.76*smooth(.32+.70*belts+.28*folds);
 const ridgeMeters=(260*ridge(folds)+175*ridge(valleys))*ridginess;
 // A full-heightfield broad valley is landform geology, not a routed river.
 // Preserve vertical diversity while keeping at least a small positive
 // highland contribution even for the broad plains.
 const troughMeters=(235*smooth((Math.abs(belts)-.18)/.70)+
   145*smooth((Math.abs(valleys)-.28)/.58))*(.45+.55*zone);
 const microMeters=(170*hillside+70*slope+21*texture)*
   (.34+.66*ridginess);
 const meters=clamp(broadMeters+plateauMeters+ridgeMeters-
   troughMeters+microMeters,0,1450);
 return {meters,broadMeters,plateauMeters,ridgeMeters,troughMeters,
   microMeters,zone,ridginess};
}
