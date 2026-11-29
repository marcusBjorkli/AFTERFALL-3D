/* AFTERFALL A.3.9.1.3.4.2 — isolated Earth-sized planetary prototype.
 * Deterministic SI-unit terrain model; independent of Three.js and the live world.
 * This does NOT migrate C.3.7 edits or the active 10.43 km Cube-Sphere planet.
 */
import {EARTH_SIZE_REFERENCE} from '../planet-scale.mjs';
import {terrainGeneratorHeight,MAX_TERRAIN_ELEVATION_METERS} from './terrain-generator.mjs';
import {distributedLandRelief} from './distributed-landforms-p154.mjs';
import {mesoscaleGeomorphology} from './mesoscale-geomorphology-p154a.mjs';
import {applyErosionHeight} from './erosion-generator.mjs';
import {mountainReliefSample,MOUNTAIN_MASSIFS,MOUNTAIN_GENERATOR_REV} from './mountain-generator.mjs';

export const EARTH_LAB_REV = 'E.4A.3.2.2A.3.9.1.3.4.2';
export const EARTH_SEED = 206414;
export const R = EARTH_SIZE_REFERENCE.radiusMeters;
export const SEA_LEVEL = 0;
export const CHUNK_METERS = 64;
export const EDIT_TARGET_METERS = 0.1; // future editing contract; edits not implemented here
export const FACE_NAMES = Object.freeze(['+X','-X','+Y','-Y','+Z','-Z']);
const PI = Math.PI;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=a=>Math.hypot(...a);
const mul=(a,k)=>a.map(v=>v*k);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const norm=a=>mul(a,1/length(a));
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const DEG=PI/180;

/* Independent player input transform, verified without browser state.
 * Forward = +north, strafe right = +east at yaw 0.
 */
export function localMoveDelta(strafe,forward,yaw,speed,dt){
  if([strafe,forward,yaw,speed,dt].some(v=>!Number.isFinite(v))||speed<0||dt<0)
    throw new RangeError('Non-finite or negative player movement parameter');
  const mag=Math.hypot(strafe,forward);
  if(mag<1e-12)return {dx:0,dz:0};
  const scale=Math.min(1,1/mag)*speed*dt;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const dx=(strafe*cos+forward*sin)*scale;
  const dz=(forward*cos-strafe*sin)*scale;
  if(!Number.isFinite(dx)||!Number.isFinite(dz))throw Error('Invalid local movement delta');
  return {dx,dz};
}

export function directionAt(latDegrees,lonDegrees){
  const lat=latDegrees*DEG,lon=lonDegrees*DEG;
  return [Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon)];
}
export function angularDistance(a,b){return Math.atan2(length(cross(a,b)),clamp(dot(a,b),-1,1))}
export function greatCircleMeters(a,b){return R*angularDistance(a,b)}

export function faceDirection(face,u,v){
  if(!FACE_NAMES.includes(face)||!Number.isFinite(u)||!Number.isFinite(v)||Math.abs(u)>1||Math.abs(v)>1)throw RangeError('Invalid cube-face coordinates');
  let p;
  switch(face){
    case '+X':p=[1,v,-u];break;
    case '-X':p=[-1,v,u];break;
    case '+Y':p=[u,1,-v];break;
    case '-Y':p=[u,-1,v];break;
    case '+Z':p=[u,v,1];break;
    default:p=[-u,v,-1];
  }
  return norm(p);
}
export function faceCoords(d){
  const p=norm(d),a=p.map(Math.abs),m=Math.max(...a);
  if(m===a[0])return p[0]>=0?{face:'+X',u:-p[2]/m,v:p[1]/m}:{face:'-X',u:p[2]/m,v:p[1]/m};
  if(m===a[1])return p[1]>=0?{face:'+Y',u:p[0]/m,v:-p[2]/m}:{face:'-Y',u:p[0]/m,v:p[2]/m};
  return p[2]>=0?{face:'+Z',u:p[0]/m,v:p[1]/m}:{face:'-Z',u:-p[0]/m,v:p[1]/m};
}

export function createTangentFrame(direction){
  const n=norm(direction),pole=Math.abs(n[1])>.9999;
  const east=norm(cross(pole?[0,0,1]:[0,1,0],n));
  const north=norm(cross(n,east));
  return {direction:n,east,north};
}
export function directionFromTangent(frame,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw RangeError('Invalid tangent offset');
  return norm(add(frame.direction,add(mul(frame.east,x/R),mul(frame.north,z/R))));
}
export function worldToTangent(frame,d,elevation=0){
  // Global ECEF arithmetic is Double on CPU and local Float32 only on GPU.
  const world=mul(norm(d),R+elevation);
  const delta=add(world,mul(frame.direction,-R));
  return [dot(delta,frame.east),dot(delta,frame.direction),dot(delta,frame.north)];
}
export function tangentToWorldDirection(frame,x,z){return directionFromTangent(frame,x,z)}
export function tangentPosition(frame,x,z){
  const d=directionFromTangent(frame,x,z),sample=terrainSample(d);
  return worldToTangent(frame,d,sample.heightMeters);
}

function hash(x,y,z,salt){
  let v=(EARTH_SEED^salt^Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647))|0;
  v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295*2-1;
}
function noise(p,k,salt){
  const x=p[0]*k+17.13,y=p[1]*k-9.83,z=p[2]*k+33.41;
  const i=Math.floor(x),j=Math.floor(y),l=Math.floor(z),a=smooth(x-i),b=smooth(y-j),c=smooth(z-l);
  const mix=(v,w,t)=>v+(w-v)*t;
  const q=(dx,dy,dz)=>hash(i+dx,j+dy,l+dz,salt);
  return mix(
    mix(mix(q(0,0,0),q(1,0,0),a),mix(q(0,1,0),q(1,1,0),a),b),
    mix(mix(q(0,0,1),q(1,0,1),a),mix(q(0,1,1),q(1,1,1),a),b),c);
}

// Continental extents are broad angular caps, not scaled-up 16 km patches.
const CONTINENTS=Object.freeze([
  {id:'C0',center:directionAt(28,17),radius:.92},
  {id:'C1',center:directionAt(-18,155),radius:.88},
  {id:'C2',center:directionAt(37,-109),radius:.88}
]);
function rawContinent(d){
  let s=-Infinity;
  for(const c of CONTINENTS)s=Math.max(s,dot(d,c.center)-Math.cos(c.radius));
  return s+.105*noise(d,3,101)+.043*noise(d,9,102)+.015*noise(d,25,103);
}
function fibonacciDirections(n){
  return Array.from({length:n},(_,i)=>{
    const y=1-2*(i+.5)/n,a=i*PI*(3-Math.sqrt(5)),r=Math.sqrt(1-y*y);
    return [r*Math.cos(a),y,r*Math.sin(a)];
  });
}
const CAL=fibonacciDirections(1024).map(rawContinent).sort((a,b)=>a-b);
const CONTINENT_THRESHOLD=CAL[Math.floor((1-.42)*CAL.length)];
// Continuous, geometry-invariant coastal proxy for the climate pilot.
// This does not change land/sea or the terrain generator.
export function climateContinentality(d){
  const p=norm(d);
  return clamp((rawContinent(p)-CONTINENT_THRESHOLD)/.09);
}

// Six globally anchored massif families, with divergent side ranges and
// true local summit geometry, are now implemented in mountain-generator.mjs.
// All height consumers sample this identical function (not a visual mesh).

/** Immutable pre-erosion substrate. Hydrology MUST use this during an
 * erosion-generation pass, otherwise carving alters its own source graph
 * and causes recursion, oscillating outlets and chunk-dependent canyons.
 */
export function preErosionTerrainSample(dInput){
  const d=norm(dInput),raw=rawContinent(d)-CONTINENT_THRESHOLD;
  if(raw<=0){
    const depth=20+2800*smooth(-raw/.3)+65*Math.abs(noise(d,60,401));
    return {heightMeters:-depth,land:false,relief:'ocean',mountainUpliftMeters:0};
  }
  const inland=smooth(raw/.045);
  const low=140+155*noise(d,44,403)+54*noise(d,155,404);
  let h=1+inland*Math.max(18,low);
  const mountains=mountainReliefSample(d);
  const uplift=mountains.totalMeters;
  h+=inland*uplift;
  // P1.5.4: geological relief exists on EVERY dry continent, not just
  // a handful of named mountain provinces. Keep major massifs/Everest
  // dominant; fade gentle global structures near coast and steep summits.
  const distributed=distributedLandRelief(d);
  // Do not move the Everest-class apex or existing steep massif tops.
  // Full distributed geology still covers every lowland/upland outside them.
  const massifFade=1-smooth((uplift-1000)/2500);
  const distributedUpliftMeters=inland*massifFade*distributed.meters;
  h+=distributedUpliftMeters;
  // P1.5.4A: ridge / escarpment dimensions that actually form an uneven
  // skyline for a standing player, beyond the few named mountain provinces.
  // Apply before river routing so future ErosionGenerator works on the SAME
  // terrain; no fake visual-only hills or hydrologically fabricated cuts.
  const mesoscale=mesoscaleGeomorphology(d);
  const activeMidscale=1-smooth((uplift-2500)/3000);
  const midscaleCoast=smooth(raw/.080);
  const mesoscaleHeightMeters=mesoscale.meters*activeMidscale*midscaleCoast;
  h+=mesoscaleHeightMeters;
  h=Math.max(1,Math.min(MAX_TERRAIN_ELEVATION_METERS,h));
  h=terrainGeneratorHeight(d,h);
  const relief=h>=1800?'high-mountain':h>=850?'highland':h>=420?'hills':'lowland';
  return {heightMeters:h,land:true,relief,mountainUpliftMeters:uplift,
    mountainStructure:mountains.dominantStructure,
    mainMassifUpliftMeters:mountains.primaryMeters,
    sideChainUpliftMeters:mountains.sideChainMeters,
    summitBoostMeters:mountains.summitMeters,
    tectonicRidgeMeters:mountains.tectonicRidgeMeters,
    tectonicTroughMeters:mountains.tectonicTroughMeters,
    provinceId:mountains.provinceId,
    provinceContinentId:mountains.provinceContinentId,
    provinceUpliftMeters:mountains.provinceUpliftMeters,
    provinceRidgeMeters:mountains.provinceRidgeMeters,
    provinceValleyMeters:mountains.provinceValleyMeters,
    distributedUpliftMeters,
    distributedBroadMeters:distributed.broadMeters,
    distributedRidgeMeters:distributed.ridgeMeters,
    distributedTroughMeters:distributed.troughMeters,
    mesoscaleHeightMeters,
    mesoscaleRidgeMeters:mesoscale.ridgeMeters,
    mesoscaleEscarpmentMeters:mesoscale.escarpmentMeters,
    mesoscaleValleyMeters:mesoscale.broadValleyMeters};
}
export function preErosionTerrainHeight(d){
  return preErosionTerrainSample(d).heightMeters;
}
export function terrainSample(dInput){
  const base=preErosionTerrainSample(dInput);
  if(!base.land)return base;
  const h=applyErosionHeight(norm(dInput),base.heightMeters);
  if(!Number.isFinite(h)||h<=0||h>MAX_TERRAIN_ELEVATION_METERS)
    throw Error('Erosion cannot make dry land sink or exceed global summit cap');
  const relief=h>=1800?'high-mountain':h>=850?'highland':h>=420?'hills':'lowland';
  return {...base,heightMeters:h,relief};
}
export function terrainHeight(d){return terrainSample(d).heightMeters}
export function chooseSpawn(){
  // Preserve the safe P1 starting geography unless terrain genuinely
  // makes it unsafe; mountain refinement must not silently relocate users.
  const previousDirection=[.6616671871303538,.5677777777777777,.4897192343953154];
  const previous=terrainSample(previousDirection),pf=createTangentFrame(previousDirection);
  const previousSlope=Math.max(
    Math.abs(terrainHeight(directionFromTangent(pf,250,0))-previous.heightMeters),
    Math.abs(terrainHeight(directionFromTangent(pf,0,250))-previous.heightMeters))/250;
  if(previous.land&&previous.heightMeters>=45&&previous.heightMeters<=650&&previousSlope<.22)
    return {direction:previousDirection,heightMeters:previous.heightMeters,slope:previousSlope};
  let best=null,bestScore=Infinity;
  for(const d of fibonacciDirections(900)){
    const sample=terrainSample(d),lat=Math.asin(d[1])/DEG;
    if(!sample.land||sample.heightMeters<45||sample.heightMeters>650||Math.abs(lat)>55)continue;
    const f=createTangentFrame(d),n=directionFromTangent(f,250,0),e=directionFromTangent(f,0,250);
    const slope=Math.max(Math.abs(terrainHeight(n)-sample.heightMeters),Math.abs(terrainHeight(e)-sample.heightMeters))/250;
    const score=Math.abs(sample.heightMeters-195)/100+Math.max(0,slope-.1)*25+greatCircleMeters(d,CONTINENTS[0].center)/R;
    if(slope<.22&&score<bestScore){best={direction:d,heightMeters:sample.heightMeters,slope};bestScore=score}
  }
  if(!best)throw new Error('No suitable dry Earth-lab spawn found');
  return best;
}

// Sparse, planar quadtree on a tangent cap: globally fixed physical radius,
// local 64 m collision chunks; distant tiles use lower geometric resolution.
const REFINE_DISTANCE=Object.freeze({16384:42500,8192:11500,4096:5200,2048:2300,1024:1050,512:480,256:260,128:128});
function rectangleDistance(px,pz,x,z,s){
  return Math.hypot(Math.max(x-px,0,px-(x+s)),Math.max(z-pz,0,pz-(z+s)));
}
export function selectTiles(playerX=0,playerZ=0,maxDistanceMeters=18200){
  if(!Number.isFinite(playerX)||!Number.isFinite(playerZ)||
     !Number.isFinite(maxDistanceMeters)||maxDistanceMeters<1000||maxDistanceMeters>105000)
     throw RangeError('Invalid local player position or view radius');
  const result=[];
  function visit(x,z,size){
    const d=rectangleDistance(playerX,playerZ,x,z,size);
    if(d>maxDistanceMeters)return;
    if(size>CHUNK_METERS&&d<(REFINE_DISTANCE[size]??0)){
      const h=size/2;visit(x,z,h);visit(x+h,z,h);visit(x,z+h,h);visit(x+h,z+h,h);
    } else result.push({x,z,size,id:size+':'+x+':'+z,distance:d});
  }
  // Preserve existing 8192m root for all legacy short-range callers.
  // Only the new P1.5.4A far-range renderer uses a 16km coarse shell,
  // refined into actual shared physics terrain tiles near the player.
  const rootSize=maxDistanceMeters>45000?16384:8192;
  const extent=Math.ceil((maxDistanceMeters+3400)/rootSize)*rootSize;
  for(let z=-extent;z<extent;z+=rootSize)
    for(let x=-extent;x<extent;x+=rootSize)visit(x,z,rootSize);
  result.sort((a,b)=>a.distance-b.distance||a.size-b.size);
  return result;
}
export function tileMesh(frame,tile,segments=8){
  if(!Number.isInteger(segments)||segments<2||segments>128)throw RangeError('Invalid mesh resolution');
  const v=new Float64Array((segments+1)*(segments+1)*3),idx=new Uint32Array(segments*segments*6);
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
    const x=tile.x+tile.size*i/segments,z=tile.z+tile.size*j/segments;
    const p=tangentPosition(frame,x,z),k=3*(j*(segments+1)+i);
    v[k]=p[0];v[k+1]=p[1];v[k+2]=p[2];
  }
  let k=0;
  for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
    const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;
    idx[k++]=a;idx[k++]=c;idx[k++]=b;
    idx[k++]=b;idx[k++]=c;idx[k++]=d;
  }
  return {tile,segments,vertices:v,indices:idx};
}
function barycentricHeight(p,a,b,c){
  const ax=a[0]-c[0],az=a[2]-c[2],bx=b[0]-c[0],bz=b[2]-c[2],px=p[0]-c[0],pz=p[1]-c[2];
  const det=ax*bz-bx*az;
  if(Math.abs(det)<1e-12)return null;
  const wa=(px*bz-bx*pz)/det,wb=(ax*pz-px*az)/det,wc=1-wa-wb;
  if(Math.min(wa,wb,wc)<-0.004)return null;
  return wa*a[1]+wb*b[1]+wc*c[1];
}
export function meshGroundY(mesh,x,z){
  const {tile,segments,vertices:v}=mesh;
  if(x<tile.x-1e-6||z<tile.z-1e-6||x>tile.x+tile.size+1e-6||z>tile.z+tile.size+1e-6)return null;
  const i=Math.min(segments-1,Math.max(0,Math.floor((x-tile.x)/tile.size*segments)));
  const j=Math.min(segments-1,Math.max(0,Math.floor((z-tile.z)/tile.size*segments)));
  const at=k=>[v[k*3],v[k*3+1],v[k*3+2]];
  const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1,p=[x,z];
  const exact=barycentricHeight(p,at(a),at(c),at(b))??barycentricHeight(p,at(b),at(c),at(d));
  if(exact!==null)return exact;
  // Radial ECEF -> local tangent vertices have slightly nonuniform x/z,
  // so an axis-aligned grid cell estimate can select the wrong physical
  // triangle very near an edge. Use the corresponding visual triangle's
  // vertex heights in grid-parametric space rather than rejecting motion.
  // Max local near-tile deviation is bounded by (height/R) * cell size;
  // long-term collision should select actual mesh triangles via a spatial BVH.
  const fx=Math.max(0,Math.min(1,(x-tile.x)/tile.size*segments-i));
  const fz=Math.max(0,Math.min(1,(z-tile.z)/tile.size*segments-j));
  const A=v[3*a+1],B=v[3*b+1],C=v[3*c+1],D=v[3*d+1];
  return fx+fz<=1?(1-fx-fz)*A+fx*B+fz*C:
    (1-fz)*B+(1-fx)*C+(fx+fz-1)*D;
}
export function profile(){
  return {revision:EARTH_LAB_REV,seed:EARTH_SEED,planet:EARTH_SIZE_REFERENCE,
    activeLivePlanetUnchanged:true,continentCount:CONTINENTS.length,
    mountainBelts:MOUNTAIN_MASSIFS.length,mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    chunkMeters:CHUNK_METERS,localEditTargetMeters:EDIT_TARGET_METERS,
    localCapRadiusMeters:16384,extendedViewRadiusMeters:96000,
    farHorizonHasPhysicalHeightfield:true,
    seaLevelMeters:SEA_LEVEL,continentThreshold:CONTINENT_THRESHOLD,
    status:'isolated prototype, not migrated to live world'};
}
/* Equal-area physical sampling, not cube-face cell counts.
 * Regional counts are an analysis baseline; no mountain heights are changed.
 * Continent IDs follow closest geological cap centre rather than painted biome.
 */
export function continentalReliefSurvey(samples=8192){
  if(!Number.isInteger(samples)||samples<100||samples>200000)throw RangeError('Invalid relief sample count');
  const regions=CONTINENTS.map(c=>({id:c.id,landCells:0,
    highMountains:0,highlands:0,hills:0,lowlands:0,mountainFootprint:0}));
  let ocean=0;
  const dirs=fibonacciDirections(samples);
  for(const d of dirs){
    const t=terrainSample(d);
    if(!t.land){ocean++;continue}
    let owner=0,score=-Infinity;
    for(let i=0;i<CONTINENTS.length;i++){
      const w=dot(d,CONTINENTS[i].center);
      if(w>score){score=w;owner=i}
    }
    const r=regions[owner];r.landCells++;
    if(t.relief==='high-mountain')r.highMountains++;
    else if(t.relief==='highland')r.highlands++;
    else if(t.relief==='hills')r.hills++;
    else r.lowlands++;
    if(t.mountainUpliftMeters>600)r.mountainFootprint++;
  }
  const land=samples-ocean;
  return {seed:EARTH_SEED,revision:EARTH_LAB_REV,samples,
    sampling:'equal-area Fibonacci sphere',landFraction:land/samples,oceanFraction:ocean/samples,
    globalHighMountainFraction:land?regions.reduce((s,r)=>s+r.highMountains,0)/land:0,
    globalMountainFootprintFraction:land?regions.reduce((s,r)=>s+r.mountainFootprint,0)/land:0,
    continents:regions.map(r=>({...r,
      landShare:land?r.landCells/land:0,
      highMountainShare:r.landCells?r.highMountains/r.landCells:0,
      mountainFootprintShare:r.landCells?r.mountainFootprint/r.landCells:0,
      lowlandShare:r.landCells?r.lowlands/r.landCells:0}))};
}

export function survey(samples=1024){
  const result={total:samples,land:0,highMountain:0,highland:0,hills:0,lowland:0,ocean:0};
  for(const d of fibonacciDirections(samples)){
    const v=terrainSample(d);if(v.land)result.land++;
    if(v.relief==='high-mountain')result.highMountain++;
    else if(v.relief==='highland')result.highland++;
    else if(v.relief==='hills')result.hills++;
    else if(v.relief==='lowland')result.lowland++;
    else result.ocean++;
  }
  return {...result,landFraction:result.land/samples,mountainFractionOfLand:result.land?result.highMountain/result.land:0};
}
