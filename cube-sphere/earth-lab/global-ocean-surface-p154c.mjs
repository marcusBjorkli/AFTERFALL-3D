/* AFTERFALL P1.5.4C – ocean surface at actual global sea level.
 * CPU geometry comes from radius R at elevation exactly 0m for every
 * vertex, not a planar artificial 'sea blanket' that ignores curvature.
 * Coastline triangles are clipped to the SAME terrainSample.land used by
 * all other physical systems. No water physics/hydrologic inlet is invented.
 */
import {R,SEA_LEVEL,directionFromTangent,worldToTangent,terrainSample}
 from './earth-model.mjs';
export const OCEAN_SURFACE_REV='AF.OCEAN.P1.5.4C.GLOBAL';
export const OCEAN_SURFACE_CONFIG=Object.freeze({
  seaLevelMeters:SEA_LEVEL,rootSizeMeters:32768,
  maxDesktopRadiusMeters:225000,maxTouchRadiusMeters:130000,
  coastlineBisectionSteps:11,minimumTileSizeMeters:4096,
  farTileSizeMeters:32768,closeCoastSegments:24,
  farSegments:16,nearHorizonMarginMeters:16000,
  geometricWaveAmplitudeMeters:0.12, // purely surface shading, no water physics
  seededFromGlobalSeaLevel:true,physicalCollisionWater:false,
  permanentHydrologicalRiversImplemented:false
});
const len=(x,z)=>Math.hypot(x,z);
function dir(frame,x,z){return directionFromTangent(frame,x,z)}
function seaAt(frame,x,z){return !terrainSample(dir(frame,x,z)).land}
export function oceanRenderRadius(eyeMeters,{touch=false}={}){
 if(!Number.isFinite(eyeMeters))throw new TypeError('Invalid ocean eye elevation');
 const height=Math.max(1.72,eyeMeters);
 const horizon=Math.sqrt(Math.max(0,(R+height)**2-R*R));
 return Math.min(touch?OCEAN_SURFACE_CONFIG.maxTouchRadiusMeters:
  OCEAN_SURFACE_CONFIG.maxDesktopRadiusMeters,
  horizon+OCEAN_SURFACE_CONFIG.nearHorizonMarginMeters);
}
/** Survey only observed sea within geodetically reachable horizon.
 * Ocean meshes are NOT allocated across inland continents.
 */
export function oceanVisibilitySurvey(frame,eyeHeightMeters,{touch=false}={}){
 const radius=oceanRenderRadius(eyeHeightMeters,{touch});
 const radial=[.04,.12,.28,.55,.82,1];
 let tested=0,seaHits=0,nearest=Infinity;
 for(let j=0;j<32;j++){
  const angle=j*Math.PI*2/32,x=Math.cos(angle),z=Math.sin(angle);
  for(const scale of radial){
   const r=radius*scale;tested++;
   if(seaAt(frame,r*x,r*z)){seaHits++;nearest=Math.min(nearest,r)}
  }
 }
 return {revision:OCEAN_SURFACE_REV,seaLevelMeters:SEA_LEVEL,
  renderRadiusMeters:radius,landOrSeaSamples:tested,seaSamples:seaHits,
  oceanWithinVisibleHorizon:seaHits>0,
  nearestCoarseSeaSampleMeters:seaHits?nearest:null,
  physicallyCurved:true};
}
function tileRectDistance(x,z,size){
 return len(Math.max(x,0,-x-size),Math.max(z,0,-z-size));
}
function maybeOcean(frame,x,z,size){
 const q=[[.5,.5],[0,0],[0,1],[1,0],[1,1],[0,.5],[1,.5],[.5,0],[.5,1]];
 return q.some(([u,v])=>seaAt(frame,x+u*size,z+v*size));
}
export function selectOceanTiles(frame,eyeHeightMeters,{touch=false}={}){
 const survey=oceanVisibilitySurvey(frame,eyeHeightMeters,{touch});
 if(!survey.oceanWithinVisibleHorizon)return {survey,tiles:[]};
 const max=survey.renderRadiusMeters,size=OCEAN_SURFACE_CONFIG.rootSizeMeters;
 const extent=Math.ceil(max/size)*size,tiles=[];
 const visit=(x,z,width)=>{
  const distance=tileRectDistance(x,z,width);
  if(distance>max)return;
  if(!maybeOcean(frame,x,z,width))return;
  let subdivide=false;
  if(width>OCEAN_SURFACE_CONFIG.minimumTileSizeMeters){
   subdivide=(distance<11000&&width>4096)||
    (distance<34000&&width>8192)||
    (distance<64000&&width>16384);
  }
  if(subdivide){
   const h=width/2;
   visit(x,z,h);visit(x+h,z,h);visit(x,z+h,h);visit(x+h,z+h,h);
  }else tiles.push({x,z,size:width,
   id:width+':'+x+':'+z,distance,seaLevelMeters:SEA_LEVEL});
 };
 for(let z=-extent;z<extent;z+=size)
  for(let x=-extent;x<extent;x+=size)visit(x,z,size);
 tiles.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
 return {survey,tiles};
}
function shoreCross(frame,a,b,waterAtA){
 let low=0,high=1;
 for(let i=0;i<OCEAN_SURFACE_CONFIG.coastlineBisectionSteps;i++){
  const t=(low+high)/2;
  const sea=seaAt(frame,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
  if(sea===waterAtA)low=t;else high=t;
 }
 const t=(low+high)/2;
 return {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),sea:true};
}
function clippedSeaPolygon(frame,tri){
 const result=[];
 for(let i=0;i<tri.length;i++){
  const a=tri[i],b=tri[(i+1)%tri.length];
  if(a.sea)result.push(a);
  if(a.sea!==b.sea)result.push(shoreCross(frame,a,b,a.sea));
 }
 return result;
}
export function buildOceanTileGeometry(frame,tile,{segments=
 tile.size<=8192?OCEAN_SURFACE_CONFIG.closeCoastSegments:
 OCEAN_SURFACE_CONFIG.farSegments}={}){
 if(!Number.isInteger(segments)||segments<4||segments>64||
   tile?.size<=0||!Number.isFinite(tile?.x)||!Number.isFinite(tile?.z))
  throw RangeError('Invalid sea tile for global spherical surface');
 const grid=[];
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
  const x=tile.x+tile.size*i/segments,z=tile.z+tile.size*j/segments;
  grid.push({x,z,sea:seaAt(frame,x,z)});
 }
 const positions=[],triangles=[];
 let count=0,clipped=0;
 const emitPolygon=poly=>{
  if(poly.length<3)return;
  const origin=positions.length/3;
  for(const p of poly){
   const dir=directionFromTangent(frame,p.x,p.z);
   const loc=worldToTangent(frame,dir,SEA_LEVEL);
   positions.push(...loc);
  }
  for(let k=1;k<poly.length-1;k++)
   triangles.push(origin,origin+k,origin+k+1);
  count+=poly.length-2;
 };
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
  const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;
  for(const poly of [[grid[a],grid[c],grid[b]],[grid[b],grid[c],grid[d]]]){
   const sea=poly.filter(p=>p.sea).length;
   if(sea===0)continue;
   if(sea<3)clipped++;
   emitPolygon(sea===3?poly:clippedSeaPolygon(frame,poly));
  }
 }
 return {revision:OCEAN_SURFACE_REV,positions:new Float32Array(positions),
  indices:new Uint32Array(triangles),tile,
  wetTriangleCount:count,shorelineClippedTriangleCount:clipped,
  waterLevelMeters:SEA_LEVEL,allVerticesOnPhysicalSeaLevel:true,
  waterPhysicsEnabled:false,nonOceanLandWasClipped:true};
}
