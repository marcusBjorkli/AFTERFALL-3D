/* AFTERFALL P1.5.4B – selectively streamed PHYSICAL distant mountains.
 * No billboard, additive fake summit, copied mountain mesh or height warp.
 * All vertices are sampled from the SAME global physical heightfield used
 * for collision and hydrology. Patches are geodetically centered on real
 * canonical massif/side-chain ridges and screen-tested with Earth curvature.
 *
 * Important: this is a far-landmark streaming tier; local 64m collision
 * remains solely with the existing near-terrain quadtree.
 */
import {R,createTangentFrame,directionFromTangent,worldToTangent,
  greatCircleMeters,terrainHeight} from './earth-model.mjs';
import {MOUNTAIN_MASSIFS,MOUNTAIN_SIDE_CHAINS,EVEREST_CLASS_SUMMIT}
 from './mountain-generator.mjs';

export const DISTANT_MOUNTAIN_LOD_REV='AF.TERRAIN.P1.5.4B.MOUNTAIN-LOD';
export const DISTANT_MOUNTAIN_LOD_CONFIG=Object.freeze({
  landmarkSamplingMeters:105000,
  minCanonicalPeakMeters:1950,
  minDistanceMeters:85000,
  maxDistanceMeters:365000,
  patchSizeMeters:90000,
  nearPatchSegments:32,
  farPatchSegments:24,
  maxSimultaneousPatches:6,
  screenAngularGuardDeg:-.8,
  excludeInsideNearTerrainMeters:18500,
  farCameraMeters:410000
});
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const n=Math.hypot(...a);return a.map(v=>v/n)};
const q=(r,s)=>norm(r.center.map((v,i)=>
  v*Math.cos(s/R)+r.axis[i]*Math.sin(s/R)));
let cachedCatalog=null;
export function buildMountainLandmarkCatalog(){
 const catalog=[];
 const add=(key,d,kind,source)=>{
  const elevationMeters=terrainHeight(d);
  if(elevationMeters<DISTANT_MOUNTAIN_LOD_CONFIG.minCanonicalPeakMeters)return;
  catalog.push({id:key,kind,source,direction:d,elevationMeters});
 };
 add('M0-APEX',EVEREST_CLASS_SUMMIT.direction,'summit','M0');
 for(const r of [...MOUNTAIN_MASSIFS,...MOUNTAIN_SIDE_CHAINS]){
  const length=r.lengthMeters,from=r.startMeters;
  const steps=Math.max(1,Math.ceil(length/DISTANT_MOUNTAIN_LOD_CONFIG.landmarkSamplingMeters));
  for(let i=0;i<=steps;i++){
   const s=from+(i/steps)*length;
   add(r.id+':'+i,q(r,s),r.kind,r.parentId??r.id);
  }
 }
 // Do not remove terrain-critical named summit, even if located near a
 // slightly higher sampled ridge. Far LOD prioritization is deterministic.
 const best=[...catalog].sort((a,b)=>b.elevationMeters-a.elevationMeters);
 const retained=[];
 for(const c of best){
  if(c.id!=='M0-APEX'&&retained.some(a=>
   a.source===c.source&&greatCircleMeters(a.direction,c.direction)<36000))continue;
  retained.push(c);
 }
 retained.sort((a,b)=>a.id.localeCompare(b.id));
 return Object.freeze(retained.map(c=>Object.freeze(c)));
}
export function mountainLandmarkCatalog(){
 return cachedCatalog??=buildMountainLandmarkCatalog();
}
export function physicalLandmarkAngle(viewDirection,eyeHeightMeters,landmark){
 const d=greatCircleMeters(viewDirection,landmark.direction);
 const central=d/R;
 const x=(R+landmark.elevationMeters)*Math.sin(central);
 const y=(R+landmark.elevationMeters)*Math.cos(central)-(R+eyeHeightMeters);
 const angleDeg=Math.atan2(y,x)*180/Math.PI;
 return {distanceMeters:d,angularAltitudeDegrees:angleDeg,
   abovePhysicalHorizon:angleDeg>0,
   earthRadiusMeters:R,realPeakMeters:landmark.elevationMeters};
}
export function selectDistantMountainLandmarks(viewDirection,eyeHeightMeters,{
 nearTerrainRadiusMeters=96000,maxPatches=DISTANT_MOUNTAIN_LOD_CONFIG.maxSimultaneousPatches,
 catalog=mountainLandmarkCatalog()
}={}){
 if(!Array.isArray(viewDirection)||viewDirection.length!==3||
  viewDirection.some(v=>!Number.isFinite(v))||
  Math.abs(Math.hypot(...viewDirection)-1)>0.01||
  !Number.isFinite(eyeHeightMeters)||
  !Number.isInteger(maxPatches)||maxPatches<0||maxPatches>20)
  throw RangeError('Invalid physical eye/mountain LOD input');
 if(maxPatches===0)return [];
 const nearLimit=Math.max(DISTANT_MOUNTAIN_LOD_CONFIG.minDistanceMeters,
  nearTerrainRadiusMeters+DISTANT_MOUNTAIN_LOD_CONFIG.excludeInsideNearTerrainMeters);
 const candidates=[];
 for(const c of catalog){
  const m=physicalLandmarkAngle(viewDirection,eyeHeightMeters,c);
  if(m.distanceMeters<nearLimit||m.distanceMeters>DISTANT_MOUNTAIN_LOD_CONFIG.maxDistanceMeters||
     m.angularAltitudeDegrees<DISTANT_MOUNTAIN_LOD_CONFIG.screenAngularGuardDeg)continue;
  candidates.push({...c,...m,
    score:Math.max(-.5,m.angularAltitudeDegrees)*900+
      c.elevationMeters*.002-m.distanceMeters/80000+
      (c.id==='M0-APEX'?5:0)});
 }
 candidates.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 const retained=[];
 for(const c of candidates){
  if(retained.some(v=>greatCircleMeters(c.direction,v.direction)<
      DISTANT_MOUNTAIN_LOD_CONFIG.patchSizeMeters*.85))continue;
  retained.push(c);if(retained.length>=maxPatches)break;
 }
 return retained;
}
export function buildDistantMountainPatch(viewFrame,landmark,{
 segments=landmark.distanceMeters<210000?
   DISTANT_MOUNTAIN_LOD_CONFIG.nearPatchSegments:
   DISTANT_MOUNTAIN_LOD_CONFIG.farPatchSegments,
 patchSizeMeters=DISTANT_MOUNTAIN_LOD_CONFIG.patchSizeMeters
}={}){
 if(!viewFrame||!landmark?.direction||
    !Number.isInteger(segments)||segments<8||segments>64||
    !Number.isFinite(patchSizeMeters)||patchSizeMeters<20000||patchSizeMeters>150000)
   throw RangeError('Invalid far summit patch request');
 const frame=createTangentFrame(landmark.direction),half=patchSizeMeters/2;
 const verts=new Float32Array((segments+1)**2*3);
 const heights=new Float32Array((segments+1)**2);
 const dirs=new Float32Array((segments+1)**2*3);
 const indices=new Uint32Array(segments*segments*6);
 let minHeight=Infinity,maxHeight=-Infinity;
 for(let z=0;z<=segments;z++)for(let x=0;x<=segments;x++){
  const east=(x/segments*2-1)*half,north=(z/segments*2-1)*half;
  const d=directionFromTangent(frame,east,north),h=terrainHeight(d);
  const p=worldToTangent(viewFrame,d,h),k=z*(segments+1)+x;
  verts.set(p,k*3);dirs.set(d,k*3);heights[k]=h;
  minHeight=Math.min(minHeight,h);maxHeight=Math.max(maxHeight,h);
 }
 let ptr=0;
 for(let z=0;z<segments;z++)for(let x=0;x<segments;x++){
  const a=z*(segments+1)+x,b=a+1,c=a+segments+1,d=c+1;
  indices[ptr++]=a;indices[ptr++]=c;indices[ptr++]=b;
  indices[ptr++]=b;indices[ptr++]=c;indices[ptr++]=d;
 }
 // Peak-height preservation: sample at the exact center for even segments.
 // The vertex is NOT allowed to replace real height with a larger fake peak.
 const center=(Math.floor(segments/2))*(segments+1)+Math.floor(segments/2);
 return {id:landmark.id,positions:verts,unitDirections:dirs,
  elevations:heights,indices,segments,minHeightMeters:minHeight,
  maxHeightMeters:maxHeight,centerMeters:heights[center],
  heightfield:'terrainHeight (same physical source as near collision)',
  physicalEarthRadiusMeters:R,collisionMesh:false,
  syntheticPeakHeightAdded:false};
}
