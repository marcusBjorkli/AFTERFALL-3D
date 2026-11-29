/* AFTERFALL MountainGenerator P1.4
 * Real Earth-scale hierarchical geodesic mountain structures:
 * six tectonic-scale main massifs, branching side chains and localized
 * summits / saddles. All displacement is physical SI terrain height.
 * Directions refer to the original 6,371 km sphere, not tile coordinates.
 * No erosion or river cuts are fabricated by this module.
 */
import {coherentPlanetNoise,MAX_TERRAIN_ELEVATION_METERS} from './terrain-generator.mjs';
import {ridgeValleyLandforms,RIDGE_VALLEY_REV} from './ridge-valley-landforms.mjs';
import {globalReliefSample,globalReliefDiagnostics,GLOBAL_RELIEF_REV,GLOBAL_RELIEF_PROVINCES} from './global-relief-provinces.mjs';

export const MOUNTAIN_GENERATOR_REV='AF.MG.P1.4';
// Inspiration, not an exact copy of terrestrial Himalayan geography.
export const EVEREST_REFERENCE_METERS=8848.86;
export const MAX_MOUNTAIN_ELEVATION_METERS=MAX_TERRAIN_ELEVATION_METERS;
const R=6371000;
const DEG=Math.PI/180;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(...a);
const mul=(a,s)=>a.map(v=>v*s);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const unit=a=>mul(a,1/length(a));
function latLon(lat,lon){
 const a=lat*DEG,b=lon*DEG;
 return [Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b)];
}
function makeAxis(lat,lon,bearing){
 const center=latLon(lat,lon);
 const east=unit(cross([0,1,0],center));
 const north=unit(cross(center,east));
 const heading=bearing*DEG;
 return {center,axis:unit(add(mul(north,Math.cos(heading)),
       mul(east,Math.sin(heading))))};
}
function arcPoint(center,axis,meters){
 const a=meters/R;
 return unit(add(mul(center,Math.cos(a)),mul(axis,Math.sin(a))));
}
function makeSide(parent,frac,angleDeg,lengthKm,widthKm,relativeHeight,index){
 const rootAngle=frac*parent.lengthMeters*.5/R;
 const beginning=arcPoint(parent.center,parent.axis,frac*parent.lengthMeters*.5);
 // Parallel-transport the parent heading along its great circle before
 // rotating into a side branch; no radial component is allowed.
 const parentTangent=unit(add(mul(parent.axis,Math.cos(rootAngle)),
   mul(parent.center,-Math.sin(rootAngle))));
 const outward=unit(cross(beginning,parentTangent));
 const t=angleDeg*DEG;
 const heading=unit(add(mul(parentTangent,Math.cos(t)),mul(outward,Math.sin(t))));
 return Object.freeze({
  id:parent.id+'-S'+index,kind:'side',parentId:parent.id,
  center:beginning,axis:heading,normal:unit(cross(beginning,heading)),
  lengthMeters:lengthKm*1000,halfWidthMeters:widthKm*1000,
  peakMeters:parent.peakMeters*relativeHeight,
  startMeters:0,unilateral:true,rootFraction:frac,angleFromParentDegrees:angleDeg
 });
}
function main(id,lat,lon,bearing,lengthKm,widthKm,peakMeters,branches){
 const a=makeAxis(lat,lon,bearing);
 const parent={id,kind:'main',center:a.center,axis:a.axis,
  normal:unit(cross(a.center,a.axis)),lengthMeters:lengthKm*1000,
  halfWidthMeters:widthKm*1000,peakMeters,startMeters:-lengthKm*500,
  unilateral:false,bearingDegrees:bearing};
 const sides=branches.map((spec,i)=>makeSide(parent,...spec,i+1));
 return Object.freeze({...parent,sides:Object.freeze(sides)});
}
/* Parent frames deliberately follow distinct headings, with unequal
 * branch angles, spans and widths. These are not periodically tiled
 * mountain stripes; all coordinates are global and seed-stable.
 */
export const MOUNTAIN_MASSIFS=Object.freeze([
 main('M0',28,17,26,4400,157,7500,[
  [-.60,44,900,82,.48],[-.17,-51,1250,103,.55],[.40,59,760,68,.44]
 ]),
 main('M1',18,45,-42,2900,104,3100,[
  [-.68,-43,680,57,.54],[.18,54,950,81,.47],[.72,-64,470,51,.38]
 ]),
 main('M2',-21,158,65,3900,139,3700,[
  [-.72,-49,1150,79,.49],[-.10,61,780,69,.45],[.56,-37,1350,96,.58]
 ]),
 main('M3',-8,132,-30,2250,117,2800,[
  [-.52,56,660,66,.56],[.38,-67,570,45,.47]
 ]),
 main('M4',38,-108,-17,4100,157,4300,[
  [-.68,46,980,72,.54],[-.12,-61,1460,100,.51],[.43,52,1100,88,.49]
 ]),
 main('M5',44,-77,52,3000,118,3150,[
  [-.61,-54,750,59,.49],[.12,43,1090,82,.46],[.75,-65,570,55,.39]
 ])
]);
export const MOUNTAIN_SIDE_CHAINS=Object.freeze(MOUNTAIN_MASSIFS.flatMap(p=>p.sides));
// The highest single summit is localized on the M0 massif. Its broad
// shoulders come from the massif field; this narrow peak is a continuous
// geodesic uplift, not a separate mesh or a flat height plateau.
export const EVEREST_CLASS_SUMMIT=Object.freeze({
 id:'M0-APEX',parentId:'M0',direction:MOUNTAIN_MASSIFS[0].center,
 referenceMeters:EVEREST_REFERENCE_METERS,
 localUpliftMeters:2320,horizontalSigmaMeters:18500
});
export const MOUNTAIN_STRUCTURE=Object.freeze({
 revision:MOUNTAIN_GENERATOR_REV,mainMassifs:MOUNTAIN_MASSIFS.length,
 sideChains:MOUNTAIN_SIDE_CHAINS.length,
 physicalElevation:true,geomorphologicalErosion:false,
 ridgeValleyRevision:RIDGE_VALLEY_REV,
 globalReliefRevision:GLOBAL_RELIEF_REV,
 regionalGeologicalProvinces:GLOBAL_RELIEF_PROVINCES.length,
 continentalReliefDistribution:true,
 tectonicRidgesAndTroughs:true,
 nonParallelBranchAxes:true,
 minPeakWidthKm:11,
 highestSummitId:EVEREST_CLASS_SUMMIT.id,
 heightReferenceMeters:EVEREST_REFERENCE_METERS,
 maximumPhysicalElevationMeters:MAX_MOUNTAIN_ELEVATION_METERS
});
function sampleRidge(d,r){
 // Signed distance along the exact great-circle bearing and across it.
 const c=dot(d,r.center),along=R*Math.atan2(dot(d,r.axis),c);
 if(along<r.startMeters-240000||along>r.startMeters+r.lengthMeters+240000)
   return null;
 const across=R*Math.asin(clamp(dot(d,r.normal),-1,1));
 if(Math.abs(across)>r.halfWidthMeters*5)return null;
 // A reproducible, physical bend; no per-chunk discontinuity.
 const id=Number(r.id.charAt(1))||0;
 const bend=(r.kind==='main'?26000:13000)*
   coherentPlanetNoise(d,92,320+id*19);
 const horizontal=(across+bend)/r.halfWidthMeters;
 const start=smooth((along-r.startMeters)/(r.unilateral?95000:280000));
 const end=smooth((r.startMeters+r.lengthMeters-along)/(r.unilateral?185000:330000));
 if(start<=0||end<=0)return null;
 const crossSection=Math.exp(-.5*horizontal*horizontal);
 const warp=.80+.20*coherentPlanetNoise(d,265,810+id*17);
 const massifAmplitude=.76+.24*smooth((coherentPlanetNoise(d,48,621+id*23)+1)*.5);
 const elevation=r.peakMeters*start*end*crossSection*warp*massifAmplitude;
 return {elevation,along,across,core:crossSection*start*end};
}
function localizedSummits(d,m,mainSample){
 if(!mainSample||mainSample.core<.08)return 0;
 // Sparse explicitly located high peaks + narrow ridged subordinate crests.
 // Broad shoulders remain, while tall summits decay into saddles.
 let isolated=0;
 for(let i=0;i<5;i++){
   const fraction=-.80+i*.4+
      .085*coherentPlanetNoise(m.center,61,1900+i*19+Number(m.id[1])*101);
   const centerAlong=fraction*m.lengthMeters*.5;
   const centerAcross=(i%2?1:-1)*m.halfWidthMeters*
     (.15+.13*i/4);
   const a=(mainSample.along-centerAlong)/(23000+i*6800);
   const w=(mainSample.across-centerAcross)/(11000+i*3300);
   const peak=Math.exp(-.5*(a*a+w*w));
   isolated=Math.max(isolated,(290+90*(i%3))*peak);
 }
 const fine=coherentPlanetNoise(d,2200,1600+Number(m.id[1])*41);
 const finer=coherentPlanetNoise(d,6200,1701+Number(m.id[1])*41);
 const ridgeFactor=Math.pow(1-Math.abs(.65*fine+.35*finer),3);
 let apex=0;
 if(m.id===EVEREST_CLASS_SUMMIT.parentId){
   const c=clamp(dot(d,EVEREST_CLASS_SUMMIT.direction),-1,1);
   const separation=R*Math.atan2(length(cross(d,EVEREST_CLASS_SUMMIT.direction)),c);
   const width=EVEREST_CLASS_SUMMIT.horizontalSigmaMeters;
   apex=EVEREST_CLASS_SUMMIT.localUpliftMeters*Math.exp(-.5*(separation/width)**2)*
     smooth(mainSample.core/.6);
 }
 return mainSample.core*(isolated+155*ridgeFactor)+apex;
}
export function mountainReliefSample(direction){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>typeof v!=='number'||!Number.isFinite(v))||
   Math.hypot(...direction)<.5)
   throw TypeError('MountainGenerator requires a finite Earth unit direction');
 const n=length(direction),d=n===1?direction:mul(direction,1/n);
 let primary=0,secondary=0,summits=0,mainId=null,sideId=null;
 for(const m of MOUNTAIN_MASSIFS){
   const base=sampleRidge(d,m);
   if(base){
     if(base.elevation>primary){primary=base.elevation;mainId=m.id}
     summits=Math.max(summits,localizedSummits(d,m,base));
   }
   for(const s of m.sides){
     const result=sampleRidge(d,s);
     if(result&&result.elevation>secondary){
       secondary=result.elevation;sideId=s.id;
     }
   }
 }
 // Combining by MAX avoids the unphysical vertical accumulation at
 // intersections. Summits are only additive on established primary crests.
 const baseMeters=Math.max(primary+summits,secondary);
 const landforms=ridgeValleyLandforms(d,baseMeters);
 const mountainMeters=Math.max(0,baseMeters+landforms.meters);
 const provinces=globalReliefSample(d);
 // Landfall and sea mask are handled centrally by earth-model; the same
 // physical elevation is consumed by rendering, collision and hydrology.
 const totalMeters=Math.max(mountainMeters,provinces.upliftMeters);
 const dominantStructure=provinces.upliftMeters>mountainMeters?
   provinces.id:(primary+summits>=secondary?mainId:sideId);
 return {totalMeters,primaryMeters:primary,sideChainMeters:secondary,
   summitMeters:summits,dominantStructure,
   tectonicRidgeMeters:landforms.ridgeMeters,
   tectonicTroughMeters:landforms.troughMeters,
   ruggednessMask:landforms.mask,
   provinceId:provinces.id,provinceContinentId:provinces.continentId,
   provinceUpliftMeters:provinces.upliftMeters,
   provinceRidgeMeters:provinces.ridgeMeters,
   provinceValleyMeters:provinces.valleyMeters};
}
export function mountainStructureDiagnostics(){
 return {
  ...MOUNTAIN_STRUCTURE,
  highestSummit:{...EVEREST_CLASS_SUMMIT},
  globalRelief:globalReliefDiagnostics(),
  massifs:MOUNTAIN_MASSIFS.map(m=>({
   id:m.id,bearingDegrees:m.bearingDegrees,lengthKm:m.lengthMeters/1000,
   halfWidthKm:m.halfWidthMeters/1000,peakPotentialMeters:m.peakMeters,
   direction:m.center,
   sideChains:m.sides.map(s=>({
    id:s.id,angleFromParentDegrees:s.angleFromParentDegrees,
    lengthKm:s.lengthMeters/1000,peakPotentialMeters:s.peakMeters,
    direction:s.center
   }))
  }))
 };
}
