/* P1.5.4A - reproducible first-person visible horizon topography audit.
 * Samples the SAME planetary heightfield projected into the player's
 * tangent frame, unlike global histogram coverage. No new geometry here.
 */
import {
 directionAt,createTangentFrame,directionFromTangent,terrainHeight,
 worldToTangent,terrainSample
} from './earth-model.mjs';
export const TERRAIN_PERSPECTIVE_AUDIT_REV='AF.TERRAIN.P1.5.4A.PERSPECTIVE';
const DEFAULT_DISTANCES=Object.freeze([1000,2000,3500,5000,8000,12000,18000,26000,36000,48000,64000]);
const finite=v=>Number.isFinite(v);
export const P154A_REFERENCE_SITES=Object.freeze([
 Object.freeze({latitude:48.034,longitude:-18.254,name:'Nordlig høyland',reportedMeters:2495.9}),
 Object.freeze({latitude:-0.867,longitude:7.031,name:'Ekvatorialt lavland',reportedMeters:341.8}),
 Object.freeze({latitude:49.595,longitude:56.613,name:'Østlig lavland',reportedMeters:380.9})
]);
export function auditTerrainPerspective({latitude,longitude,bearings=24,
 distances=DEFAULT_DISTANCES,eyeAboveGround=1.72}={}){
 if(![latitude,longitude,eyeAboveGround].every(finite)||
  Math.abs(latitude)>90||Math.abs(longitude)>180||
  eyeAboveGround<.5||eyeAboveGround>100||
  !Number.isInteger(bearings)||bearings<8||bearings>72||
  !Array.isArray(distances)||distances.length<3||
  distances.some((n,i)=>!finite(n)||n<100||n>180000||
    (i>0&&n<=distances[i-1])))
  throw RangeError('Invalid physical view audit inputs');
 const d=directionAt(latitude,longitude),frame=createTangentFrame(d);
 const atCenter=terrainSample(d),eye=atCenter.heightMeters+eyeAboveGround;
 const angles=[],maxRise=[],ringMin=distances.map(()=>Infinity),
  ringMax=distances.map(()=>-Infinity);
 let visibleAt5Km=0,visibleAt12Km=0,silhouettesOver1Degree=0;
 for(let j=0;j<bearings;j++){
  const bearing=j*2*Math.PI/bearings,dx=Math.sin(bearing),dz=Math.cos(bearing);
  let maxApparent=-90,nearestDistantRise=-Infinity;
  for(let i=0;i<distances.length;i++){
   const dist=distances[i],point=directionFromTangent(frame,dx*dist,dz*dist);
   const h=terrainHeight(point),local=worldToTangent(frame,point,h);
   const arcDist=Math.hypot(local[0],local[2]);
   const pitch=Math.atan2(local[1]-eye,arcDist)*180/Math.PI;
   ringMin[i]=Math.min(ringMin[i],h);
   ringMax[i]=Math.max(ringMax[i],h);
   if(dist>=5000&&dist<=48000){
    maxApparent=Math.max(maxApparent,pitch);
    nearestDistantRise=Math.max(nearestDistantRise,h-atCenter.heightMeters);
   }
  }
  angles.push(maxApparent);maxRise.push(nearestDistantRise);
  if(maxApparent>0)visibleAt5Km++;
  if(maxApparent>1)silhouettesOver1Degree++;
  if(maxApparent>2)visibleAt12Km++;
 }
 const metrics={
  revision:TERRAIN_PERSPECTIVE_AUDIT_REV,
  latitude,longitude,bearings,centerHeightMeters:atCenter.heightMeters,
  centerLand:atCenter.land,physicalScene:true,eyeAboveGround,
  bearingFractionWithRisingTerrain:visibleAt5Km/bearings,
  bearingFractionWithOver1DegreeSilhouette:silhouettesOver1Degree/bearings,
  bearingFractionOver2Degrees:visibleAt12Km/bearings,
  medianMaxApparentDegrees:angles.slice().sort((a,b)=>a-b)[Math.floor(bearings/2)],
  largestVisibleUpliftMeters:Math.max(...maxRise),
  maxApparentDegrees:Math.max(...angles),
  perBearingMaxPitchDegrees:angles,
  ringElevationSpreadMeters:distances.map((r,i)=>({
   radiusMeters:r,elevationRangeMeters:ringMax[i]-ringMin[i],
   minimumElevationMeters:ringMin[i],maximumElevationMeters:ringMax[i]})),
  hydrologicErosionApplied:false,
  note:'Actual Earth curvature and shared pre-erosion physical terrain; angle above viewer eye. No shading-only or painted apparent hills.'
 };
 return metrics;
}

/** Equal-area geodetic skyline coverage, NOT a 2D elevation histogram.
 * A vantage site passes when >10% of outward bearings rise >1° against
 * true Earth-curved tangential camera geometry at 5–48km distances.
 * Coastal plains, local crests and plateaus may legitimately fail.
 */
export function auditGlobalPerspectiveCoverage({samples=180,bearings=16}={}){
 if(!Number.isInteger(samples)||samples<60||samples>1200||
    !Number.isInteger(bearings)||bearings<8||bearings>32)
   throw RangeError('Global perspective survey must be bounded');
 const gold=Math.PI*(3-Math.sqrt(5));
 let land=0,rising=0,visibleLocalRelief=0,minBearingCoverage=1;
 for(let i=0;i<samples;i++){
  const y=1-2*(i+.5)/samples,r=Math.sqrt(1-y*y),angle=i*gold;
  const lat=Math.asin(y)*180/Math.PI,lon=angle*180/Math.PI;
  const dir=[r*Math.cos(angle),y,r*Math.sin(angle)];
  if(!terrainSample(dir).land)continue;
  land++;
  const audit=auditTerrainPerspective({latitude:lat,longitude:Math.atan2(dir[2],dir[0])*180/Math.PI,bearings});
  if(audit.bearingFractionWithOver1DegreeSilhouette>=.10)rising++;
  const spread8=audit.ringElevationSpreadMeters.find(v=>v.radiusMeters===8000);
  if(spread8?.elevationRangeMeters>400)visibleLocalRelief++;
  minBearingCoverage=Math.min(minBearingCoverage,audit.bearingFractionWithOver1DegreeSilhouette);
 }
 return {revision:TERRAIN_PERSPECTIVE_AUDIT_REV,
  equalAreaSamples:samples,landViewpoints:land,
  bearingCount:bearings,
  bearingCriterionDegrees:1,
  minimumQualifyingBearingFraction:.10,
  risingSkylineViewpointFraction:rising/Math.max(1,land),
  physical8KmReliefOver400mFraction:visibleLocalRelief/Math.max(1,land),
  physicallyFlatOrNonRisingViewpointCount:land-rising,
  allLandRequiredToLookMountainous:false,
  actualWaterErosion:false,physicalTerrainShared:true
 };
}
