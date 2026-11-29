/* AFTERFALL P1.3 — tectonic ridge/valley hierarchy.
 * Earth-space deterministic relief, NOT flow-guided fluvial erosion.
 * All heights feed the one physical terrain field consumed by collision
 * and hydrology. This module does not place independent rock meshes.
 */
import {coherentPlanetNoise} from './terrain-generator.mjs';

export const RIDGE_VALLEY_REV='AF.RV.P1.3';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const ridge=(n,threshold,power)=>Math.pow(Math.max(0,1-Math.abs(n)/threshold),power);
const trough=(n,threshold,power)=>Math.pow(Math.min(1,Math.abs(n)/threshold),power);

/** Highland fold ridges, bifurcating crests and tectonic troughs.
 * Frequencies act on ECEF unit directions and are continuous across all
 * Cube-Sphere seams. They never depend on chunk size, camera or player.
 *
 * Roughly 35/14/5/2.1 km detail bands are added INSIDE existing tectonic
 * mountains. Broad U- and V-like depressions are topographical troughs,
 * not claims of eroded riverbeds (the ErosionGenerator remains pending).
 */
export function ridgeValleyLandforms(direction,upliftMeters){
 if(!Array.isArray(direction)||direction.length!==3||
    direction.some(v=>!Number.isFinite(v))||Math.hypot(...direction)<.5||
    !Number.isFinite(upliftMeters)||upliftMeters<0)
    throw new TypeError('Ridge/valley model requires finite direction and nonnegative uplift');
 if(upliftMeters<150)return {meters:0,ridgeMeters:0,troughMeters:0,mask:0};
 const mantle=smooth((upliftMeters-150)/1100);
 const n0=coherentPlanetNoise(direction,190,2101);
 const n1=coherentPlanetNoise(direction,480,2102);
 const n2=coherentPlanetNoise(direction,1380,2103);
 const n3=coherentPlanetNoise(direction,3150,2104);
 const n4=coherentPlanetNoise(direction,4900,2105);
 // Crossed continuous ridge networks: distinct spectral directions and
 // frequencies prevent the parallel stripe repetition observed in P1.1.
 const ridgeMeters=mantle*(
   520*ridge(n0,.45,2.6)+
   390*ridge(n1,.42,3.1)+
   270*ridge(n2,.46,3.4)+
   180*ridge(n3,.43,3.2)+
   80*ridge(n4,.45,3.3));
 const troughRaw=mantle*(
   440*trough(n0,.64,1.55)+
   330*trough(n1,.66,1.60)+
   210*trough(n2,.67,1.8)+
   110*trough(n3,.69,1.7));
 // Fault-bounded rock escarpments: sparse, smooth heightfield steps.
 // These create steep walkable/nonwalkable real slopes, never overhangs.
 const faultBelt=smooth((coherentPlanetNoise(direction,325,2114)-.05)/.24);
 const faultCoord=coherentPlanetNoise(direction,2400,2115);
 const faultMeters=mantle*faultBelt*620*
   (smooth((faultCoord+.045)/.09)-.5);
 // Valleys cannot create negative tectonic uplift / an artificial sea notch
 // at the foot of a mountain. Their drainage is a separate later stage.
 const troughMeters=Math.min(troughRaw+Math.max(0,-faultMeters),upliftMeters*.65);
 // Constrain positive spires approaching Everest, avoiding a flat 9000m cap.
 const highSummitFade=1-.88*smooth((upliftMeters-7250)/1350);
 const visibleRidges=highSummitFade*(ridgeMeters+Math.max(0,faultMeters));
 const meters=visibleRidges-troughMeters;
 return {meters,ridgeMeters:visibleRidges,troughMeters,mask:mantle};
}
