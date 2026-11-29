/* AFTERFALL P1.5.4C – safe coastal LAND travel.
 * The globe selector deliberately rejects ocean for player placement.
 * This finds a genuine coastal land position next to a real sea polygon.
 * Planet surface, seed and hydrology are never modified.
 */
import {R,directionAt,createTangentFrame,directionFromTangent,
 greatCircleMeters,terrainSample,terrainHeight} from './earth-model.mjs';

export const COASTAL_TRAVEL_REV='AF.TRAVEL.P1.5.4C.COAST';
const CENTERS=Object.freeze([
 Object.freeze([28,17]),Object.freeze([-18,155]),Object.freeze([37,-109])
]);
const check=d=>Array.isArray(d)&&d.length===3&&
 d.every(v=>Number.isFinite(v))&&Math.abs(Math.hypot(...d)-1)<.01;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function greatCircleAlong(center,heading,meters){
 const a=meters/R;
 const d=center.map((v,i)=>v*Math.cos(a)+heading[i]*Math.sin(a));
 const n=Math.hypot(...d);return d.map(v=>v/n);
}
function shoreRay(center,heading){
 if(!terrainSample(center).land)return null;
 let last=0;
 for(let meters=100000;meters<8500000;meters+=100000){
  const d=greatCircleAlong(center,heading,meters);
  if(terrainSample(d).land){last=meters;continue}
  let lo=last,hi=meters;
  for(let j=0;j<18;j++){
   const mid=(lo+hi)/2;
   if(terrainSample(greatCircleAlong(center,heading,mid)).land)lo=mid;
   else hi=mid;
  }
  const shore=(lo+hi)/2;
  for(const offset of [120,220,420,720,1200,2200,3600,4800]){
   const d=greatCircleAlong(center,heading,shore-offset),h=terrainHeight(d);
   if(h<=0||h>450)continue;
   const a=terrainHeight(greatCircleAlong(center,heading,shore-offset-120));
   const b=terrainHeight(greatCircleAlong(center,heading,shore-offset+120));
   const localSlope=Math.abs(a-b)/240;
   if(localSlope>.72)continue;
   const sea=greatCircleAlong(center,heading,shore+250);
   if(terrainSample(sea).land)continue;
   return {direction:d,elevationMeters:h,distanceToCoastMeters:offset+250,
     seaDirection:sea,seaHeightMeters:terrainHeight(sea),
     localSlope,verifiedSeaNextToLand:true};
  }
  return null;
 }
 return null;
}
let cache=null;
export function buildCoastalLandmarkCatalog(){
 const results=[];
 for(let i=0;i<CENTERS.length;i++){
  const center=directionAt(...CENTERS[i]),frame=createTangentFrame(center);
  for(let k=0;k<24;k++){
   const angle=2*Math.PI*k/24;
   const heading=frame.east.map((v,j)=>Math.cos(angle)*v+
    Math.sin(angle)*frame.north[j]);
   const result=shoreRay(center,heading);
   if(!result)continue;
   results.push({...result,id:'C'+i+':'+k,continentId:'C'+i});
  }
 }
 // Proven geodetic proximity, no fabricated longitude/latitude coast.
 return Object.freeze(results);
}
export function coastalLandmarkCatalog(){
 return cache??=buildCoastalLandmarkCatalog();
}
export function chooseCoastalLanding(referenceDirection,{catalog=coastalLandmarkCatalog()}={}){
 if(!check(referenceDirection))throw new TypeError('Valid global reference direction required');
 if(!catalog.length)return {success:false,reason:'Ingen sikker kystposisjon'};
 const order=[...catalog].sort((a,b)=>
  greatCircleMeters(a.direction,referenceDirection)-
  greatCircleMeters(b.direction,referenceDirection));
 const selected=order[0];
 return {success:true,...selected,
  distanceFromReferenceMeters:greatCircleMeters(selected.direction,referenceDirection),
  oceanSelectedLocationRequiresLandingOnLand:true,
  waterLevelMeters:0,waterGeometryAvailable:true};
}
