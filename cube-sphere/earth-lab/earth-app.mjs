import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';
import {
  EARTH_LAB_REV,EARTH_SEED,R,CHUNK_METERS,EDIT_TARGET_METERS,chooseSpawn,
  createTangentFrame,directionFromTangent,worldToTangent,terrainSample,terrainHeight,
  selectTiles,tileMesh,meshGroundY,tangentPosition,profile,survey,continentalReliefSurvey,faceDirection,directionAt,localMoveDelta
} from './earth-model.mjs';
import {drainageSummary} from './hydrology-model.mjs';
import {buildCalibratedEarthHydrology,calibratedSummary} from './hydrology-calibration.mjs';
import {buildRegionalHydrology,summarizeRegionalHydrology} from './regional-hydrology.mjs';
import {buildCoupledRegionalHydrology,summarizeCoupling,COUPLING_REV} from './coupled-hydrology.mjs';
import {INSPECTION_REV,buildHydrologyInspectionGeometry,panInspection,zoomInspection} from './hydrology-inspector.mjs';
import {HYDRO_MAP_REV,DEFAULT_MAP_LAYERS,buildHydrologyAnalysisMap,getHydrologyMapNode,mapLayout,renderHydrologyAnalysisMap} from './hydrology-analysis-map.mjs';
import {WATERSHED_SUPERCLUSTER_REV,buildWatershedSupercluster} from './watershed-supercluster.mjs';
import {CLIMATE_REVISION,BIOME_REVISION,AXIAL_TILT_DEGREES,climateSample,biomeRGB,BIOME_NAMES_NO} from './planet-climate-biomes.mjs';
import {POLAR_LIGHT_REVISION,solarDirection,localLightEnvelope,
  globalHourForLocalNoon} from './polar-seasonal-lighting.mjs';
import {CLIMATE_HYDROLOGY_REV,buildClimateHydrology} from './climate-hydrology-h5.mjs';
import {PLANETARY_HYDROLOGY_REV,buildPlanetaryClimateHydrology} from './planetary-hydrology-h51.mjs';
import {planetaryFlowLineData} from './planetary-hydro-visual-h51.mjs';
import {MULTISCALE_HYDROLOGY_REV} from './multiscale-hydrology-h52.mjs';
import {INTERREGIONAL_REV} from './interregional-hydrology-h521.mjs';
import {LOCAL_RIVER_REV} from './local-river-corridors-h522.mjs';
import {pickGlobeTravelDestination,clickVsDrag} from './globe-travel.mjs';
import {auditGenerationPipeline,pipelineContractCheck,WORLD_PIPELINE_REV} from './world-generation-pipeline.mjs';
import {globeDisplayRadius,GLOBE_RELIEF_VISUAL_EXAGGERATION} from './globe-relief-preview.mjs';
import {mountainStructureDiagnostics,MOUNTAIN_GENERATOR_REV} from './mountain-generator.mjs';
import {inspectHighestSummit,selectHighestSummitView,selectRuggedMountainVista,MOUNTAIN_VISUAL_REV} from './mountain-visual-inspection.mjs';
import {DEFAULT_VERTICAL_FOV_DEGREES,firstPersonVerticalFov,firstPersonCameraMetrics} from './first-person-camera.mjs';
import {globalReliefDiagnostics,GLOBAL_RELIEF_PROVINCES} from './global-relief-provinces.mjs';
import {globalProvinceView,GLOBAL_PROVINCE_VIEWS_REV} from './global-province-views.mjs';
import {TERRAIN_LOD_SEAMS_REV,terrainLodSegments,buildTerrainSeamPlan,stitchTerrainTileBorders} from './terrain-lod-seams.mjs';
import {coherentPlanetNoise} from './terrain-generator.mjs';
import {terrainVisibilitySettings} from './terrain-horizon-visibility-p154a.mjs';
import {DISTANT_MOUNTAIN_LOD_REV,DISTANT_MOUNTAIN_LOD_CONFIG,
  selectDistantMountainLandmarks,buildDistantMountainPatch}
 from './distant-mountain-lod-p154b.mjs';
import {OCEAN_SURFACE_REV,OCEAN_SURFACE_CONFIG,
  selectOceanTiles,buildOceanTileGeometry}
 from './global-ocean-surface-p154c.mjs';
import {COASTAL_TRAVEL_REV,chooseCoastalLanding}
 from './coastal-travel-p154c.mjs';
import {auditTerrainPerspective,auditGlobalPerspectiveCoverage,P154A_REFERENCE_SITES}
 from './terrain-perspective-audit-p154a.mjs';
import {auditGlobalTerrainCoverage} from './global-terrain-coverage-p154.mjs';
import {CLIFF_SURFACE_REV,cliffTileMetrics,refinedCliffSegments,
  physicalTerrainNormal,exposedRockWeight} from './cliff-surface-refinement.mjs';

const $=id=>document.getElementById(id);
const boot=window.AFTERFALL_LOADING;
if(!boot)throw new Error('Boot controller is unavailable');
boot.advance('modules',22,'Grafikkmoduler lastet');
const background=0xa9c1ce;
let renderer,camera,inspectionCamera,scene,globeScene,globeCamera,globeMesh;
let globeSunLamp,globeAmbient,groundSun,groundAmbient,solarHour=12;
let autoLocalDaylightOnTravel=true;
let sunlightEnabled=true,lastSolarState=null,globeDrag=null;
let frame,spawn,player,globe=false,globeZoom=9,globeRot=0,globeLat=.24;
let firstPersonFovDeg=DEFAULT_VERTICAL_FOV_DEGREES;
let globeSelection=null,globePin=null,globeRaycaster=null,travelLoading=false;
let travelState={state:'idle',message:'Velg et punkt på globusen',selected:null,progress:null};
let climateDay=167,planetColorMode='biome',recolorQueue=[];
let keys=new Set(),lookDrag=null,stickDrag=null,axes={x:0,z:0},runTouch=false,wire=false;
const active=new Map();let queue=[],wanted=new Set(),fps=0,lastFrame=performance.now(),lastReplan=0,lastHUD=0;
let terrainSeamPlans=new Map(),terrainSegmentMap=new Map(),lastTerrainTileSignature='';
const distantMountainMeshes=new Map();
let distantMountainQueue=[],distantMountainWanted=new Set(),distantMountainBuilds=0;
let lastDistantMountainBuild=0,lastDistantMountainPlan=0;
const oceanMeshes=new Map();let oceanQueue=[],oceanWanted=new Set();
let oceanSurvey=null,oceanBuilt=0,oceanTriangles=0,lastOceanBuild=0;
let oceanShader=null,coastalTravelStatus=null;
const oceanMaterial=new THREE.MeshStandardMaterial({color:0x267b9d,roughness:.31,
 metalness:.04,side:THREE.DoubleSide,transparent:true,opacity:.94,depthWrite:true,
 emissive:0x092532,emissiveIntensity:.12});
oceanMaterial.onBeforeCompile=shader=>{
  // Zero-mean cosmetic waves: base physical surface remains precisely 0m.
  shader.uniforms.uOceanTime={value:0};
  shader.vertexShader='uniform float uOceanTime;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n transformed.y += 0.12 * sin(position.x * 0.003 + uOceanTime*0.65) * cos(position.z * 0.0027 + uOceanTime*0.42);');
  oceanShader=shader;
};
const terrainCliffMetrics=new Map();
let built=0,disposed=0,maxBuildMs=0,pendingCollision=0,bootReady=false,diagnostic=null;
const moveDebug={keydown:0,updates:0,blockedSlope:0,blockedUnloaded:0,lastIncline:null,lastInput:null};
let hydro=null,hydroOverlay=null,hydroShown=false,regionalHydro=null;
let planetHydrology=null,planetFlowOverlay=null,planetFlowShown=false;
let planetFlowStats=null;
let h52Worker=null,h52Result=null,h52Anchor=null;
let h521Worker=null,h521Result=null,h521Anchor=null,h521ReferenceMode=false;
let h522Worker=null,h522Result=null,h522Anchor=null,h522Overlay=null,h522Shown=false;
let h522Status={state:'idle',stage:'Ikke startet',error:null};
let pipelineAuditResult=null,globalTerrainCoverage=null,terrainPerspectiveReport=null;
let mountainViewIndex=0,mountainViewStatus={state:'idle',message:'Velg fjellmassiv'};
let h521Status={state:'idle',stage:'Ikke startet',error:null};
let h52Status={state:'idle',stage:'Ikke startet',error:null};
let coupled=null,coupledOverlay=null,coupledShown=false,guideStats=null,guideBuildMs=0;
let watershedConnectivity=null,climateHydrology=null,fluxMapMode='runoff';
let hydroMapData=null,hydroMapSelected=null,lastMapRender=0,hydroMapLayout=null;
let lastMapSignature='';
const hydroMapLayers={...DEFAULT_MAP_LAYERS};
const inspector={active:false,x:0,z:0,yaw:0,tilt:1.17,altitude:1400,
  wasCoupledShown:false,drag:null,renderedFrames:0,mapView:false,mapTheme:'hydrology'};
let defaultFog=null,lastInspectionStatus=0;
const terrainMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:1,metalness:0});
const fogColor=new THREE.Color(background);

function paint(height,direction=null,{orographic=false}={}){
  const c=new THREE.Color();
  if(planetColorMode!=='elevation'&&direction){
    const climate=climateSample(direction,{dayOfYear:climateDay,
      terrain:{heightMeters:height,land:height>=0},orographic});
    const [r,g,b]=biomeRGB(climate,{mode:planetColorMode});
    return c.setRGB(r,g,b);
  }
  if(height<0)return c.setRGB(.09,.25,.36);
  if(height<20)return c.setRGB(.66,.59,.39);
  if(height<350)return c.setRGB(.18,.36,.20).lerp(new THREE.Color(.33,.40,.22),Math.min(1,height/550));
  if(height<1100)return c.setRGB(.28,.38,.24).lerp(new THREE.Color(.43,.40,.33),Math.min(1,(height-350)/750));
  if(height<3100)return c.setRGB(.43,.40,.34).lerp(new THREE.Color(.59,.59,.57),Math.min(1,(height-1100)/2000));
  return c.setRGB(.65,.66,.65).lerp(new THREE.Color(.93,.94,.94),Math.min(1,(height-3100)/2000));
}
function heightFromLocal(x,y,z){return Math.hypot(x,R+y,z)-R}
function refreshGlobePalette(){
  if(!globeMesh)return;
  const positions=globeMesh.geometry.getAttribute('position');
  const colors=globeMesh.geometry.getAttribute('color');
  for(let i=0;i<positions.count;i++){
    const d=new THREE.Vector3().fromBufferAttribute(positions,i).normalize();
    const direction=[d.x,d.y,d.z];
    const c=paint(terrainHeight(direction),direction,{orographic:true});
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  colors.needsUpdate=true;
}
function updateSeasonalLighting(){
  const sun=solarDirection(climateDay,solarHour);
  const light=localLightEnvelope(frame?.direction??[0,0,1],
    climateDay,solarHour);
  const d=sun.direction;
  if(globeSunLamp){
    globeSunLamp.position.set(...d.map(v=>v*12));
    globeSunLamp.intensity=sunlightEnabled?2.65:2.0;
  }
  if(globeAmbient)globeAmbient.intensity=sunlightEnabled?.07:.65;
  if(groundSun&&frame){
    const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
    const local=[dot(d,frame.east),dot(d,frame.direction),dot(d,frame.north)];
    groundSun.position.set(...local.map(v=>v*4000));
    groundSun.intensity=sunlightEnabled?light.directLightIntensity:2.5;
  }
  if(groundAmbient)groundAmbient.intensity=sunlightEnabled?
    light.skyFillIntensity:2.0;
  if(sunlightEnabled&&scene&&frame){
    const day=light.skyBackgroundBlend;
    fogColor.setRGB(.014+.65*day,.025+.74*day,.045+.77*day);
  }else fogColor.setHex(background);
  lastSolarState={
    revision:POLAR_LIGHT_REVISION,dayOfYear:climateDay,
    solarHour,solarDeclinationDeg:sun.declinationDeg,
    unitSunDirection:sun.direction,
    referenceMeridianDegrees:sun.referenceMeridianDegrees,
    localSolarAltitudeDeg:light.altitudeDeg,
    localDaylightFactor:light.daylightFactor,
    globeAmbientIntensity:globeAmbient?.intensity??null,
    localAmbientIntensity:groundAmbient?.intensity??null,
    physicallySimulatedAtmosphere:false,
    renderedDayNight:sunlightEnabled,
    localDaylightOnTravel:autoLocalDaylightOnTravel,
    globalClockHour:solarHour
  };
}
function setSolarHour(hour,{manual=false}={}){
  if(manual)autoLocalDaylightOnTravel=false;
  solarHour=Math.max(0,Math.min(24,Number(hour)));
  $('climateHour').value=String(solarHour);
  $('climateHourText').textContent=solarHour.toFixed(0)+':00';
  updateSeasonalLighting();
  updateClimateReadout();
}
function setClimateMonth(month){
  const m=Math.max(1,Math.min(12,Math.round(Number(month))));
  climateDay=Math.round((m-.5)*365/12);
  $('climateMonth').value=String(m);
  $('climateMonthText').textContent=
    ['jan','feb','mar','apr','mai','jun','jul','aug','sep','okt','nov','des'][m-1]+
    ' · dag '+climateDay;
  recolorQueue=[...active.values()];
  refreshGlobePalette();
  updateSeasonalLighting();
  updateClimateReadout();
  if(planetFlowShown)refreshPlanetFlowOverlay();
  updateH52Display();updateH521Display();updateH522Display();
  if(inspector.active&&inspector.mapView&&
    ['biome','flux'].includes(inspector.mapTheme))renderInspectionMap();
}
function setPlanetColorMode(mode){
  if(!['biome','temperature','precipitation','elevation'].includes(mode))
    throw RangeError('Unsupported planet color mode');
  planetColorMode=mode;
  $('planetViewMode').value=mode;
  recolorQueue=[...active.values()];
  refreshGlobePalette();
  updateSeasonalLighting();
  updateClimateReadout();
  if(inspector.active&&inspector.mapView&&
    ['biome','flux'].includes(inspector.mapTheme))renderInspectionMap();
}
function tintMountainSurface(palette,vertices,n,normals){
  // Keep quantitative climate overlays readable: geology must not paint
  // arbitrary dark rock over the temperature or rainfall diagnostics.
  if(planetColorMode==='temperature'||planetColorMode==='precipitation')return;
  // P1.4.1: rock exposure follows real gradient, even below the alpine
  // snowline; world-space variations do not repeat at chunk boundaries.
  const rock=new THREE.Color(),ice=new THREE.Color(.92,.96,.99);
  const original=new THREE.Color();
  for(let i=0;i<n;i++){
    const x=vertices[3*i],y=vertices[3*i+1],z=vertices[3*i+2];
    const height=heightFromLocal(x,y,z);
    if(height<170)continue;
    const normalY=THREE.MathUtils.clamp(normals.getY(i),0,1);
    const exposed=exposedRockWeight(normalY,height);
    // P1.5.4A: intermediate (8–25°) hillsides need visible natural soil/
    // weathered-rock contrast. Earlier only >~25° faces changed from a
    // uniform green biome color, hiding real 100–1000m valley slopes.
    // All weights derive from physical mesh normals and sampled altitude;
    // they never displace geometry or re-route water.
    const weathering=THREE.MathUtils.smoothstep(1-normalY,.010,.19)*
      (.14+.22*THREE.MathUtils.smoothstep(height,700,2800));
    if(exposed<.01&&weathering<.01&&height<3500)continue;
    const direction=directionFromTangent(frame,x,z);
    const large=coherentPlanetNoise(direction,2700,9817);
    const fine=coherentPlanetNoise(direction,15500,9818);
    const variation=THREE.MathUtils.clamp(1+.31*large+.17*fine,.78,1.24);
    rock.setRGB(.26*variation,.27*variation,.29*variation);
    const snow=THREE.MathUtils.smoothstep(height,3500,6050)*
      (1-.72*exposed);
    original.setRGB(palette.getX(i),palette.getY(i),palette.getZ(i));
    original.lerp(rock,THREE.MathUtils.clamp(.96*exposed+
      weathering*(1-exposed),0,1));
    original.lerp(ice,.80*snow);
    palette.setXYZ(i,original.r,original.g,original.b);
  }
  palette.needsUpdate=true;
}
function refreshTerrainPalettes(){
  // Recolor IN PLACE. The original I1 geometry, indices, normals and
  // collision never need to be rebuilt just because a month changes.
  // Recreating each chunk's BufferGeometry caused visible frame spikes.
  for(let n=0;n<3&&recolorQueue.length;n++){
    const item=recolorQueue.shift();
    if(!item||!active.has(item.data.tile.id))continue;
    const colors=item.mesh.geometry.getAttribute('color');
    const coords=item.data.vertices,originalCount=coords.length/3;
    const buffer=colors.array;
    for(let i=0;i<originalCount;i++){
      const x=coords[3*i],y=coords[3*i+1],z=coords[3*i+2];
      const direction=directionFromTangent(frame,x,z);
      const c=paint(heightFromLocal(x,y,z),direction);
      buffer[3*i]=c.r;buffer[3*i+1]=c.g;buffer[3*i+2]=c.b;
    }
    tintMountainSurface(colors,coords,originalCount,item.mesh.geometry.getAttribute('normal'));
    // No skirt vertices exist in P1.3.1; all tessellated edge vertices
    // are ordinary terrain vertices and are recolored above.
    colors.needsUpdate=true;
  }
}
function setFirstPersonFovDegrees(value){
  firstPersonFovDeg=firstPersonVerticalFov(value);
  if(camera){camera.fov=firstPersonFovDeg;camera.updateProjectionMatrix()}
  if($('firstPersonFov'))$('firstPersonFov').value=String(firstPersonFovDeg);
  if($('firstPersonFovValue'))$('firstPersonFovValue').textContent=firstPersonFovDeg.toFixed(0)+'°';
  return firstPersonCameraMetrics(firstPersonFovDeg,camera?.aspect??innerWidth/innerHeight);
}
function updateClimateReadout(){
  if(!frame||!player)return;
  const focusLat=globe?globeLat*180/Math.PI:null;
  const direction=globe?directionAt(focusLat,90-globeRot*180/Math.PI):
    directionFromTangent(frame,player.x,player.z);
  const c=climateSample(direction,{dayOfYear:climateDay});
  $('climateReadout').textContent=(globe?'Globus '+c.latitudeDeg.toFixed(1)+'° · ':'')+c.biomeName+
    ' · '+c.monthlyTemperatureC.toFixed(1)+' °C'+
    ' · '+c.annualPrecipitationMm.toFixed(0)+' mm/år'+
    ' · daglys '+c.solar.daylightHours.toFixed(1)+' t'+
    ' · solhøyde '+localLightEnvelope(direction,climateDay,solarHour).altitudeDeg.toFixed(1)+'°'+
    (c.land?'':' · isindikator '+(100*c.seaIceFraction).toFixed(0)+' %')+
    ' · '+c.wind.band;
}

function terrainGeometry(m){
  const {vertices,indices,tile,segments}=m;
  const n=vertices.length/3,v=[],colors=[],idx=Array.from(indices);
  for(let i=0;i<n;i++){
    const x=vertices[3*i],y=vertices[3*i+1],z=vertices[3*i+2];
    const d=directionFromTangent(frame,x,z);
    v.push(x,y,z);const c=paint(heightFromLocal(x,y,z),d);colors.push(c.r,c.g,c.b);
  }
  // All boundaries use real sampled stitching to their neighboring tile
  // edges, so no artificial dark/vertical skirt geometry is rendered.
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(idx);g.computeVertexNormals();
  // Physics still uses the unchanged elevation field and base collision
  // grid; only steep distant tiles receive analytical gradient normals.
  if(m.analyticCliffNormals){
    const normals=g.getAttribute('normal');
    for(let i=0;i<n;i++){
      const normal=physicalTerrainNormal(vertices[3*i],vertices[3*i+2],analyticGround,48);
      normals.setXYZ(i,...normal);
    }
    normals.needsUpdate=true;
  }
  // Reuse identical slope/snow tint when seasons recolor the same mesh.
  tintMountainSurface(g.getAttribute('color'),vertices,n,g.getAttribute('normal'));
  return g;
}
function contains(tile,x,z){return x>=tile.x-1e-5&&x<=tile.x+tile.size+1e-5&&z>=tile.z-1e-5&&z<=tile.z+tile.size+1e-5}
function findGround(x,z){
  let best=null,smallest=Infinity;
  for(const {data} of active.values()){
    if(data.tile.size>=smallest||!contains(data.tile,x,z))continue;
    const y=meshGroundY(data,x,z);
    if(y!==null){smallest=data.tile.size;best={y,size:smallest}}
  }
  return best;
}
function analyticGround(x,z){
  const dir=directionFromTangent(frame,x,z);
  return worldToTangent(frame,dir,terrainHeight(dir))[1];
}
function makeMesh(tile){
  // The original regular grid remains at the start of the stitched vertices,
  // retaining exact collision and local player physics on the same heightfield.
  const start=performance.now();
  const segments=terrainSegmentMap.get(tile.id)??terrainLodSegments(tile,
    terrainHeight(directionFromTangent(frame,tile.x+tile.size/2,tile.z+tile.size/2)));
  const seam=terrainSeamPlans.get(tile.id)??buildTerrainSeamPlan(tile,segments,[tile],()=>segments);
  const regular=tileMesh(frame,tile,segments);
  const data=stitchTerrainTileBorders(regular,seam,
    (x,z)=>tangentPosition(frame,x,z));
  const cliff=terrainCliffMetrics.get(tile.id);
  // Restrict expensive geodetic gradient normals to real nearby cliffs.
  // Distant broad tiles retain geometry-derived normals for phone budgets.
  data.analyticCliffNormals=Boolean(cliff&&tile.size>=512&&
    tile.size<=4096&&tile.distance<=13000&&
    (cliff.maxGradient>.85||cliff.maxCurvatureMeters>165));
  const geom=terrainGeometry(data),mesh=new THREE.Mesh(geom,terrainMat);
  mesh.frustumCulled=true;mesh.material.wireframe=wire;
  scene.add(mesh);active.set(tile.id,{data,mesh,seamSignature:seam.signature});built++;
  maxBuildMs=Math.max(maxBuildMs,performance.now()-start);
}
function clearDistantMountainTiles(){
  for(const mesh of distantMountainMeshes.values()){
    scene?.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
  }
  distantMountainMeshes.clear();
  distantMountainQueue=[];distantMountainWanted.clear();
  lastDistantMountainPlan=0;
}
function planDistantMountainTiles(){
  // Summits beyond the near 64m–16km quadtree are not generated at all by
  // selectTiles(). Select geographically real, skyline-visible anchors.
  if(!frame||!player||inspector.active)return;
  const playerD=directionFromTangent(frame,player.x,player.z);
  const h=terrainHeight(playerD);
  const near=terrainVisibilitySettings(h,{touch:window.matchMedia?.('(pointer: coarse)')?.matches??false});
  const touch=window.matchMedia?.('(pointer: coarse)')?.matches??false;
  const candidates=selectDistantMountainLandmarks(playerD,h+1.72,{
    nearTerrainRadiusMeters:near.viewRadiusMeters,maxPatches:touch?2:6
  });
  distantMountainWanted=new Set(candidates.map(c=>c.id));
  for(const [key,mesh] of distantMountainMeshes){
    if(distantMountainWanted.has(key))continue;
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();
    distantMountainMeshes.delete(key);
  }
  distantMountainQueue=candidates.filter(c=>!distantMountainMeshes.has(c.id));
  lastDistantMountainPlan=performance.now();
}
function processDistantMountainQueue(){
  if(!bootReady||travelLoading||globe||inspector.active||
     !distantMountainQueue.length||performance.now()-lastDistantMountainBuild<450)return;
  const c=distantMountainQueue.shift();
  if(!distantMountainWanted.has(c.id)||distantMountainMeshes.has(c.id))return;
  const patch=buildDistantMountainPatch(frame,c);
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.BufferAttribute(patch.positions,3));
  const colors=new Float32Array(patch.elevations.length*3);
  const d=patch.unitDirections;
  const haze=THREE.MathUtils.clamp(c.distanceMeters/680000,.16,.56);
  const diffuse=new THREE.Color();
  for(let i=0;i<patch.elevations.length;i++){
    diffuse.copy(paint(patch.elevations[i],[d[3*i],d[3*i+1],d[3*i+2]]));
    diffuse.lerp(fogColor,haze);
    colors[3*i]=diffuse.r;colors[3*i+1]=diffuse.g;colors[3*i+2]=diffuse.b;
  }
  geom.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geom.setIndex(new THREE.BufferAttribute(patch.indices,1));
  geom.computeVertexNormals();
  // No artificial elevation or visual camera curvature correction.
  // Fog is already applied once in per-vertex atmospheric color; disable
  // exp2 here because it otherwise erases a 220km summit completely.
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,
    side:THREE.DoubleSide,fog:false});
  const mesh=new THREE.Mesh(geom,mat);mesh.frustumCulled=true;
  scene.add(mesh);distantMountainMeshes.set(c.id,mesh);
  distantMountainBuilds++;
  lastDistantMountainBuild=performance.now();
}
function clearOceanTiles(){
  for(const mesh of oceanMeshes.values()){
    scene?.remove(mesh);mesh.geometry.dispose();
  }
  oceanMeshes.clear();oceanWanted.clear();oceanQueue=[];
  oceanSurvey=null;oceanTriangles=0;
}
function planOceanTiles(){
  if(!frame||!player||inspector.active)return;
  const dir=directionFromTangent(frame,player.x,player.z);
  const h=terrainHeight(dir);
  const touch=window.matchMedia?.('(pointer: coarse)')?.matches??false;
  const selected=selectOceanTiles(frame,h+1.72,{touch});
  oceanSurvey=selected.survey;
  const next=new Set(selected.tiles.map(t=>t.id));oceanWanted=next;
  for(const [id,mesh] of oceanMeshes){
    if(next.has(id))continue;
    oceanTriangles-=mesh.userData.wetTriangles;
    scene.remove(mesh);mesh.geometry.dispose();oceanMeshes.delete(id);
  }
  oceanQueue=selected.tiles.filter(t=>!oceanMeshes.has(t.id));
}
function processOceanQueue(){
  if(!bootReady||travelLoading||globe||inspector.active||!oceanQueue.length||
    performance.now()-lastOceanBuild<115)return;
  const tile=oceanQueue.shift();
  if(!oceanWanted.has(tile.id)||oceanMeshes.has(tile.id))return;
  const g=buildOceanTileGeometry(frame,tile);
  if(g.wetTriangleCount>0){
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.BufferAttribute(g.positions,3));
    geom.setIndex(new THREE.BufferAttribute(g.indices,1));
    geom.computeVertexNormals();
    const mesh=new THREE.Mesh(geom,oceanMaterial);
    mesh.userData={wetTriangles:g.wetTriangleCount,
      coastlineClippedTriangles:g.shorelineClippedTriangleCount};
    mesh.frustumCulled=true;
    scene.add(mesh);oceanMeshes.set(tile.id,mesh);
    oceanTriangles+=g.wetTriangleCount;oceanBuilt++;
  }
  lastOceanBuild=performance.now();
}
function clearTiles(){
  clearDistantMountainTiles();
  clearOceanTiles();
  for(const {mesh} of active.values()){scene.remove(mesh);mesh.geometry.dispose();disposed++}
  active.clear();queue=[];wanted.clear();
  terrainSeamPlans.clear();terrainSegmentMap.clear();terrainCliffMetrics.clear();
  lastTerrainTileSignature='';
}
function planTiles(){
  const x=inspector.active?inspector.x:player.x,z=inspector.active?inspector.z:player.z;
  const height=terrainHeight(directionFromTangent(frame,x,z));
  // Old 22–38km cap truncated the actual landscape before the horizon,
  // producing a near-horizontal polygon edge even at 2.5km altitude.
  // Stream a coarse REAL heightfield to 68–96km on desktop, with the same
  // analytic tangent positions and physical sea/land heights.
  const terrainView=terrainVisibilitySettings(height,{touch:window.matchMedia?.('(pointer: coarse)')?.matches??false});
  const list=selectTiles(x,z,terrainView.viewRadiusMeters);
  // An unchanged quadtree must not rebuild its stitching every 220ms.
  const signature=list.map(t=>t.id).sort().join('|');
  if(signature===lastTerrainTileSignature)return;
  planDistantMountainTiles();
  planOceanTiles();
  lastTerrainTileSignature=signature;
  const nextSegments=new Map();
  for(const tile of list){
    const direction=directionFromTangent(frame,tile.x+tile.size/2,tile.z+tile.size/2);
    let roughness=terrainCliffMetrics.get(tile.id);
    if(!roughness){
      roughness=cliffTileMetrics(tile,analyticGround);
      terrainCliffMetrics.set(tile.id,roughness);
    }
    nextSegments.set(tile.id,refinedCliffSegments(tile,terrainHeight(direction),roughness));
  }
  const segmentsForTile=tile=>nextSegments.get(tile.id);
  const nextSeams=new Map(list.map(tile=>[tile.id,
    buildTerrainSeamPlan(tile,segmentsForTile(tile),list,segmentsForTile)]));
  const ids=new Set(list.map(t=>t.id));wanted=ids;
  terrainSegmentMap=nextSegments;terrainSeamPlans=nextSeams;
  for(const [id,r] of active){
    // When another level of detail crosses an edge, rebuild this tile's
    // border only. Stale seam plans would reopen the black T-junctions.
    if(!ids.has(id)||r.seamSignature!==nextSeams.get(id)?.signature){
      scene.remove(r.mesh);r.mesh.geometry.dispose();active.delete(id);disposed++;
    }
  }
  queue=list.filter(t=>!active.has(t.id));
  // Missing tiles can briefly expose sky while streaming. Loaded adjacent
  // surfaces are watertight without skirts or fake collision triangles.
}
function processQueue(){
  const started=performance.now();let done=0;
  while(queue.length&&done<2&&performance.now()-started<8){
    const t=queue.shift();if(!wanted.has(t.id)||active.has(t.id))continue;
    makeMesh(t);done++;
  }
  if(travelLoading){
    const near=selectTiles(player.x,player.z).filter(t=>t.distance<100);
    const completed=near.filter(t=>active.has(t.id)).length;
    travelState={...travelState,state:'loading',
      message:'Laster nærliggende terreng',
      progress:{loaded:completed,total:near.length}};
    if(near.length&&completed===near.length&&findGround(player.x,player.z)){
      travelLoading=false;
      if(mountainViewStatus.state==='loading')
        mountainViewStatus={...mountainViewStatus,state:'arrived',
          message:'Fjellutsikt lastet – '+(mountainViewStatus.provinceId??mountainViewStatus.massifId)};
      travelState={...travelState,state:'arrived',message:'Spilleren er på valgt posisjon',
        progress:{loaded:completed,total:near.length}};
      notifyTravel('Spiller ankom '+globeSelection?.latitudeDegrees?.toFixed(3)+'° / '+
        globeSelection?.longitudeDegrees?.toFixed(3)+'°');
    }
  }
  processDistantMountainQueue();
  processOceanQueue();
  if(!bootReady){
    const nearby=[...wanted].filter(id=>{
      const t=active.get(id)?.data.tile??queue.find(a=>a.id===id);
      return t&&t.distance<100;
    });
    const completed=nearby.filter(id=>active.has(id)).length;
    if(nearby.length){
      boot.advance('terrain',Math.min(97,50+Math.floor(47*completed/nearby.length)),
        'Genererer nærliggende terreng: '+completed+' / '+nearby.length+' områder');
    }
    if(nearby.length&&completed===nearby.length&&findGround(player.x,player.z)){
      bootReady=true;
      boot.complete('Lokalt terreng klart. Globalt terreng lastes videre dynamisk.');
    }
  }
}
function rebase(){
  // Re-anchor CPU Float64 ECEF -> local frame before GPU coordinates grow.
  if(inspector.active)setInspection(false);
  const newDirection=directionFromTangent(frame,player.x,player.z);
  frame=createTangentFrame(newDirection);player.x=0;player.z=0;
  // The sun is defined in ECEF: recalculate its tangent-space direction
  // whenever the local camera origin is re-anchored.
  updateSeasonalLighting();
  clearCoupledOverlay();
  clearH522Overlay();
  clearTiles();planTiles();
}
function updatePlayer(dt){
  if(globe||travelLoading)return;
  moveDebug.updates++;
  let mx=0,mz=0;
  if(keys.has('a'))mx-=1;if(keys.has('d'))mx+=1;
  if(keys.has('w'))mz+=1;if(keys.has('s'))mz-=1;
  mx+=axes.x;mz+=axes.z;
  const len=Math.hypot(mx,mz);
  if(len>.001){
    moveDebug.lastInput={mx,mz,dt};
    const speed=keys.has('shift')||runTouch?5:2.8;
    const {dx:sx,dz:sz}=localMoveDelta(mx,mz,player.yaw,speed,dt);
    const nextX=player.x+sx,nextZ=player.z+sz,ground=findGround(nextX,nextZ);
    const here=findGround(player.x,player.z);
    moveDebug.lastAttempt={x:player.x,z:player.z,nextX,nextZ,sx,sz,mx,mz,yaw:player.yaw,speed,cosYaw:Math.cos(player.yaw),sinYaw:Math.sin(player.yaw),here,ground,active:active.size,dt};
    if(ground&&here){
      const incline=(ground.y-here.y)/Math.max(1e-3,Math.hypot(sx,sz));
      moveDebug.lastIncline=incline;
      if(incline<1.0){player.x=nextX;player.z=nextZ}else moveDebug.blockedSlope++;
    }else {pendingCollision++;moveDebug.blockedUnloaded++}
  }
  if(player.verticalOffset>0||player.verticalSpeed>0){
    player.verticalSpeed-=9.81*dt;
    player.verticalOffset+=player.verticalSpeed*dt;
    if(player.verticalOffset<0){player.verticalOffset=0;player.verticalSpeed=0}
  }
  if(Math.hypot(player.x,player.z)>3400){rebase()}
}
function jump(){
  if(globe||player.verticalOffset>0||!findGround(player.x,player.z))return;
  player.verticalSpeed=Math.sqrt(2*9.81*1.1);
  player.verticalOffset=.001;
}
function updateInspectionCamera(dt){
  if(!inspector.active)return;
  let mx=0,mz=0;
  if(keys.has('a')||keys.has('arrowleft'))mx--;
  if(keys.has('d')||keys.has('arrowright'))mx++;
  if(keys.has('w')||keys.has('arrowup'))mz++;
  if(keys.has('s')||keys.has('arrowdown'))mz--;
  const next=panInspection(inspector,inspector.yaw,mx,mz,inspector.altitude,dt,
    {fast:keys.has('shift')||runTouch,
      maxOffsetMeters:watershedConnectivity?.parentSpanMeters/2-1200||6900});
  inspector.x=next.x;inspector.z=next.z;
  if(keys.has('q'))inspector.altitude=zoomInspection(inspector.altitude,-dt*2.6);
  if(keys.has('e'))inspector.altitude=zoomInspection(inspector.altitude,dt*2.6);
  const ground=analyticGround(inspector.x,inspector.z);
  const radius=inspector.altitude/Math.tan(inspector.tilt);
  inspectionCamera.position.set(
    inspector.x-Math.sin(inspector.yaw)*radius,
    ground+inspector.altitude,
    inspector.z-Math.cos(inspector.yaw)*radius);
  inspectionCamera.lookAt(inspector.x,ground,inspector.z);
  inspector.renderedFrames++;
  if(performance.now()-lastInspectionStatus>300){
    lastInspectionStatus=performance.now();
    $('inspectionView').textContent=
      'Høyde: '+Math.round(inspector.altitude)+' m   Retning: '+
        Math.round((inspector.yaw*180/Math.PI+360)%360)+'°'+
      '\nUtsnitt X / Z: '+inspector.x.toFixed(0)+' / '+inspector.z.toFixed(0)+' m'+
      '\nElvesegmenter: '+(guideStats?.drapedSegments??0)+
      ' · Piler: '+(guideStats?.arrows??0)+
      '\nRegionpasseringer: '+(coupled?.summary.crossRegionReaches??0)+
      ' · Klyngepasseringer: '+(watershedConnectivity?.summary.crossClusterRunoffLinks??0)+
      ' · Generering: '+guideBuildMs.toFixed(0)+' ms'+
      ((coupled?.riverEdges.length??0)===0?'\nÅpne grenser: ingen klassifiserte elver her – kun avrenning.':'');
  }
}
function updateCamera(){
  if(oceanShader)oceanShader.uniforms.uOceanTime.value=performance.now()/1000;
  if(globe)return;
  const foot=findGround(player.x,player.z);
  const groundY=foot?.y??analyticGround(player.x,player.z);
  const y=groundY+1.72+player.verticalOffset;
  // Thin high-altitude air reveals distant real mountain geometry. This
  // only changes atmospheric visibility, never terrain or collision.
  if(defaultFog)defaultFog.density=terrainVisibilitySettings(groundY).fogDensity;
  camera.position.set(player.x,y,player.z);
  const cp=Math.cos(player.pitch);
  camera.lookAt(camera.position.x+Math.sin(player.yaw)*cp,
    camera.position.y+Math.sin(player.pitch),
    camera.position.z+Math.cos(player.yaw)*cp);
}
function globeGeometry(){
  // Physical continental relief spans 50–3000km: the original 128×96
  // globe undersampled many folded uplands between mountain provinces.
  // Preserve lighter geometry on touch devices for mobile WebGL budgets.
  const touch=window.matchMedia?.('(pointer: coarse)')?.matches??false;
  const compact=touch||window.innerWidth<800;
  const geom=new THREE.SphereGeometry(3,compact?128:192,compact?96:144);
  const pos=geom.attributes.position,cols=new Float32Array(pos.count*3);
  for(let i=0;i<pos.count;i++){
    const d=new THREE.Vector3().fromBufferAttribute(pos,i).normalize();
    const h=terrainSample([d.x,d.y,d.z]).heightMeters;
    // Display exaggeration ONLY. Physical R/terrain/collision are unchanged.
    const radius=globeDisplayRadius(h);
    pos.setXYZ(i,d.x*radius,d.y*radius,d.z*radius);
    const c=paint(h,[d.x,d.y,d.z],{orographic:true});cols[3*i]=c.r;cols[3*i+1]=c.g;cols[3*i+2]=c.b;
  }
  pos.needsUpdate=true;
  geom.computeVertexNormals();geom.computeBoundingSphere();
  geom.setAttribute('color',new THREE.BufferAttribute(cols,3));
  return geom;
}
function ensureHydrologyOverlay(){
  if(hydroOverlay||!globeMesh)return;
  const started=performance.now();
  // Every terrestrial point still drains to a receiver. A displayed river
  // needs upstream land area, not merely a drainage link.
  hydro=hydro??buildCalibratedEarthHydrology(32,{
    minUpstreamLandCells:8,minCatchmentKm2:28000,
    tributaryCells:20,mainstemCells:60
  });
  const group=new THREE.Group();
  const appearances={
    minor:{color:0x81b4bd,opacity:.50},
    tributary:{color:0x73d2e8,opacity:.76},
    mainstem:{color:0xa0f0ff,opacity:1}
  };
  for(const kind of ['minor','tributary','mainstem']){
    const positions=[];
    for(const edge of hydro.drainage.riverEdges){
      if(edge.riverClass!==kind)continue;
      for(const d of [edge.fromDirection,edge.toDirection])
        positions.push(d[0]*3.035,d[1]*3.035,d[2]*3.035);
    }
    if(!positions.length)continue;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const look=appearances[kind];
    group.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
      color:look.color,transparent:look.opacity<1,opacity:look.opacity,
      depthTest:false
    })));
  }
  const lakeVerts=[];
  for(const lake of hydro.drainage.lakeBasins){
    const v=lake.centerDirection;
    lakeVerts.push(v[0]*3.045,v[1]*3.045,v[2]*3.045);
  }
  const lg=new THREE.BufferGeometry();
  lg.setAttribute('position',new THREE.Float32BufferAttribute(lakeVerts,3));
  group.add(new THREE.Points(lg,new THREE.PointsMaterial({
    color:0x35b8e9,size:5,sizeAttenuation:false,depthTest:false
  })));
  globeMesh.add(group);
  hydroOverlay=group;
  $('report').textContent=JSON.stringify({
    hydrology:drainageSummary(hydro.drainage),
    calibratedNetwork:calibratedSummary(hydro.drainage),
    model:'Continental drainage guides; not local river meshes or verified lake shores',
    buildMs:Math.round(performance.now()-started)
  },null,2);
}
/* H.5.2 runs the 64km→32km drainage model in a dedicated worker, so
 * the actual game renderer continues to respond during calculation. */
function updateH52Display(){
  const target=$('h52Info');
  if(!target)return;
  target.hidden=h52Status.state==='idle';
  const month=Number($('climateMonth').value),m=h52Result?.months?.[month-1];
  if(h52Status.state==='error'){
    target.textContent='H.5.2: Beregningsfeil · '+h52Status.error;
  }else if(!m){
    target.textContent='H.5.2 · '+h52Status.stage+
      '\nResultatet beregnes i egen tråd. Spillet fortsetter å kjøre.';
  }else{
    target.textContent='H.5.2 · foreldreområde 64 km → barnenett 32 km'+
      '\n'+['Jan','Feb','Mar','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Des'][month-1]+
      ' · internt avløp: '+(m.internallyGeneratedM3/1e6).toFixed(2)+' mill. m³'+
      ' · innstrøm: '+(m.externalInletM3/1e6).toFixed(2)+' mill. m³'+
      '\nUtløp: '+(m.childTerminalM3/1e6).toFixed(2)+' mill. m³'+
      ' · '+m.positiveInletGates+' aktive innløp, budsjettfeil '+
      m.relativeChildBudgetError.toExponential(1)+
      '\nVIKTIG: Utenfor 64 km er tilsig ennå ukjent. Disse er modellerte'+
      ' volumer, IKKE fysiske elver eller nye vannflater.';
  }
}
function requestH52(){
  const anchor=directionFromTangent(frame,player.x,player.z);
  if(h52Status.state==='running')return {...h52Status};
  if(h52Status.state==='ready'&&Array.isArray(h52Anchor)&&
     anchor.reduce((sum,v,i)=>sum+v*h52Anchor[i],0)>1-1e-12)
    return {...h52Status};
  h52Anchor=anchor;
  h52Status={state:'running',stage:'Starter regional hydrologiberegning',error:null};
  h52Result=null;updateH52Display();
  try{
    h52Worker?.terminate();
    h52Worker=new Worker(new URL('./hydrology-h52.worker.mjs',import.meta.url),
      {type:'module'});
    h52Worker.addEventListener('message',({data})=>{
      if(data?.type==='stage'){
        h52Status={state:'running',stage:data.stage,error:null};
      }else if(data?.type==='result'){
        h52Result={summary:data.summary,months:data.months,gates:data.gates,
          durationMs:data.durationMs};
        h52Status={state:'ready',stage:'Ferdig · ekte numerisk beregning',error:null};
        if(inspector.active&&inspector.mapView)renderInspectionMap();
      }else if(data?.type==='error'){
        h52Status={state:'error',stage:'Feil',error:data.message};
        $('error').textContent='H.5.2: '+data.message;
      }
      updateH52Display();
    });
    h52Worker.addEventListener('error',error=>{
      h52Status={state:'error',stage:'Feil i arbeidstråd',
        error:error.message??String(error)};
      $('error').textContent='H.5.2 worker: '+h52Status.error;
      updateH52Display();
    });
    h52Worker.postMessage({type:'start',
      anchorDirection:h52Anchor});
  }catch(error){
    h52Status={state:'error',stage:'Kunne ikke starte',error:String(error)};
    updateH52Display();
  }
  return {...h52Status};
}

function clearH522Overlay(){
  if(!h522Overlay)return;
  scene.remove(h522Overlay);
  for(const line of h522Overlay.children){
    line.geometry.dispose();
    line.material.dispose();
  }
  h522Overlay=null;h522Shown=false;
}
function displayH522Overlay(data){
  clearH522Overlay();
  if(!data?.corridors?.length)return;
  const sourceFrame=createTangentFrame(data.anchorDirection);
  const groups=new Map([['main',[]],['tributary',[]],['headwater',[]]]);
  // Curves are strictly topographic diagnostic centerlines at y+1.5m.
  // DO NOT interpret these as real free surfaces or incised riverbeds.
  for(const corridor of data.corridors){
    const positions=groups.get(corridor.category)??groups.get('headwater');
    for(let i=1;i<corridor.samples.length;i++){
      for(const s of [corridor.samples[i-1],corridor.samples[i]]){
        const dir=directionFromTangent(sourceFrame,s.x,s.z);
        const [x,y,z]=worldToTangent(frame,dir,s.terrainY+1.5);
        positions.push(x,y,z);
      }
    }
  }
  h522Overlay=new THREE.Group();
  for(const [name,positions] of groups){
    if(!positions.length)continue;
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    const color=name==='main'?0x00efff:name==='tributary'?0x32a4ec:0x82c2db;
    const line=new THREE.LineSegments(geom,new THREE.LineBasicMaterial({
      color,transparent:true,opacity:.92,depthTest:true
    }));
    line.frustumCulled=false;
    h522Overlay.add(line);
  }
  scene.add(h522Overlay);
  h522Shown=true;
}
function travelToLocalRiverCorridor(){
  if(h522Status.state!=='ready'||!h522Result?.corridors?.length)
    return {success:false,reason:'Ingen vannførende elvekorridor er beregnet her. Bruk globusreise til et våtere område først.'};
  const origin=directionFromTangent(frame,player.x,player.z);
  const sourceFrame=createTangentFrame(h522Result.anchorDirection);
  let best=null,bestDistance=Infinity;
  for(const c of h522Result.corridors){
    const point=c.samples[0];
    if(!(point.terrainY>0))continue;
    const dir=directionFromTangent(sourceFrame,point.x,point.z);
    const dot=origin.reduce((s,v,i)=>s+v*dir[i],0);
    const distance=R*Math.acos(Math.min(1,Math.max(-1,dot)));
    if(distance<bestDistance){bestDistance=distance;best={point,dir,segment:c};}
  }
  if(!best)return {success:false,reason:'Ingen trygg landbasert elvekorridor tilgjengelig'};
  const selected=setGlobeSelection(best.dir);
  if(!selected.valid)return {success:false,reason:selected.reason};
  const travel=travelToSelectedGlobePoint();
  if(!travel.success)return travel;
  displayH522Overlay(h522Result);
  updateH522Display();
  notifyTravel('H.5.2.2: reiser til nærmeste beregnede elvekorridor');
  return {...travel,selectedRiverFromNode:best.segment.from,
    monthlyDischargeM3s:best.segment.dischargeM3s,distanceMeters:bestDistance,
    note:'Utpekt diagnostisk dreneringslenke, ikke fysisk gravd elv'};
}

let nextGlobalProvinceIndex=1;
function travelToNextGlobalProvince(){
  const view=globalProvinceView(nextGlobalProvinceIndex);
  if(!view.success){
    mountainViewStatus={state:'error',message:view.reason,provinceId:view.provinceId};
    return {success:false,...mountainViewStatus};
  }
  const selected=setGlobeSelection(view.direction);
  if(!selected.valid)return {success:false,reason:selected.reason};
  const travel=travelToSelectedGlobePoint();
  if(!travel.success)return travel;
  nextGlobalProvinceIndex=(nextGlobalProvinceIndex+1)%GLOBAL_RELIEF_PROVINCES.length;
  player.yaw=view.yaw;
  player.pitch=view.pitch;
  mountainViewStatus={
    state:'loading',provinceId:view.provinceId,continentId:view.continentId,
    provinceKind:view.provinceKind,
    viewpointElevationMeters:view.viewpointElevationMeters,
    ridgeElevationMeters:view.targetElevationMeters,
    distanceFromRidgeMeters:view.distanceMeters,
    verticalReliefMeters:view.verticalReliefMeters,
    viewpointSlope:view.slope,
    lineOfSightLikely:view.lineOfSightLikely,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    message:'Laster global geologisk provins '+view.provinceId+
      ' ('+view.provinceKind+') · utsikt '+view.viewpointElevationMeters.toFixed(0)+
      ' m · kjede '+view.targetElevationMeters.toFixed(0)+
      ' m · avstand '+(view.distanceMeters/1000).toFixed(1)+' km'
  };
  if($('mountainInfo')){
    $('mountainInfo').hidden=false;
    $('mountainInfo').textContent=mountainViewStatus.message;
  }
  notifyTravel(mountainViewStatus.message);
  return {success:true,...mountainViewStatus};
}
function travelToRuggedMountainVista(){
  const view=selectRuggedMountainVista();
  if(!view.success){
    mountainViewStatus={state:'error',message:view.reason};
    return {success:false,...mountainViewStatus};
  }
  const selected=setGlobeSelection(view.direction);
  if(!selected.valid)return {success:false,reason:selected.reason};
  const travel=travelToSelectedGlobePoint();
  if(!travel.success)return travel;
  player.yaw=view.yaw;player.pitch=view.pitch;
  mountainViewStatus={
    state:'loading',massifId:view.mainMassifId,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    mountainVisualRevision:MOUNTAIN_VISUAL_REV,
    viewpointElevationMeters:view.viewpointElevationMeters,
    ridgeElevationMeters:view.targetElevationMeters,
    distanceFromRidgeMeters:view.distanceToRidgeMeters,
    verticalReliefMeters:view.verticalReliefMeters,
    viewpointSlope:view.slope,
    lineOfSightLikely:view.lineOfSightLikely,
    message:'Laster fysisk P1.3-fjellandskap · utsiktskote '+
      view.viewpointElevationMeters.toFixed(0)+' m · fjellrygg '+
      view.targetElevationMeters.toFixed(0)+' m · relieff '+
      view.verticalReliefMeters.toFixed(0)+' m · avstand '+
      (view.distanceToRidgeMeters/1000).toFixed(1)+' km'
  };
  if($('mountainInfo')){
    $('mountainInfo').hidden=false;
    $('mountainInfo').textContent=mountainViewStatus.message;
  }
  notifyTravel(mountainViewStatus.message);
  return {success:true,...mountainViewStatus};
}
function focusHighestSummitOnGlobe(){
  const summit=inspectHighestSummit();
  // Focus the genuine summit location, not a separately rendered fake peak.
  globeRot=Math.atan2(summit.direction[0],summit.direction[2]);
  globeLat=Math.asin(summit.direction[1]);
  if(!globe)setGlobe(true);
  const selected=setGlobeSelection(summit.direction);
  mountainViewStatus={
    state:'globe',massifId:summit.mainMassifId,
    summitElevationMeters:summit.heightMeters,
    referenceMeters:summit.referenceMeters,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    mountainVisualRevision:MOUNTAIN_VISUAL_REV,
    message:'Globus: høyeste målte topp · kote '+summit.heightMeters.toFixed(0)+
      ' m · referanse '+summit.referenceMeters.toFixed(0)+' m'
  };
  if($('mountainInfo')){
    $('mountainInfo').hidden=false;
    $('mountainInfo').textContent=mountainViewStatus.message;
  }
  return {success:selected.valid,...mountainViewStatus,
    markerPhysical:true,globalMeshUsesVisualExaggeration:true};
}
function travelToHighestSummitView(){
  const view=selectHighestSummitView();
  if(!view.success){
    mountainViewStatus={state:'error',message:view.reason};
    return {success:false,...mountainViewStatus};
  }
  const selected=setGlobeSelection(view.direction);
  if(!selected.valid)return {success:false,reason:selected.reason};
  const result=travelToSelectedGlobePoint();
  if(!result.success)return result;
  player.yaw=view.yaw;
  player.pitch=view.pitch;
  mountainViewStatus={
    state:'loading',massifId:view.mainMassifId,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    mountainVisualRevision:MOUNTAIN_VISUAL_REV,
    viewpointElevationMeters:view.viewpointElevationMeters,
    summitElevationMeters:view.summitElevationMeters,
    referenceMeters:view.referenceMeters,
    distanceFromSummitMeters:view.distanceToSummitMeters,
    viewpointSlope:view.slope,
    actualLineOfSightValidated:false,
    message:'Laster nærutsikt M0 · topp '+view.summitElevationMeters.toFixed(0)+
      ' m · avstand '+(view.distanceToSummitMeters/1000).toFixed(1)+
      ' km · utsiktskote '+view.viewpointElevationMeters.toFixed(0)+' m'
  };
  if($('mountainInfo')){
    $('mountainInfo').hidden=false;
    $('mountainInfo').textContent=mountainViewStatus.message;
  }
  notifyTravel(mountainViewStatus.message);
  return {success:true,...mountainViewStatus};
}

function travelToNextMountainView(){
  const structures=mountainStructureDiagnostics();
  const massif=structures.massifs[mountainViewIndex%structures.massifs.length];
  mountainViewIndex++;
  // The original 85–175 km M0 viewpoints cannot show a mountain through
  // the local renderer. Use the verified P1.3 physical vista instead.
  if(massif.id==='M0')return travelToRuggedMountainVista();
  // Seek a moderately sloped viewpoint in the same real terrain field,
  // avoiding artificial flat platforms and unsafe ocean destinations.
  const base=createTangentFrame(massif.direction);
  let best=null,score=Infinity;
  for(const radius of [85000,125000,175000]){
    for(let i=0;i<12;i++){
      const theta=i*Math.PI*2/12;
      const x=Math.cos(theta)*radius,z=Math.sin(theta)*radius;
      const dir=directionFromTangent(base,x,z);
      const terrain=terrainSample(dir);
      if(!terrain.land||terrain.heightMeters<50||terrain.heightMeters>3400)continue;
      const local=createTangentFrame(dir);
      const east=terrainHeight(directionFromTangent(local,250,0));
      const north=terrainHeight(directionFromTangent(local,0,250));
      const slope=Math.max(Math.abs(east-terrain.heightMeters),
        Math.abs(north-terrain.heightMeters))/250;
      if(slope>.28)continue;
      const candidateScore=slope*3+Math.abs(terrain.heightMeters-1300)/3800+
        radius/950000;
      if(candidateScore<score){
        score=candidateScore;
        best={direction:dir,elevationMeters:terrain.heightMeters,
          distanceFromMassifMeters:radius,slope};
      }
    }
  }
  if(!best){
    mountainViewStatus={state:'error',message:'Ingen egnet landbasert utsikt funnet ved '+massif.id};
    return {success:false,...mountainViewStatus};
  }
  const selected=setGlobeSelection(best.direction);
  if(!selected.valid)return {success:false,reason:selected.reason};
  const travel=travelToSelectedGlobePoint();
  if(!travel.success)return travel;
  // Aim the real first-person camera toward the physical mountain core.
  const e=massif.direction.reduce((s,v,i)=>s+v*frame.east[i],0);
  const n=massif.direction.reduce((s,v,i)=>s+v*frame.north[i],0);
  player.yaw=Math.atan2(e,n);
  player.pitch=.12;
  mountainViewStatus={
    state:'loading',massifId:massif.id,
    sideChains:massif.sideChains.length,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    viewpointElevationMeters:best.elevationMeters,
    distanceFromMassifMeters:best.distanceFromMassifMeters,
    message:'Laster utsikt over '+massif.id+
      ' · '+massif.sideChains.length+' sidekjeder · kote '+
      best.elevationMeters.toFixed(0)+' m'
  };
  if($('mountainInfo')){
    $('mountainInfo').hidden=false;
    $('mountainInfo').textContent=mountainViewStatus.message;
  }
  notifyTravel(mountainViewStatus.message);
  return {success:true,...mountainViewStatus};
}

function runPipelineAudit(){
  try{
    const origin=directionFromTangent(frame,player.x,player.z);
    const report=auditGenerationPipeline({
      anchorDirection:origin,spanMeters:8000,samplesPerSide:17,
      hydrologySummary:h522Result?.summary??null
    });
    pipelineContractCheck(report);
    pipelineAuditResult=report;
    const t=report.terrain;
    $('pipelineInfo').hidden=false;
    $('pipelineInfo').textContent='Terrain → Erosion → River → Climate → Biome → Vegetation'+
      '\n8 km lokal terrengprøve: '+t.minimumMeters.toFixed(1)+'–'+
      t.maximumMeters.toFixed(1)+' m (variasjon '+t.elevationRangeMeters.toFixed(1)+' m)'+
      '\nMaks lokal stigning: '+(100*t.maximumAbsoluteSlope).toFixed(1)+' %'+
      '\nTerreng og kollisjon: felles kote. Erosjon: H.5.2.1-basert regional pilot, ikke gravd inn i den globale verden.'+
      '\nElver: diagnostisk 250 m-nett. Vegetasjon: ikke implementert.'+
      '\nGlobusform: visuell overhøyde ×'+GLOBE_RELIEF_VISUAL_EXAGGERATION+
      ' (planetens fysiske høydemodell uendret).';
    return report;
  }catch(error){
    $('error').textContent='Pipeline-kontroll: '+error.message;
    throw error;
  }
}

function updateH522Display(){
  const output=$('h522Info');
  if(!output)return;
  output.hidden=h522Status.state==='idle';
  if(h522Status.state==='error')
    output.textContent='H.5.2.2 · Beregningsfeil: '+h522Status.error;
  else if(h522Status.state==='running')
    output.textContent='H.5.2.2 · '+h522Status.stage+
      '\nBeregner centerlinjer i separat arbeidstråd.';
  else if(h522Result){
    const s=h522Result.summary;
    output.textContent='H.5.2.2 · 250 m elvekorridorer / 62,5 m visualisering'+
      '\nValgt måned: '+s.selectedMonth+
      ' · '+s.renderedRiverEdges+' segmenter'+
      ' · '+s.seamCrossings+' interne klyngepasseringer'+
      '\nCa. '+s.drapedKilometers.toFixed(1)+' km diagnostiske elvekorridorer'+
      (s.renderedRiverEdges===0?' · Ingen beregnet vannføring her; velg en våtere posisjon på globusen.':'')+
      (s.displayClipped?' · visningen er begrenset til '+s.maxEdges:'')+
      '\nVIKTIG: Topografisk visualisering – ingen fysisk vannflate, erosjon eller terrenginngrep.'+
      (h522Shown?' · Visning: PÅ':' · Visning: AV');
  }
}
function requestH522(){
  if(h522Status.state==='running')return {...h522Status};
  const anchor=directionFromTangent(frame,player.x,player.z);
  const month=Number($('climateMonth').value);
  if(h522Status.state==='ready'&&h522Result?.summary.selectedMonth===month&&
     Array.isArray(h522Anchor)&&
     anchor.reduce((s,v,i)=>s+v*h522Anchor[i],0)>1-1e-12){
    if(h522Shown)clearH522Overlay();
    else displayH522Overlay(h522Result);
    updateH522Display();return {...h522Status,visible:h522Shown};
  }
  h522Anchor=anchor;
  h522Status={state:'running',stage:'Starter detaljert elvekorridorberegning',error:null};
  h522Result=null;clearH522Overlay();updateH522Display();
  try{
    h522Worker?.terminate();
    h522Worker=new Worker(new URL('./hydrology-h52.worker.mjs',import.meta.url),
      {type:'module'});
    h522Worker.addEventListener('message',({data})=>{
      if(data?.type==='corridorStage'){
        h522Status={state:'running',stage:data.stage,error:null};
      }else if(data?.type==='corridorResult'){
        h522Result={summary:data.summary,corridors:data.corridors,
          anchorDirection:data.anchorDirection,durationMs:data.durationMs};
        h522Status={state:'ready',stage:'Elvekorridorer beregnet',error:null};
        displayH522Overlay(h522Result);
      }else if(data?.type==='corridorError'){
        h522Status={state:'error',stage:'Beregning feilet',error:data.message};
        $('error').textContent=data.message;
      }
      updateH522Display();
    });
    h522Worker.addEventListener('error',error=>{
      h522Status={state:'error',stage:'Arbeidstråd feilet',
        error:error.message??String(error)};
      $('error').textContent=h522Status.error;
      updateH522Display();
    });
    h522Worker.postMessage({type:'corridors',anchorDirection:anchor,month});
  }catch(error){
    h522Status={state:'error',stage:'Kunne ikke starte',error:String(error)};
    updateH522Display();
  }
  return {...h522Status};
}

let erosionPilotWorker=null,erosionPilotResult=null;
let erosionPilotStatus={state:'idle',stage:'Ikke startet',error:null};
function runTerrainPerspectiveAudit(){
  const point=directionFromTangent(frame,player.x,player.z);
  const current={latitude:Math.asin(point[1])*180/Math.PI,
    longitude:Math.atan2(point[2],point[0])*180/Math.PI};
  const local=auditTerrainPerspective(current);
  const references=P154A_REFERENCE_SITES.map(s=>({
    name:s.name,...auditTerrainPerspective(s)}));
  const global=auditGlobalPerspectiveCoverage({samples:180,bearings:16});
  terrainPerspectiveReport={revision:local.revision,
    player:local,references,global,
    streaming:terrainVisibilitySettings(local.centerHeightMeters,{
      touch:window.matchMedia?.('(pointer: coarse)')?.matches??false}),
    realGeometryOnly:true,hydrologicErosionApplied:false};
  const el=$('terrainPerspectiveInfo');
  if(el){
    el.hidden=false;
    el.textContent='P1.5.4A · FYSISK HORISONTANALYSE'+
      '\nSpiller '+current.latitude.toFixed(3)+'° / '+current.longitude.toFixed(3)+'°'+
      '\nOppovervendte terrengsilhuetter (>1°): '+
      (100*local.bearingFractionWithOver1DegreeSilhouette).toFixed(1)+' % av 24 retninger'+
      ' · maks høyde over øye: '+local.largestVisibleUpliftMeters.toFixed(0)+' m'+
      '\nLastet terrengradius: '+(terrainPerspectiveReport.streaming.viewRadiusMeters/1000).toFixed(0)+' km'+
      '\nGlobal lik-areal visuell dekning: '+
      (100*global.risingSkylineViewpointFraction).toFixed(1)+' % av '+
      global.landViewpoints+' landpunkter med hevet terreng i ≥10 % av retninger'+
      '\n3 historiske bildepunkter (andel >1°): '+references.map(r=>
        r.name+' '+(100*r.bearingFractionWithOver1DegreeSilhouette).toFixed(0)+' %').join(' · ')+
      '\nDette er geodetiske høydeprøver, ikke kunstig skygge eller utført elveerosjon.';
  }
  return terrainPerspectiveReport;
}
function runGlobalTerrainCoverage(){
  const el=$('terrainCoverageInfo');
  try{
    globalTerrainCoverage=auditGlobalTerrainCoverage(2700);
    const c=globalTerrainCoverage;
    if(el){
      el.hidden=false;
      el.textContent='P1.5.4 · GLOBALT FYSISK TERRENG'+
        '\nLand utenfor fjellprovinser: '+c.nonMountainLandSamples+
        ' prøver · målt geologisk dekning '+
        (100*c.geologicalLandCoverageFraction).toFixed(1)+' %'+
        '\nBetydelig regionalt relieff: '+
        (100*c.strongRegionalReliefFraction).toFixed(1)+' %'+
        '\nHøyde på land: '+c.minimumLandMeters.toFixed(1)+' til '+
        c.maximumLandMeters.toFixed(1)+' moh.'+
        '\nLavland utenfor fjellområder (P10–P90): '+
        c.geologicalElevationSpreadP10P90Meters.toFixed(0)+' m'+
        '\nFysiske høyder er felles for globe, førsteperson og kollisjon.'+
        ' Fremtidig hydrologisk erosjon er fortsatt separat.';
    }
  }catch(err){if(el){el.hidden=false;el.textContent='Terrengkontroll feilet: '+String(err)}}
  return globalTerrainCoverage;
}
function updateErosionPilotDisplay(){
  const el=$('erosionInfo');
  if(!el)return;
  el.hidden=erosionPilotStatus.state==='idle';
  if(erosionPilotStatus.state==='running')
    el.textContent='P1.5.3 · '+erosionPilotStatus.stage+
      '\nHydrologisk analyse kjører utenfor WebGL-tråden. Terrenget endres ikke.';
  else if(erosionPilotStatus.state==='error')
    el.textContent='P1.5.3 · Beregningsfeil: '+erosionPilotStatus.error;
  else if(erosionPilotResult){
    const s=erosionPilotResult.summary,h=erosionPilotResult.coupledHydrology;
    const g=erosionPilotResult.globalCoupling;
    const b=erosionPilotResult.regionalHandoff;
    const c=erosionPilotResult.planetaryBoundary;
    const o=erosionPilotResult.runoffOwnership;
    el.textContent='P1.5.4 · ErosionGenerator – kilde-eierskap + global terrengkontroll'+
      '\nKilder sikkert utenfor region: '+o.provenExternalLandNodes+
      ' · overlappende/usikre: '+o.ambiguousSourceNodes+
      '\nGlobal Q inn (modell): '+(o.month.allGlobalIncomingM3/1e6).toFixed(2)+
      ' mill. m³; fjernt oppstrøms '+(o.month.firstEntryOutsideOnlyM3/1e6).toFixed(2)+
      ' mill. m³; uavklart '+(o.month.withheldUnprovenOwnershipM3/1e6).toFixed(2)+' mill. m³'+
      '\nGlobal→lokal Q faktisk importert: NEI (venter høydetilpasset receiver-tilordning).'+
      (erosionPilotResult.globalInletReference?' · GLOBALT INNLØPSFELT':'')+
      '\nH.5.1 → 256 km: '+c.enteringEdges+' innløp, '+c.outgoingEdges+
      ' utløp; '+c.candidateInletCount+' geodetisk matchede 2km porter'+
      '\nH.5.1 månedlig Q inn: '+(c.month.boundaryIncomingM3/1e6).toFixed(2)+
      ' mill. m³ · uløst: '+(c.month.unresolvedM3/1e6).toFixed(2)+
      ' mill. m³ · global grensebudsjettfeil '+c.month.relativeCoarseWaterBudgetError.toExponential(2)+
      (erosionPilotResult.wetReference?' · VÅTT REFERANSEFELT':' · SPILLERPOSISJON')+
      '\n256 km / 2 km → 128 km / 1 km → 32 km / 250 m'+
      '\nGeodetiske 256→128 km innløpsporter: '+b.outerPerimeterGateCount+
      ' · 128→32 km: '+b.inner32KmGateCount+
      '\nMånedlig overført vann: '+(b.month.intermediateReceivedM3/1e6).toFixed(2)+
      ' mill. m³ · grenseavvik '+b.month.relativeHandoffError.toExponential(2)+
      '\nGlobal Cube-Sphere: '+g.regionCount+' regioner / '+g.crossCubeFaceEdges+
      ' koblinger over kubegrenser, '+g.crossRegionEdges+' regionlenker'+
      '\nHavnivå-utløp: '+g.oceanTerminalNodes+
      ' · falske interne endepunkt: '+g.interiorBoundaryTerminals+
      ' · maks regional vannbalansefeil: '+g.month.maxRegionalRelativeError.toExponential(2)+
      '\nH.5.2.1 · '+s.spanMeters/1000+' km / '+s.cellMeters+' m, måned '+s.month+
      ' · '+s.channelReaches+' receiverstyrte kanalstrekninger'+
      '\nStørste foreslåtte nedskjæring: '+s.maxIncisionMeters.toFixed(1)+' m'+
      ' · sedimentbudsjett avvik '+s.sedimentBudgetRelativeError.toExponential(2)+
      '\nH.5.2.1 regionlenker: '+h.crossRegionLinks+
      ' · interne endepunkt '+h.internalSeamTerminals+
      '\nVIKTIG: Globalt Q er geodetisk kartlagt, men IKKE importert i '+
      'lokal 2km avrenning (potensielt overlappende klimakilder).'+
      ' Ingen fysisk graving eller globalt ferdig 250m-elvenett.';
  }
}
function requestErosionPilot(options={}){
  if(erosionPilotStatus.state==='running')return {...erosionPilotStatus};
  const anchor=directionFromTangent(frame,player.x,player.z);
  const month=Number($('climateMonth').value);
  erosionPilotStatus={state:'running',stage:'Forbereder H.5.2.1-grunnlag',error:null};
  erosionPilotResult=null;
  updateErosionPilotDisplay();
  try{
    erosionPilotWorker?.terminate();
    erosionPilotWorker=new Worker(new URL('./erosion-p15.worker.mjs',import.meta.url),
      {type:'module'});
    erosionPilotWorker.addEventListener('message',({data})=>{
      if(data?.type==='erosionStage'){
        erosionPilotStatus={state:'running',stage:data.stage,error:null};
      }else if(data?.type==='erosionResult'){
        erosionPilotResult={
          summary:data.summary,coupledHydrology:data.coupledHydrology,
          globalCoupling:data.globalCoupling,
          regionalHandoff:data.regionalHandoff,
          planetaryBoundary:data.planetaryBoundary,
          runoffOwnership:data.runoffOwnership,
          crossSection:data.crossSection,
          anchorDirection:data.anchorDirection,durationMs:data.durationMs,
          wetReference:Boolean(data.wetReference),
          globalInletReference:Boolean(data.globalInletReference)
        };
        erosionPilotStatus={state:'ready',stage:'P1.5.4 Q-kildeeierskap revidert · import avventer sikker finmasket receiver',error:null};
      }else if(data?.type==='erosionError'){
        erosionPilotStatus={state:'error',stage:'Modellen feilet',error:data.message};
      }
      updateErosionPilotDisplay();
    });
    erosionPilotWorker.addEventListener('error',error=>{
      erosionPilotStatus={state:'error',stage:'Arbeidstråd feilet',
        error:error.message??String(error)};
      updateErosionPilotDisplay();
    });
    erosionPilotWorker.postMessage({type:'erosion',anchorDirection:anchor,month,
      wetReference:Boolean(options?.wetReference),
      globalInletReference:Boolean(options?.globalInletReference)});
  }catch(error){
    erosionPilotStatus={state:'error',stage:'Kunne ikke starte',error:String(error)};
    updateErosionPilotDisplay();
  }
  return {...erosionPilotStatus};
}
function updateH521Display(){
  const target=$('h521Info');
  if(!target)return;
  const month=Number($('climateMonth').value);
  const m=h521Result?.months?.[month-1];
  target.hidden=h521Status.state==='idle';
  if(h521Status.state==='error')
    target.textContent='H.5.2.1 · beregningsfeil: '+h521Status.error;
  else if(!m)
    target.textContent='H.5.2.1 · '+h521Status.stage+
      '\nAnalyserer fire tilstøtende 64 km nedbørfelt i egen tråd.';
  else target.textContent='H.5.2.1 · Fire sammenhengende 64 km-regioner'+
    (h521ReferenceMode?' · VÅTT REFERANSEFELT (ikke spillerposisjon)':' · ved spillerposisjon')+
    '\nSamlet 128 × 128 km · '+h521Result.summary.crossRegionLinks+
    ' hydrologiske overføringer på regiongrenser'+
    '\nMåned '+month+': '+m.positiveSeamLinks+' vannførende grensekryssinger'+
    ' · '+(m.internalIncomingTransfersM3/1e6).toFixed(2)+' mill. m³ overført'+
    '\nLokal avrenning: '+(m.localRunoffM3/1e6).toFixed(2)+' mill. m³'+
    ' · samlet utløp: '+(m.outerPerimeterOutflowM3/1e6).toFixed(2)+' mill. m³'+
    '\nMaks avvik: '+m.maxClusterBudgetError.toExponential(2)+
    ' · Utenfor 128 km: tilsig ukjent. Ingen fysiske vannflater.';
}
function requestH521(options={}){
  const chosen=Array.isArray(options?.anchorDirection)?options.anchorDirection:null;
  const anchor=chosen??directionFromTangent(frame,player.x,player.z);
  h521ReferenceMode=Boolean(chosen);
  if(h521Status.state==='running')return {...h521Status};
  if(h521Status.state==='ready'&&Array.isArray(h521Anchor)&&
    anchor.reduce((s,v,i)=>s+v*h521Anchor[i],0)>1-1e-12)
    return {...h521Status};
  h521Anchor=anchor;
  h521Result=null;
  h521Status={state:'running',stage:'Starter regional nettverksanalyse',error:null};
  updateH521Display();
  try{
    h521Worker?.terminate();
    h521Worker=new Worker(new URL('./hydrology-h52.worker.mjs',import.meta.url),
      {type:'module'});
    h521Worker.addEventListener('message',({data})=>{
      if(data?.type==='regionalStage')
        h521Status={state:'running',stage:data.stage,error:null};
      else if(data?.type==='regionalResult'){
        h521Result={summary:data.summary,months:data.months,
          seams:data.seams,durationMs:data.durationMs};
        h521Status={state:'ready',stage:'Beregning og volumkontroll fullført',error:null};
      }else if(data?.type==='regionalError'){
        h521Status={state:'error',stage:'Beregning feilet',error:data.message};
        $('error').textContent=data.message;
      }
      updateH521Display();
    });
    h521Worker.addEventListener('error',error=>{
      h521Status={state:'error',stage:'Worker feilet',
        error:error.message??String(error)};
      $('error').textContent=h521Status.error;
      updateH521Display();
    });
    h521Worker.postMessage({type:'regional',anchorDirection:h521Anchor});
  }catch(error){
    h521Status={state:'error',stage:'Kunne ikke starte',error:String(error)};
    updateH521Display();
  }
  return {...h521Status};
}

function ensurePlanetHydrology(){
  if(!hydro)hydro=buildCalibratedEarthHydrology(32,{
    minUpstreamLandCells:8,minCatchmentKm2:28000,
    tributaryCells:20,mainstemCells:60
  });
  if(!planetHydrology)
    planetHydrology=buildPlanetaryClimateHydrology(hydro);
  return planetHydrology;
}
function refreshPlanetFlowOverlay(){
  if(!planetFlowShown||!globeMesh)return;
  const model=ensurePlanetHydrology();
  const month=Number($('climateMonth').value);
  if(planetFlowOverlay){
    globeMesh.remove(planetFlowOverlay);
    planetFlowOverlay.geometry.dispose();
    planetFlowOverlay.material.dispose();
    planetFlowOverlay=null;
  }
  const result=planetaryFlowLineData(model,month);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(result.positions,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(result.colors,3));
  planetFlowOverlay=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
    vertexColors:true,depthTest:false,transparent:true,opacity:.96
  }));
  planetFlowOverlay.name='H5.1-modelled-monthly-flow-on-continental-guide-not-real-water';
  globeMesh.add(planetFlowOverlay);
  planetFlowStats={month,activeGuideSegments:result.guideCount,
    renderedLandSegments:result.visibleSegments,maskedOutsideLand:true,
    minModeledM3s:result.minModeledM3s,maxModeledM3s:result.maxModeledM3s,
    oceanFlux:model.oceanFluxAudit(month)};
  const s=model.summary;
  const q=model.monthSummaries[month-1];
  $('planetFlowInfo').hidden=false;
  $('planetFlowInfo').textContent=
    'H.5.1 · Planetarisk klimatisk vannføring · '+month+'/12'+
    '\nBeregnet ferskvann til hav: '+q.meanFreshwaterToOceanM3s.toFixed(0)+' m³/s'+
    ' · aktive grove løp: '+result.guideCount+'/'+q.selectedGuides+
    '\nVannbalansefeil: '+s.waterBudgetRelativeError.toExponential(2)+
    ' · 6 Cube-Sphere-flater, begge poler og delte kantnoder.'+
    '\nKun MODELLERTE kontinentale strømningsguider (~'+s.nominalCellKm.toFixed(0)+
    ' km). Ingen fysisk vannflate, 32 km randtilsig eller elveerosjon.';
}
function togglePlanetFlow(){
  try{
    planetFlowShown=!planetFlowShown;
    if(planetFlowShown){
      if(!globe)setGlobe(true);
      hydroShown=false;
      if(hydroOverlay)hydroOverlay.visible=false;
      $('hydro').textContent='Hydrologi (globus)';
      refreshPlanetFlowOverlay();
    }else{
      if(planetFlowOverlay)planetFlowOverlay.visible=false;
      $('planetFlowInfo').hidden=true;
    }
    $('planetFlow').textContent=planetFlowShown?
      'Skjul modellert vannføring':'Vannføring (planet H.5.1)';
    $('planetFlow').setAttribute('aria-pressed',String(planetFlowShown));
  }catch(error){
    planetFlowShown=false;
    $('planetFlowInfo').hidden=true;
    $('error').textContent='Kunne ikke beregne planetens vannføring: '+error.message;
    console.error(error);
  }
}

// Diagnostic stream centerlines only. No fluid mesh, water collisions,
// bank geometry, cut channels, or authoritative lake elevations.
function clearCoupledOverlay(){
  if(coupledOverlay){
    for(const line of coupledOverlay.children){
      line.geometry.dispose();
      line.material.dispose();
    }
    scene.remove(coupledOverlay);
  }
  coupledOverlay=null;coupled=null;coupledShown=false;watershedConnectivity=null;
  hydroMapData=null;hydroMapSelected=null;climateGridCache=null;climateHydrology=null;
  $('coupled').textContent='Koblede regioner';
}
function ensureCoupledModel(){
  if(!hydro)hydro=buildCalibratedEarthHydrology(32,{
    minUpstreamLandCells:8,minCatchmentKm2:28000,
    tributaryCells:20,mainstemCells:60
  });
  if(!coupled){
    // I4: One seamless 32x32 km watershed parent over four adjacent
    // 16x16 km clusters (16 regional 8km patches). Receivers and
    // accumulation cross all internal borders within this parent domain.
    // Beyond 32km the external runoff input is still unknown.
    const result=buildWatershedSupercluster(hydro,{
      anchorDirection:directionFromTangent(frame,player.x,player.z),
      regionSizeMeters:8000,cellMeters:250,
      minStreamLandCells:64,minStreamCatchmentKm2:4,
      tributaryCells:256,mainstemCells:640
    });
    coupled=result.model;
    watershedConnectivity=result.connectivity;
  }
  return coupled;
}
function ensureClimateHydrology(){
  const model=ensureCoupledModel();
  if(!climateHydrology)
    climateHydrology=buildClimateHydrology(model);
  return climateHydrology;
}
function makeInspectionMesh(vertices,color,order,opacity=1){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({
    color,side:THREE.DoubleSide,transparent:opacity<1,opacity,
    depthWrite:false,depthTest:false,fog:false
  }));
  mesh.renderOrder=order;
  return mesh;
}
function ensureCoupledOverlay(){
  if(coupledOverlay)return;
  const start=performance.now(),model=ensureCoupledModel();
  const guide=buildHydrologyInspectionGeometry(model,{sampleStepMeters:110,arrowEvery:4});
  const group=new THREE.Group();
  const palette={
    minor:0xffb951,
    tributary:0x52dcf6,
    mainstem:0xf48df1
  };
  for(const kind of ['minor','tributary','mainstem']){
    const data=guide.groups[kind];
    if(!data.fill.length)continue;
    group.add(makeInspectionMesh(data.outline,0x101b28,51,.95));
    group.add(makeInspectionMesh(data.fill,palette[kind],52,.96));
  }
  const arrows=makeInspectionMesh(guide.arrows,0xf5f7c8,55,.99);
  arrows.userData.inspectionOnly=true;
  arrows.visible=inspector.active;
  group.add(arrows);
  const borders=makeInspectionMesh(guide.boundaries,0x77ffe0,54,.94);
  borders.userData.inspectionOnly=true;
  borders.visible=inspector.active;
  group.add(borders);
  group.name='Hydrologi – brede diagnostiske løp, IKKE vann';
  scene.add(group);
  coupledOverlay=group;
  guideStats=guide.stats;
  guideBuildMs=performance.now()-start;
}
let climateGridCache=null;
function renderClimateBiomeInspection(ctx,w,h,map){
  const layout=mapLayout(w,h,map,inspector);
  const key=climateDay+'|'+planetColorMode+'|'+map.summary.gridNodes;
  if(!climateGridCache||climateGridCache.key!==key){
    const colors=[],counts=new Map();
    let minTemp=Infinity,maxTemp=-Infinity,minRain=Infinity,maxRain=-Infinity;
    for(const node of map.nodes){
      const c=climateSample(node.direction,{dayOfYear:climateDay,
        terrain:{heightMeters:node.elevation,land:node.elevation>0},
        orographic:false});
      const [r,g,b]=biomeRGB(c,{mode:planetColorMode});
      colors.push('rgb('+[r,g,b].map(x=>Math.round(x*255)).join(',')+')');
      counts.set(c.biome,(counts.get(c.biome)||0)+1);
      minTemp=Math.min(minTemp,c.monthlyTemperatureC);
      maxTemp=Math.max(maxTemp,c.monthlyTemperatureC);
      minRain=Math.min(minRain,c.annualPrecipitationMm);
      maxRain=Math.max(maxRain,c.annualPrecipitationMm);
    }
    climateGridCache={key,colors,counts,minTemp,maxTemp,minRain,maxRain};
  }
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#10242c';ctx.fillRect(0,0,w,h);
  for(let row=0;row<map.cells;row++)for(let col=0;col<map.cells;col++){
    const id=row*map.side+col;
    const pos=layout.project(col*map.cellMeters-map.half,
      (row+1)*map.cellMeters-map.half);
    ctx.fillStyle=climateGridCache.colors[id];
    const size=map.cellMeters*layout.scale+1;
    ctx.fillRect(pos.x,pos.y,size,size);
  }
  // Same 4 cluster seams; no added rivers or false geographic borders.
  ctx.setLineDash([7,6]);ctx.lineWidth=2;ctx.strokeStyle='#d6f2ec';
  for(const v of [-map.half,0,map.half]){
    const a=layout.project(v,-map.half),b=layout.project(v,map.half);
    const c=layout.project(-map.half,v),d=layout.project(map.half,v);
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.moveTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font='bold 13px system-ui';ctx.fillStyle='white';
  ctx.textAlign='center';
  for(let k=0;k<4;k++){
    const c=layout.project((k%2?1:-1)*map.half*.5,
      (k<2?-1:1)*map.half*.5);
    ctx.fillText('K'+k,c.x,c.y);
  }
  if(hydroMapSelected){
    const c=layout.project(hydroMapSelected.x,hydroMapSelected.z);
    ctx.strokeStyle='#fff';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(c.x,c.y,9,0,Math.PI*2);ctx.stroke();
  }
  const details=climateGridCache,biomes=[...details.counts.entries()]
    .sort((a,b)=>b[1]-a[1]).slice(0,3)
    .map(([key,count])=>BIOME_NAMES_NO[key]+': '+(100*count/map.nodes.length).toFixed(0)+' %')
    .join(' · ');
  $('mapStats').textContent='B.2.1 · KLIMA OG BIOMER · 32 × 32 km'+
    '\nMåned: '+$('climateMonthText').textContent+
    ' · aksehelning '+AXIAL_TILT_DEGREES+'°'+
    '\nLokal temperatur: '+details.minTemp.toFixed(1)+'–'+
      details.maxTemp.toFixed(1)+' °C'+
    ' · årsnedbør: '+details.minRain.toFixed(0)+'–'+
      details.maxRain.toFixed(0)+' mm'+
    '\nDominante klasser: '+biomes+
    '\nDette er statistisk klimakart, IKKE fysisk vegetasjon, snø eller havis.';
  return layout;
}
function renderClimateFluxInspection(ctx,w,h,map){
  const flux=ensureClimateHydrology();
  const month=Number($('climateMonth').value);
  const m=month-1,layout=mapLayout(w,h,map,inspector),
    values=fluxMapMode==='runoff'?flux.localRunoffMm[m]:
      flux.monthlyDischargeM3s[m];
  let max=0;
  for(const value of values)if(value>max)max=value;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#0d2531';ctx.fillRect(0,0,w,h);
  for(let row=0;row<map.cells;row++)for(let col=0;col<map.cells;col++){
    const id=row*map.side+col,p=map.nodes[id];
    const point=layout.project(p.local.x,p.local.z+map.cellMeters);
    const v=values[id],fraction=max>0?Math.log1p(v)/Math.log1p(max):0;
    if(p.elevation<=0)ctx.fillStyle='#32617e';
    else{
      const r=Math.round(182-116*fraction),g=Math.round(158+26*fraction),
        b=Math.round(112+125*fraction);
      ctx.fillStyle='rgb('+r+','+g+','+b+')';
    }
    const size=map.cellMeters*layout.scale+1;
    ctx.fillRect(point.x,point.y,size,size);
  }
  ctx.strokeStyle='#a7f8e4';ctx.lineWidth=2;ctx.setLineDash([8,6]);
  for(const v of [-map.half,0,map.half]){
    const a=layout.project(v,-map.half),b=layout.project(v,map.half),
      c=layout.project(-map.half,v),d=layout.project(map.half,v);
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.moveTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.stroke();
  }
  ctx.setLineDash([]);ctx.font='bold 13px system-ui';ctx.fillStyle='white';
  ctx.textAlign='center';
  for(let k=0;k<4;k++){
    const point=layout.project((k%2?1:-1)*map.half*.5,
      (k<2?-1:1)*map.half*.5);
    ctx.fillText('K'+k,point.x,point.y);
  }
  if(hydroMapSelected){
    const marker=layout.project(hydroMapSelected.x,hydroMapSelected.z);
    ctx.beginPath();ctx.arc(marker.x,marker.y,9,0,2*Math.PI);
    ctx.strokeStyle='#f8fff0';ctx.lineWidth=2;ctx.stroke();
  }
  const annual=flux.summary,monthly=flux.monthSummaries[m],
    million=x=>(x/1e6).toFixed(2);
  $('mapStats').textContent=
    'H.5 · KLIMASTYRT HYDROLOGI · 32 × 32 km'+
    '\nMåned: '+$('climateMonthText').textContent+
    ' · visning: '+(fluxMapMode==='runoff'?'lokal avrenning mm/måned':
      'modellert nedstrøms vannmengde m³/s')+
    '\nNedbør: '+annual.annualRainMm.toFixed(1)+' mm/år · lokal effektiv avrenning '+
      annual.annualRunoffMm.toFixed(1)+' mm/år'+
    '\nÅrlig nedbør / evapotranspirasjon / avrenning: '+
      million(annual.precipitationM3)+' / '+
      million(annual.evapotranspirationM3)+' / '+
      million(annual.annualRunoffM3)+' mill. m³'+
    '\nMånedens beregnede utløp: '+
      monthly.openBoundaryDischargeM3s.toFixed(3)+' m³/s (summert over åpne kanter)'+
    '\nVannbalansefeil: '+annual.relativeBudgetError.toExponential(1)+
      ' · '+watershedConnectivity.summary.crossClusterRunoffLinks+
      ' eksisterende klyngepasseringer'+
    (max===0?'\nIngen lokal vanntransport i valgt måned: høy fordampning eller snølagring.':'')+
    '\nIKKE målt vannføring. Utenfor 32 km er tilsig ukjent. Ingen fysiske elver/vannflater.';
  return layout;
}
function drawH52BoundaryGateOverlay(ctx,layout){
  if(!h52Result||!coupled||!layout?.project)return;
  const anchor=h52Result.summary.anchorDirection,local=coupled.anchor;
  if(!Array.isArray(anchor)||!Array.isArray(local))return;
  const dot=anchor.reduce((a,v,i)=>a+v*local[i],0);
  // The local 2D patch may be rebuilt elsewhere after player movement.
  // Never overlay an inlet from a different geographic anchor.
  if(dot<1-1e-10)return;
  const month=Number($('climateMonth').value),gates=h52Result.gates[month-1];
  if(!Array.isArray(gates))return;
  ctx.save();
  let active=0;
  for(const gate of gates){
    const q=gate.modeledInflowM3s;
    const p=layout.project(gate.local.x,gate.local.z);
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
    if(q<=0||!gate.land){
      ctx.strokeStyle='#e2b65b';ctx.lineWidth=1.7;
      ctx.strokeRect(p.x-2.5,p.y-2.5,5,5);
      continue;
    }
    active++;
    ctx.fillStyle='#22efff';ctx.strokeStyle='#061f29';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(p.x,p.y,5+Math.min(3,Math.log1p(q)),0,Math.PI*2);
    ctx.fill();ctx.stroke();
    // A short inward pointer represents transfer INTO the child graph;
    // it is not a modeled fine-scale river direction or water surface.
    const axisX=Math.abs(gate.local.x)>Math.abs(gate.local.z);
    const dx=axisX?(gate.local.x<0?1:-1):0;
    const dy=axisX?0:(gate.local.z<0?-1:1);
    ctx.strokeStyle='#22efff';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.lineTo(p.x+dx*14,p.y+dy*14);ctx.stroke();
  }
  ctx.restore();
  $('mapStats').textContent+='\\nH.5.2 · '+active+
    ' aktive eksterne innløp fra 64 km-forelder. Turkis = modellert tilførsel,'+
    ' gule firkanter = tørre kandidatporter. Ingen fysiske vannflater.';
}
function setInspectionMapTheme(theme){
  if(!['hydrology','biome','flux'].includes(theme))throw RangeError('Invalid inspection theme');
  inspector.mapTheme=theme;
  $('inspectClimate').classList.toggle('active',theme==='biome');
  $('inspectFlux').classList.toggle('active',theme==='flux');
  $('inspectMap').classList.toggle('active',theme==='hydrology'&&inspector.mapView);
  $('mapLayerControls').hidden=!inspector.mapView||theme!=='hydrology';
  $('fluxMapOptions').hidden=!inspector.mapView||theme!=='flux';
  $('climateLegend').hidden=!inspector.mapView||theme!=='biome';
  if(inspector.active)setInspectionMapView(true);
}
function setInspectionMapView(enabled){
  inspector.mapView=Boolean(enabled);
  $('hydroMap').hidden=!inspector.mapView;
  $('inspectMap').setAttribute('aria-pressed',String(inspector.mapView&&inspector.mapTheme==='hydrology'));
  $('inspectClimate').setAttribute('aria-pressed',String(inspector.mapView&&inspector.mapTheme==='biome'));
  $('inspectFlux').setAttribute('aria-pressed',String(inspector.mapView&&inspector.mapTheme==='flux'));
  $('inspect3D').setAttribute('aria-pressed',String(!inspector.mapView));
  $('inspectMap').classList.toggle('active',inspector.mapView&&inspector.mapTheme==='hydrology');
  $('inspectClimate').classList.toggle('active',inspector.mapView&&inspector.mapTheme==='biome');
  $('inspectFlux').classList.toggle('active',inspector.mapView&&inspector.mapTheme==='flux');
  $('inspect3D').classList.toggle('active',!inspector.mapView);
  $('mapLayerControls').hidden=!inspector.mapView||inspector.mapTheme!=='hydrology';
  $('fluxMapOptions').hidden=!inspector.mapView||inspector.mapTheme!=='flux';
  $('climateLegend').hidden=!inspector.mapView||inspector.mapTheme!=='biome';
  $('mapStats').hidden=!inspector.mapView;
  $('mapProbe').hidden=!inspector.mapView;
  $('mapCaveat').hidden=!inspector.mapView;
  if(inspector.mapView){
    if(!hydroMapData)hydroMapData=buildHydrologyAnalysisMap(ensureCoupledModel(),{connectivity:watershedConnectivity});
    renderInspectionMap();
  }else if(inspector.active)planTiles();
}
function renderInspectionMap(){
  if(!inspector.active||!inspector.mapView)return;
  if(!hydroMapData)hydroMapData=buildHydrologyAnalysisMap(ensureCoupledModel(),{connectivity:watershedConnectivity});
  const canvas=$('hydroMap'),w=window.innerWidth,h=window.innerHeight;
  lastMapSignature=inspector.x.toFixed(2)+'|'+inspector.z.toFixed(2)+'|'+inspector.altitude.toFixed(2);
  lastMapRender=performance.now();
  const dpr=Math.min(1.75,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('2D hydrology map context is unavailable');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if(inspector.mapTheme==='biome'){
    hydroMapLayout=renderClimateBiomeInspection(ctx,w,h,hydroMapData);
    return;
  }
  if(inspector.mapTheme==='flux'){
    hydroMapLayout=renderClimateFluxInspection(ctx,w,h,hydroMapData);
    drawH52BoundaryGateOverlay(ctx,hydroMapLayout);
    return;
  }
  hydroMapLayout=renderHydrologyAnalysisMap(ctx,w,h,hydroMapData,inspector,
    hydroMapLayers,hydroMapSelected);
  const s=hydroMapData.summary;
  $('mapStats').textContent=
    'Terrengkote: '+s.minElevationMeters.toFixed(1)+'–'+s.maxElevationMeters.toFixed(1)+' m'+
    ' · relieff: '+s.reliefMeters.toFixed(1)+' m'+
    (s.supercluster?'\n4 klynger × 16 km · samlet 32 × 32 km · 16 regioner'+
      '\nKlyngepasseringer: '+s.supercluster.crossClusterRunoffLinks+
      ' avrenningslenker · '+s.supercluster.crossClusterSelectedReaches+
      ' klassifiserte elvelenker'+
      '\nGlobalt foreldrebasseng: kandidat, IKKE bekreftet vannføring.':'')+
    '\nRutenett: '+s.cellMeters+' m · '+s.mappedReaches+
    ' løp · '+s.basins+' åpne utløpsfelt'+
    '\nMaks tilrenning i indre område: '+s.maxInteriorContributingAreaKm2.toFixed(2)+' km²'+
    (s.mappedReaches===0?'\nIngen validerte elver: '+s.rawStreamCandidates+
      ' arealkandidater mangler tverrdal (min. '+s.minValleyDepthMeters.toFixed(1)+' m).':'')+
    '\nHøydefarger er normalisert innen lokal høydeforskjell – ikke fysisk overhøyde.';
  drawH52BoundaryGateOverlay(ctx,hydroMapLayout);
}
function setInspection(flag){
  const enabled=Boolean(flag);
  if(enabled===inspector.active||(!bootReady&&enabled))return;
  if(enabled){
    if(globe)setGlobe(false);
    if(document.pointerLockElement)document.exitPointerLock?.();
    inspector.x=player.x;inspector.z=player.z;
    inspector.yaw=player.yaw;
    inspector.tilt=1.17;
    inspector.altitude=1400;
    inspector.wasCoupledShown=coupledShown;
    inspector.renderedFrames=0;
    inspector.active=true;
    coupledShown=true;
    ensureCoupledOverlay();
    coupledOverlay.visible=true;
    for(const mesh of coupledOverlay.children)
      if(mesh.userData.inspectionOnly)mesh.visible=true;
    scene.fog=null;
    $('inspectionPanel').hidden=false;
    setInspectionMapView(true);
    $('reticle').style.display='none';
    $('inspect').setAttribute('aria-pressed','true');
    $('inspect').textContent='Avslutt inspeksjon';
    $('coupled').textContent='Skjul regionalt nett';
    document.body.classList.add('is-inspecting');
    $('coupled').disabled=true;
    updateInspectionCamera(0);
    if(!inspector.mapView)planTiles();
  }else{
    inspector.active=false;
    inspector.drag=null;
    setInspectionMapView(false);
    scene.fog=defaultFog;
    coupledShown=inspector.wasCoupledShown;
    if(coupledOverlay){
      coupledOverlay.visible=coupledShown;
      for(const mesh of coupledOverlay.children)
        if(mesh.userData.inspectionOnly)mesh.visible=false;
    }
    $('inspectionPanel').hidden=true;
    $('reticle').style.display=globe?'none':'block';
    $('inspect').setAttribute('aria-pressed','false');
    $('inspect').textContent='🔎 Inspeksjonsmodus';
    $('coupled').textContent=coupledShown?'Skjul regionalt nett':'Koblede regioner';
    document.body.classList.remove('is-inspecting');
    $('coupled').disabled=false;
    keys.clear();
    planTiles();
  }
}
function resetInspection(){
  if(!inspector.active)return;
  inspector.x=player.x;inspector.z=player.z;
  inspector.yaw=player.yaw;inspector.tilt=1.17;
  inspector.altitude=1400;
  updateInspectionCamera(0);
}
function inspectionStatus(){
  return {
    revision:INSPECTION_REV,active:inspector.active,
    x:inspector.x,z:inspector.z,
    yaw:inspector.yaw,tilt:inspector.tilt,
    altitudeMeters:inspector.altitude,renderedFrames:inspector.renderedFrames,
    guideBuildMs,guideGeometry:guideStats,
    playerFrozenWhenInspecting:true,
    mapView:inspector.mapView,mapTheme:inspector.mapTheme,
    climateDay,planetColorMode,climateRevision:CLIMATE_REVISION,
    biomeRevision:BIOME_REVISION,
    climateHydrologyRevision:CLIMATE_HYDROLOGY_REV,
    climateHydrologySummary:climateHydrology?.summary??null,
    planetaryClimateHydrologyRevision:PLANETARY_HYDROLOGY_REV,
    planetaryClimateHydrologySummary:planetHydrology?.summary??null,
    planetaryFlowDisplay:planetFlowShown,
    planetaryFlowStats:planetFlowStats,
    multiscaleHydrologyRevision:MULTISCALE_HYDROLOGY_REV,
    multiscaleHydrologyStatus:h52Status,
    interregionalHydrologyStatus:h521Status,
    interregionalHydrologySummary:h521Result?.summary??null,
    localRiverCorridorRevision:LOCAL_RIVER_REV,
    localRiverCorridorStatus:h522Status,
    localRiverCorridorSummary:h522Result?.summary??null,
    multiscaleHydrologySummary:h52Result?.summary??null,
    mapSummary:hydroMapData?.summary??null,
    watershedSuperclusterRevision:WATERSHED_SUPERCLUSTER_REV,
    watershedConnectivity:watershedConnectivity?.summary??null,
    mapLayers:{...hydroMapLayers},
    mapRevision:HYDRO_MAP_REV,
    physicalWaterMeshes:false,
    physicalOceanSurfaceMeshes:oceanMeshes.size>0,
    freshwaterRiverMeshes:false
  };
}
function notifyTravel(message,kind='info'){
  try{window.chrome?.webview?.postMessage(JSON.stringify({
    kind:kind==='error'?'error':'info',message:'Globusreise: '+message
  }));}catch{}
}
function setGlobeSelection(direction){
  const selected=pickGlobeTravelDestination(direction,terrainSample);
  globeSelection=selected;
  travelState={state:selected.valid?'selected':'invalid',message:selected.reason,
    selected,progress:null};
  if(!globePin&&globeScene){
    globePin=new THREE.Mesh(new THREE.SphereGeometry(.048,12,10),
      new THREE.MeshBasicMaterial({color:0xffe187,depthTest:false}));
    globeScene.add(globePin);
  }
  if(globePin){
    globePin.position.set(...selected.direction.map(v=>v*(globeDisplayRadius(selected.elevationMeters)+.046)));
    globePin.material.color.setHex(selected.valid?0x55ffe1:0xff7664);
    globePin.visible=globe;
  }
  const info=$('globeTravelInfo');
  if(info){
    info.hidden=false;
    info.textContent='Valgt: '+selected.latitudeDegrees.toFixed(3)+'° / '+
      selected.longitudeDegrees.toFixed(3)+'° · kote '+
      selected.elevationMeters.toFixed(1)+' m · '+selected.reason;
  }
  if($('globeTravelConfirm'))$('globeTravelConfirm').disabled=!selected.valid;
  notifyTravel('Valgt punkt '+selected.latitudeDegrees.toFixed(3)+'° / '+
    selected.longitudeDegrees.toFixed(3)+'° ('+selected.reason+')');
  return {...selected};
}
function pickGlobePoint(clientX,clientY){
  if(!globe||!globeMesh)return null;
  const rect=renderer.domElement.getBoundingClientRect();
  if(!rect.width||!rect.height)return null;
  // Raycast the *actual* rendered sphere using its camera projection.
  const x=(clientX-rect.left)/rect.width*2-1;
  const y=1-(clientY-rect.top)/rect.height*2;
  if(Math.abs(x)>1||Math.abs(y)>1)return null;
  globeRaycaster??=new THREE.Raycaster();
  globeCamera.updateMatrixWorld(true);
  globeRaycaster.setFromCamera(new THREE.Vector2(x,y),globeCamera);
  const hit=globeRaycaster.intersectObject(globeMesh,false)[0];
  if(!hit)return null; // click in empty space must not teleport
  return setGlobeSelection(hit.point.clone().normalize().toArray());
}
function travelToSelectedGlobePoint(){
  if(!globeSelection?.valid)
    return {success:false,reason:'Velg et tørt landpunkt på globusen først'};
  const destination=pickGlobeTravelDestination(globeSelection.direction,terrainSample);
  if(!destination.valid)return {success:false,reason:destination.reason};
  if(inspector.active)setInspection(false);
  // Never re-seed the planet or move the physical cube-sphere.
  // Re-anchor the local tangent frame and stream real collision tiles.
  frame=createTangentFrame(destination.direction);
  // Before this fix, the directional light retained its OLD tangent frame
  // after globe travel. Also 12:00 at 90°E is night in many destinations.
  // Preview each land destination at its own physical solar noon by default.
  // If the user has manually chosen the global time, respect that setting.
  if(autoLocalDaylightOnTravel)
    setSolarHour(globalHourForLocalNoon(destination.direction));
  else updateSeasonalLighting();
  player.x=0;player.z=0;
  player.yaw=0;player.pitch=-.12;
  player.verticalOffset=0;player.verticalSpeed=0;
  keys.clear();axes={x:0,z:0};stickDrag=null;lookDrag=null;
  clearCoupledOverlay();
  clearH522Overlay();
  clearTiles();
  planTiles();
  travelLoading=true;
  travelState={state:'loading',message:'Laster terreng og kollisjon ved reisemålet',
    selected:destination,progress:{loaded:0,total:0}};
  setGlobe(false);
  updateClimateReadout();
  notifyTravel('Hurtigreise startet ved kote '+destination.elevationMeters.toFixed(1)+' m');
  return {success:true,state:'loading',selected:destination};
}
function travelToCoast(){
  const anchor=globeSelection?.direction??directionFromTangent(frame,player.x,player.z);
  const selection=chooseCoastalLanding(anchor);
  if(!selection.success)return selection;
  const destination=setGlobeSelection(selection.direction);
  if(!destination.valid)return {success:false,reason:'Landkandidat er ikke lenger tørr'};
  const trip=travelToSelectedGlobePoint();
  if(!trip.success)return trip;
  // A verified coast landing should face the actual ocean, not arbitrary
  // geographic north. The direction is computed from real ECEF vectors.
  const dot=(a,b)=>a.reduce((s,v,j)=>s+v*b[j],0);
  player.yaw=Math.atan2(dot(selection.seaDirection,frame.east),
    dot(selection.seaDirection,frame.north));
  player.pitch=-.085;
  coastalTravelStatus={revision:COASTAL_TRAVEL_REV,
    bearingToOceanDegrees:(player.yaw*180/Math.PI+360)%360,
    latitudeDegrees:destination.latitudeDegrees,
    longitudeDegrees:destination.longitudeDegrees,
    elevationMeters:destination.elevationMeters,
    distanceToCoastMeters:selection.distanceToCoastMeters,
    referenceDistanceMeters:selection.distanceFromReferenceMeters,
    coastalLandGeographicallyVerified:true,physicalOceanWaterLevelMeters:0,
    message:'Kystreise til tørt land '+destination.elevationMeters.toFixed(0)+
      ' moh. · kyst '+(selection.distanceToCoastMeters/1000).toFixed(1)+' km'};
  if($('oceanInfo')){$('oceanInfo').hidden=false;
    $('oceanInfo').textContent=coastalTravelStatus.message;}
  notifyTravel(coastalTravelStatus.message);
  return {success:true,...coastalTravelStatus};
}
function selectGlobePointByDirection(direction){
  if(!globe)setGlobe(true);
  return setGlobeSelection(direction);
}

function setPolarView(latitudeDegrees){
  if(!Number.isFinite(latitudeDegrees)||Math.abs(latitudeDegrees)>90)
    throw RangeError('Invalid globe latitude');
  globeLat=latitudeDegrees*Math.PI/180;
  if(!globe)setGlobe(true);
  updateClimateReadout();
  for(const [id,deg] of [['polarNorth',90],['polarSouth',-90],['polarEquator',0]])
    $(id).setAttribute('aria-pressed',String(Math.abs(latitudeDegrees-deg)<1));
}
function setGlobe(flag){
  if(flag&&inspector.active)setInspection(false);
  globe=flag;
  if(globePin)globePin.visible=flag;
  $('toggleGlobe').textContent=globe?'Tilbake til spiller':'Globus';
  $('reticle').style.display=globe?'none':'block';
  $('pad').style.opacity=globe?'0':'1';
  if(globe&&!globeMesh){
    globeMesh=new THREE.Mesh(globeGeometry(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
    globeScene.add(globeMesh);
  }
  if(globe&&hydroShown)ensureHydrologyOverlay();
  if(globe&&planetFlowShown)refreshPlanetFlowOverlay();
  updateClimateReadout();
}
function resetPointerLook(e){if(lookDrag&&e.pointerId===lookDrag.id)lookDrag=null}
function lookMove(dx,dy,sensitivity=.004){
  player.yaw-=dx*sensitivity;
  player.pitch=THREE.MathUtils.clamp(player.pitch-dy*sensitivity,-1.42,1.42);
}
function initInput(){
  document.addEventListener('keydown',e=>{
    if(e.target.matches('input,textarea,select'))return;
    if(inspector.active){
      if(e.key==='Escape'){setInspection(false);e.preventDefault();return}
      if(e.code==='Space'){e.preventDefault();return}
      if(['w','a','s','d','q','e','shift','arrowleft','arrowright','arrowup','arrowdown']
          .includes(e.key.toLowerCase()))e.preventDefault();
    }
    if(e.code==='Space'){if(!e.repeat)jump();e.preventDefault();return}
    if(e.key.toLowerCase()==='v'&&!e.repeat){setGlobe(!globe);return}
    keys.add(e.key.toLowerCase());moveDebug.keydown++;
  });
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>keys.clear());
  renderer.domElement.addEventListener('click',()=>{if(!globe&&!inspector.active&&matchMedia('(pointer:fine)').matches){try{const p=renderer.domElement.requestPointerLock?.();p?.catch?.(()=>{})}catch{}}});
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&!globe&&!inspector.active)lookMove(e.movementX,e.movementY,.002)});
  renderer.domElement.addEventListener('pointerdown',e=>{
    if(globe){
      globeDrag={id:e.pointerId,x:e.clientX,y:e.clientY,
        startX:e.clientX,startY:e.clientY,dragged:false};
      renderer.domElement.setPointerCapture?.(e.pointerId);
      e.preventDefault();return;
    }
    if(!inspector.active)return;
    inspector.drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    renderer.domElement.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  renderer.domElement.addEventListener('pointermove',e=>{
    if(globe&&globeDrag?.id===e.pointerId){
      if(!clickVsDrag([globeDrag.startX,globeDrag.startY],[e.clientX,e.clientY]))
        globeDrag.dragged=true;
      globeRot-= (e.clientX-globeDrag.x)*.006;
      globeLat=THREE.MathUtils.clamp(
        globeLat+(e.clientY-globeDrag.y)*.005,-Math.PI/2+.008,Math.PI/2-.008);
      globeDrag.x=e.clientX;globeDrag.y=e.clientY;
      updateClimateReadout();
      e.preventDefault();return;
    }
    if(!inspector.active||!inspector.drag||inspector.drag.id!==e.pointerId)return;
    const dx=e.clientX-inspector.drag.x,dy=e.clientY-inspector.drag.y;
    inspector.yaw-=dx*.006;
    inspector.tilt=THREE.MathUtils.clamp(inspector.tilt+dy*.004,.60,1.48);
    inspector.drag.x=e.clientX;inspector.drag.y=e.clientY;
    e.preventDefault();
  });
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])
    renderer.domElement.addEventListener(kind,e=>{
      if(inspector.drag?.id===e.pointerId)inspector.drag=null;
      if(globeDrag?.id===e.pointerId){
        const wasTap=kind==='pointerup'&&!globeDrag.dragged&&
          clickVsDrag([globeDrag.startX,globeDrag.startY],[e.clientX,e.clientY]);
        globeDrag=null;
        if(wasTap){
          pickGlobePoint(e.clientX,e.clientY);
          e.preventDefault();
        }
      }
    });
  renderer.domElement.addEventListener('wheel',e=>{
    if(globe){
      globeZoom=THREE.MathUtils.clamp(globeZoom+Math.sign(e.deltaY)*.6,5,20);
      e.preventDefault();return;
    }
    if(!inspector.active)return;
    inspector.altitude=zoomInspection(inspector.altitude,Math.sign(e.deltaY)*.75);
    e.preventDefault();
  },{passive:false});
  const look=$('lookZone');
  look.addEventListener('pointerdown',e=>{lookDrag={id:e.pointerId,x:e.clientX,y:e.clientY};look.setPointerCapture(e.pointerId);e.preventDefault()});
  look.addEventListener('pointermove',e=>{if(!lookDrag||lookDrag.id!==e.pointerId)return;lookMove(e.clientX-lookDrag.x,e.clientY-lookDrag.y,.004);lookDrag.x=e.clientX;lookDrag.y=e.clientY;e.preventDefault()});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])look.addEventListener(event,resetPointerLook);
  const pad=$('pad'),stick=$('stick');
  function padMove(e){
    const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    const dx=e.clientX-cx,dy=e.clientY-cy,l=Math.max(1,Math.hypot(dx,dy)),k=Math.min(46,l)/l;
    axes.x=dx/46*k;axes.z=-dy/46*k;
    stick.style.transform='translate('+dx*k+'px,'+dy*k+'px)';
  }
  pad.addEventListener('pointerdown',e=>{stickDrag=e.pointerId;pad.setPointerCapture(e.pointerId);padMove(e);e.preventDefault()});
  pad.addEventListener('pointermove',e=>{if(stickDrag===e.pointerId)padMove(e)});
  function padStop(e){if(stickDrag===e.pointerId){stickDrag=null;axes={x:0,z:0};stick.style.transform=''}}
  for(const event of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(event,padStop);
  $('jump').onclick=jump;
  $('run').addEventListener('pointerdown',e=>{runTouch=true;e.currentTarget.setPointerCapture(e.pointerId)});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])$('run').addEventListener(event,()=>runTouch=false);
  $('toggleGlobe').onclick=()=>setGlobe(!globe);
  $('pipelineAudit').onclick=runPipelineAudit;
  $('terrainCoverage').onclick=runGlobalTerrainCoverage;
  $('terrainPerspective').onclick=runTerrainPerspectiveAudit;
  $('erosionPilot').onclick=()=>requestErosionPilot();
  $('erosionPilotWet').onclick=()=>requestErosionPilot({wetReference:true});
  $('erosionPilotGlobal').onclick=()=>requestErosionPilot({globalInletReference:true});
  $('mountainNext').onclick=travelToNextMountainView;
  $('mountainPeakGlobe').onclick=focusHighestSummitOnGlobe;
  $('mountainPeakView').onclick=travelToHighestSummitView;
  $('mountainVista').onclick=travelToRuggedMountainVista;
  $('globalProvinceNext').onclick=travelToNextGlobalProvince;
  $('globeTravelConfirm').onclick=travelToSelectedGlobePoint;
  $('coastTravel').onclick=travelToCoast;
  $('planetViewMode').onchange=e=>setPlanetColorMode(e.target.value);
  $('climateMonth').oninput=e=>setClimateMonth(e.target.value);
  $('climateHour').oninput=e=>setSolarHour(e.target.value,{manual:true});
  $('seasonalLight').onchange=e=>{
    sunlightEnabled=e.target.checked;
    updateSeasonalLighting();
    updateClimateReadout();
  };
  $('polarNorth').onclick=()=>setPolarView(89.5);
  $('polarSouth').onclick=()=>setPolarView(-89.5);
  $('polarEquator').onclick=()=>setPolarView(0);
  setClimateMonth(6);
  setSolarHour(12);
  $('wire').onclick=()=>{wire=!wire;terrainMat.wireframe=wire};
  $('firstPersonFov').oninput=e=>setFirstPersonFovDegrees(Number(e.target.value));
  $('planetFlow').onclick=togglePlanetFlow;
  $('h52').onclick=requestH52;
  $('h521').onclick=requestH521;
  $('h522').onclick=requestH522;
  $('h522Travel').onclick=travelToLocalRiverCorridor;
  $('h521wet').onclick=()=>requestH521({anchorDirection:
    [0.26279416561381835,0.8409413299642188,-0.47302949810487305]});
  $('inspect').onclick=()=>setInspection(!inspector.active);
  $('inspectMap').onclick=()=>setInspectionMapTheme('hydrology');
  $('inspectClimate').onclick=()=>setInspectionMapTheme('biome');
  $('inspectFlux').onclick=()=>setInspectionMapTheme('flux');
  $('fluxMapMode').onchange=e=>{fluxMapMode=e.target.value;renderInspectionMap()};
  $('inspect3D').onclick=()=>setInspectionMapView(false);
  for(const checkbox of document.querySelectorAll('#mapLayerControls input[data-layer]')){
    checkbox.checked=Boolean(hydroMapLayers[checkbox.dataset.layer]);
    checkbox.addEventListener('change',()=>{
      hydroMapLayers[checkbox.dataset.layer]=checkbox.checked;
      renderInspectionMap();
    });
  }
  const mapCanvas=$('hydroMap');
  let mapDrag=null;
  mapCanvas.addEventListener('pointerdown',e=>{
    if(!inspector.active||!inspector.mapView)return;
    mapDrag={id:e.pointerId,sx:e.clientX,sy:e.clientY,
      startX:inspector.x,startZ:inspector.z,moved:false};
    mapCanvas.setPointerCapture(e.pointerId);e.preventDefault();
  });
  mapCanvas.addEventListener('pointermove',e=>{
    if(!mapDrag||mapDrag.id!==e.pointerId||!hydroMapLayout)return;
    const dx=e.clientX-mapDrag.sx,dy=e.clientY-mapDrag.sy;
    if(Math.hypot(dx,dy)>5)mapDrag.moved=true;
    if(!mapDrag.moved)return;
    const limit=hydroMapData?.half-1200||6900;
    inspector.x=THREE.MathUtils.clamp(mapDrag.startX-dx/hydroMapLayout.scale,-limit,limit);
    inspector.z=THREE.MathUtils.clamp(mapDrag.startZ+dy/hydroMapLayout.scale,-limit,limit);
    renderInspectionMap();e.preventDefault();
  });
  mapCanvas.addEventListener('pointerup',e=>{
    if(!mapDrag||mapDrag.id!==e.pointerId)return;
    if(!mapDrag.moved&&hydroMapLayout){
      const p=hydroMapLayout.unproject(e.clientX,e.clientY);
      const node=getHydrologyMapNode(hydroMapData,p.x,p.z);
      if(node.withinMap){
        hydroMapSelected=node;
        const cell=ensureCoupledModel().nodes[node.id];
        const clusterNo=node.x<0?(node.z<0?0:2):(node.z<0?1:3);
        const climate=climateSample(cell.direction,{dayOfYear:climateDay,
          terrain:{heightMeters:node.elevationMeters,land:node.elevationMeters>=0}});
        $('mapProbe').textContent='Klynge K'+clusterNo+' · punkt '+node.id+
          ' · kote '+node.elevationMeters.toFixed(2)+' m'+
          ' · nedbørfelt '+(ensureCoupledModel().landAreaM2[node.id]/1e6).toFixed(2)+' km²'+
          ' · utløpsnode '+node.outletNodeId+
          ' (modellert bidrag, ikke vannføring)'+
          '\nBiom: '+climate.biomeName+' · T '+climate.monthlyTemperatureC.toFixed(1)+
          ' °C · P '+climate.annualPrecipitationMm.toFixed(0)+' mm/år'+
          (inspector.mapTheme==='flux'?
            '\nH.5: '+ensureClimateHydrology().atNode(node.id,Number($('climateMonth').value)).localEffectiveRunoffMm.toFixed(2)+
            ' mm lokal avrenning; '+ensureClimateHydrology().atNode(node.id,Number($('climateMonth').value)).routedDischargeM3s.toFixed(4)+
            ' m³/s beregnet oppstrøms vanntransport (ikke målt).':'');
        renderInspectionMap();
      }
    }
    mapDrag=null;
  });
  mapCanvas.addEventListener('pointercancel',()=>mapDrag=null);
  mapCanvas.addEventListener('wheel',e=>{
    if(!inspector.active||!inspector.mapView)return;
    inspector.altitude=zoomInspection(inspector.altitude,Math.sign(e.deltaY)*.65);
    renderInspectionMap();e.preventDefault();
  },{passive:false});
  window.addEventListener('resize',()=>renderInspectionMap());
  $('inspectExit').onclick=()=>setInspection(false);
  $('inspectReset').onclick=resetInspection;
  $('inspectMinus').onclick=()=>{
    inspector.altitude=zoomInspection(inspector.altitude,-1);
    updateInspectionCamera(0);
  };
  $('inspectPlus').onclick=()=>{
    inspector.altitude=zoomInspection(inspector.altitude,1);
    updateInspectionCamera(0);
  };
  $('coupled').onclick=()=>{
    if(globe)setGlobe(false);
    coupledShown=!coupledShown;
    if(coupledShown){ensureCoupledOverlay();coupledOverlay.visible=true}
    else if(coupledOverlay)coupledOverlay.visible=false;
    $('coupled').textContent=coupledShown?'Skjul regionalt nett':'Koblede regioner';
    const summary=summarizeCoupling(ensureCoupledModel());
    $('report').textContent=JSON.stringify({
      coupledHydrology:summary,
      watershedConnectivity:watershedConnectivity?.summary??null,
      warning:'Klyngeoverføringer er akkumulerte arealer, IKKE vannføring. Utenfor 32 km ukjent.'
    },null,2);
  };
  $('hydro').onclick=()=>{
    hydroShown=!hydroShown;
    if(hydroShown){
      planetFlowShown=false;
      if(planetFlowOverlay)planetFlowOverlay.visible=false;
      $('planetFlowInfo').hidden=true;
      $('planetFlow').textContent='Vannføring (planet H.5.1)';
      $('planetFlow').setAttribute('aria-pressed','false');
      if(!globe)setGlobe(true);
      ensureHydrologyOverlay();
    }
    if(hydroOverlay)hydroOverlay.visible=hydroShown;
    $('hydro').textContent=hydroShown?'Skjul vannnett':'Hydrologi (globus)';
  };
  $('audit').onclick=()=>{
    const s=survey(1024),near=findGround(player.x,player.z);
    const localCenter=directionFromTangent(frame,player.x,player.z);
    regionalHydro=buildRegionalHydrology(localCenter,{
      sizeMeters:16000,cellMeters:500,
      minStreamCells:12,minStreamCatchmentKm2:2,
      tributaryCells:40,mainstemCells:120
    });
    diagnostic={...profile(),survey:s,continentalRelief:continentalReliefSurvey(2048),hydrology:hydro?drainageSummary(hydro.drainage):null,hydrologyCalibration:hydro?calibratedSummary(hydro.drainage):null,regionalHydrology:summarizeRegionalHydrology(regionalHydro),coupledHydrology:summarizeCoupling(ensureCoupledModel()),inspection:inspectionStatus(),tiles:{active:active.size,pending:queue.length},
      player:{x:player.x,z:player.z,collisionFromMesh:!!near,collisionTileMeters:near?.size??null},
      note:'Browser/WebGL appearance, streaming and collision require manual verification'};
    $('report').textContent=JSON.stringify(diagnostic,null,2);
  };
}
function animate(t){
  const raw=t-lastFrame,last=performance.now(),dt=raw>1000?0:Math.min(.05,Math.max(0,raw/1000));lastFrame=t;
  fps=fps*.92+(raw>0?1000/raw:.0)*.08;
  if(!document.hidden){
    if(!globe&&!inspector.active&&bootReady)updatePlayer(dt);
    if(!inspector.mapView){
      if(performance.now()-lastReplan>220){lastReplan=performance.now();planTiles()}
      processQueue();
      if(recolorQueue.length)refreshTerrainPalettes();
    }
    if(inspector.active)updateInspectionCamera(dt);else updateCamera();
    if(globe){
      // Physical solar time is controlled by the clock; the globe does
      // not auto-spin independently of the chosen solar hour.
      globeCamera.position.set(Math.sin(globeRot)*globeZoom*Math.cos(globeLat),
        Math.sin(globeLat)*globeZoom,
        Math.cos(globeRot)*globeZoom*Math.cos(globeLat));
      globeCamera.lookAt(0,0,0);renderer.render(globeScene,globeCamera);
    }else if(inspector.active&&inspector.mapView){
      // A 32km 250m diagnostic canvas is expensive. Paint on actual map
      // changes, not indefinitely every 110ms while the mouse is idle.
      const signature=inspector.x.toFixed(2)+'|'+inspector.z.toFixed(2)+'|'+inspector.altitude.toFixed(2);
      if(signature!==lastMapSignature&&performance.now()-lastMapRender>140)
        renderInspectionMap();
    }else renderer.render(scene,inspector.active?inspectionCamera:camera);
    if(t-lastHUD>400){
      lastHUD=t;
      const q=directionFromTangent(frame,player.x,player.z),s=terrainSample(q),g=findGround(player.x,player.z);
      $('position').textContent=(globe?'Globus':inspector.active?'Inspeksjon':'Spiller')+' · kote '+s.heightMeters.toFixed(1)+' m · '+s.relief;
      if(!globe&&!inspector.active)updateClimateReadout();
      $('metrics').textContent='Fysisk R: '+(R/1000).toLocaleString('nb-NO')+' km | seed '+EARTH_SEED+
        '\nFPS: '+fps.toFixed(0)+' | aktive tiles: '+active.size+' | i kø: '+queue.length+
        '\nLokale 64 m chunks: '+[...active.values()].filter(x=>x.data.tile.size===CHUNK_METERS).length+
        '\nKollisjon: '+(g?'terrengtrekanter '+g.size+' m':'venter på nærmesh')+
        '\nGenerert/frigjort: '+built+'/'+disposed+' | max byggesteg '+maxBuildMs.toFixed(1)+' ms';
    }
  }
}
try{
  boot.advance('world',30,'Beregner planet og startområde');
  spawn=chooseSpawn();frame=createTangentFrame(spawn.direction);
  player={x:0,z:0,yaw:0,pitch:-.12,verticalSpeed:0,verticalOffset:0};
  boot.advance('graphics',38,'Starter grafikkmotoren');
  renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    renderer.setAnimationLoop(null);
    boot.fail(new Error('Grafikkforbindelsen ble brutt. Last inn siden på nytt.'),'WEBGL_CONTEXT_LOST');
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  renderer.setSize(innerWidth,innerHeight);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  document.body.insertBefore(renderer.domElement,document.body.firstChild);
  scene=new THREE.Scene();scene.background=fogColor;
  scene.fog=new THREE.FogExp2(fogColor,terrainVisibilitySettings(0).fogDensity);
  defaultFog=scene.fog;
  groundAmbient=new THREE.HemisphereLight(0xe4f4ff,0x72805c,2.0);scene.add(groundAmbient);
  groundSun=new THREE.DirectionalLight(0xfff1cc,2.5);groundSun.position.set(-2000,4000,1400);scene.add(groundSun);
  // 75° vertical caused exaggerated wide-angle/fisheye-like perception.
  // Rectilinear 55° resembles a normal monitor viewing distance better.
  camera=new THREE.PerspectiveCamera(firstPersonFovDeg,innerWidth/innerHeight,.08,terrainVisibilitySettings(0).farPlaneMeters);
  inspectionCamera=new THREE.PerspectiveCamera(66,innerWidth/innerHeight,1,50000);
  globeScene=new THREE.Scene();globeScene.background=new THREE.Color(0x06101b);
  globeAmbient=new THREE.AmbientLight(0xffffff,.07);globeScene.add(globeAmbient);
  globeSunLamp=new THREE.DirectionalLight(0xffffff,2.65);globeSunLamp.position.set(0,1,10);globeScene.add(globeSunLamp);
  globeCamera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,100);
  initInput();
  // Initial safe spawn must also receive daylight, regardless of longitude.
  setSolarHour(globalHourForLocalNoon(spawn.direction));
  planTiles();
  boot.advance('terrain',50,'Forbereder terreng-chunks');
  renderer.setAnimationLoop(t=>{
    try{if(boot.state().status!=='failed')animate(t)}
    catch(error){renderer.setAnimationLoop(null);boot.fail(error,'RENDER_LOOP')}
  });
  $('enter').onclick=()=>{$('start').hidden=true};
  window.addEventListener('resize',()=>{
    camera.aspect=innerWidth/innerHeight;globeCamera.aspect=camera.aspect;
    inspectionCamera.aspect=camera.aspect;
    camera.updateProjectionMatrix();globeCamera.updateProjectionMatrix();inspectionCamera.updateProjectionMatrix();
    renderer.setSize(innerWidth,innerHeight);
  });
  window.AFTERFALL_EARTH_LAB=Object.freeze({
    getFirstPersonCamera:()=>firstPersonCameraMetrics(firstPersonFovDeg,camera.aspect),
    setFirstPersonFieldOfView:setFirstPersonFovDegrees,
    getErosionPilotStatus:()=>({...erosionPilotStatus}),
    getErosionPilotSummary:()=>erosionPilotResult?.summary??null,
    getGlobalHydrologyCoupling:()=>erosionPilotResult?.globalCoupling??null,
    getRegionalHydrologyHandoff:()=>erosionPilotResult?.regionalHandoff??null,
    getPlanetaryBoundaryGates:()=>erosionPilotResult?.planetaryBoundary??null,
    getRunoffOwnershipAudit:()=>erosionPilotResult?.runoffOwnership??null,
    runGlobalTerrainCoverage,
    getGlobalTerrainCoverage:()=>globalTerrainCoverage,
    runTerrainPerspectiveAudit,
    getTerrainPerspectiveReport:()=>terrainPerspectiveReport,
    getCoastalTravelStatus:()=>coastalTravelStatus,
    travelToCoast,
    getOceanRendering:()=>({revision:OCEAN_SURFACE_REV,
      activeMeshes:oceanMeshes.size,pendingTiles:oceanQueue.length,
      generatedMeshes:oceanBuilt,surfaceTriangles:oceanTriangles,
      shorelineClipping:true,waterLevelMeters:0,
      physicalOceanSurfaceMeshes:oceanMeshes.size>0,
      freshwaterRiverMeshes:false,hydrologicalErosionApplied:false,
      survey:oceanSurvey}),
    getDistantMountainLOD:()=>({revision:DISTANT_MOUNTAIN_LOD_REV,
      activeMeshes:distantMountainMeshes.size,pendingMeshes:distantMountainQueue.length,
      visibleCandidates:distantMountainWanted.size,built:distantMountainBuilds,
      farCameraMeters:DISTANT_MOUNTAIN_LOD_CONFIG.farCameraMeters,
      preservesOriginalPhysicalSummitHeight:true}),
    getErosionPilotCrossSection:()=>erosionPilotResult?.crossSection??[],
    requestErosionPilot,
    getPipelineAudit:()=>pipelineAuditResult,
    requestPipelineAudit:runPipelineAudit,
    getMountainStructure:mountainStructureDiagnostics,
    getGlobalReliefDiagnostics:globalReliefDiagnostics,
    getGlobalProvinceView:globalProvinceView,
    travelToNextGlobalProvince,
    getHighestMountainSummit:inspectHighestSummit,
    focusHighestSummitOnGlobe,
    travelToHighestSummitView,
    getRuggedMountainVista:selectRuggedMountainVista,
    travelToRuggedMountainVista,
    travelToNextMountainView,
    getMountainViewStatus:()=>({...mountainViewStatus}),
    getGlobeReliefPreview:()=>{
      const pos=globeMesh?.geometry?.getAttribute('position');
      let minimumRadius=Infinity,maximumRadius=-Infinity;
      if(pos)for(let i=0;i<pos.count;i++){
        const r=Math.hypot(pos.getX(i),pos.getY(i),pos.getZ(i));
        minimumRadius=Math.min(minimumRadius,r);
        maximumRadius=Math.max(maximumRadius,r);
      }
      return {visualExaggeration:GLOBE_RELIEF_VISUAL_EXAGGERATION,
        physicalEarthRadiusMeters:R,physicalElevationUnaffected:true,
        sampledGlobeVertices:pos?.count??0,
        minimumDisplayRadius:Number.isFinite(minimumRadius)?minimumRadius:null,
        maximumDisplayRadius:Number.isFinite(maximumRadius)?maximumRadius:null,
        radialReliefDisplayed:pos?maximumRadius-minimumRadius:null};
    },
    getHydrologySummary:()=>hydro?{
      ...drainageSummary(hydro.drainage),calibration:calibratedSummary(hydro.drainage)
    }:null,
    getRegionalHydrologySummary:()=>regionalHydro?summarizeRegionalHydrology(regionalHydro):null,
    getCoupledHydrologySummary:()=>coupled?summarizeCoupling(coupled):null,
    getWatershedConnectivity:()=>watershedConnectivity?.summary??null,
    getClimateHydrologySummary:()=>ensureClimateHydrology().summary,
    getPlanetaryHydrologySummary:()=>ensurePlanetHydrology().summary,
    requestMultiscaleHydrology:requestH52,
    requestInterregionalHydrology:requestH521,
    requestLocalRiverCorridors:requestH522,
    travelToLocalRiverCorridor,
    getLocalRiverCorridorStatus:()=>({...h522Status,visible:h522Shown}),
    getLocalRiverCorridorSummary:()=>h522Result?.summary??null,
    getInterregionalHydrologyStatus:()=>({...h521Status,referenceMode:h521ReferenceMode}),
    getInterregionalHydrologySummary:()=>h521Result?.summary??null,
    getInterregionalHydrologyMonth:(month=Number($('climateMonth').value))=>
      h521Result?.months?.[month-1]??null,
    getInterregionalSeams:(month=Number($('climateMonth').value))=>
      h521Result?.seams?.[month-1]??null,
    getMultiscaleHydrologyStatus:()=>({...h52Status}),
    getMultiscaleHydrologySummary:()=>h52Result?.summary??null,
    getMultiscaleHydrologyMonth:(month=Number($('climateMonth').value))=>
      h52Result?.months?.[month-1]??null,
    getMultiscaleHydrologyGates:(month=Number($('climateMonth').value))=>
      h52Result?.gates?.[month-1]??null,
    getPlanetaryHydrologyNode:(nodeId,month=Number($('climateMonth').value))=>
      ensurePlanetHydrology().atNode(nodeId,month),
    getPlanetaryOceanFlux:(month=Number($('climateMonth').value))=>
      ensurePlanetHydrology().oceanFluxAudit(month),
    getPlanetaryFlowState:()=>({active:planetFlowShown,stats:planetFlowStats,
      selectedMonth:Number($('climateMonth').value),physicalWaterMeshes:false,
      physicalOceanSurfaceMeshes:oceanMeshes.size>0}),
    getClimateHydrologyProbe:(nodeId,month=Number($('climateMonth').value))=>
      ensureClimateHydrology().atNode(nodeId,month),
    getClimateHydrologyTransfers:(month=Number($('climateMonth').value))=>
      ensureClimateHydrology().transferDischarge(watershedConnectivity,month),
    getClimateAt:(latitude,longitude,day=climateDay)=>
      climateSample(directionAt(latitude,longitude),{dayOfYear:day}),
    getClimateState:()=>({dayOfYear:climateDay,
      month:Number($('climateMonth').value),mode:planetColorMode,
      globeLatitudeDeg:globeLat*180/Math.PI,
      axialTiltDeg:AXIAL_TILT_DEGREES,
      solarHour,solarLightingRevision:POLAR_LIGHT_REVISION,
      renderedDayNight:sunlightEnabled,
      climateRevision:CLIMATE_REVISION,biomeRevision:BIOME_REVISION,
      physicalSnow:false,physicalSeaIce:false}),
    getSolarLighting:()=>({...lastSolarState}),
    getInspectionDiagnostics:inspectionStatus,
    getHydrologyBasins:()=>hydro?hydro.drainage.lakeBasins.map(b=>({
      id:b.id,classification:b.classification,areaKm2:b.areaKm2,
      waterLevelMeters:b.waterLevelMeters,maxDepthMeters:b.maxDepthMeters,
      outlet:b.outlet,centerDirection:b.centerDirection})):[],
    getRiverChainSummaries:()=>hydro?hydro.drainage.riverChains.map(r=>({
      id:r.id,source:r.sourceNode,outlet:r.outletNode,reachCount:r.reachFromIds.length,
      lengthKm:r.lengthKm,maxContributingAreaKm2:r.maxContributingAreaKm2})):[],
    getMoveDiagnostics:()=>({...moveDebug,keys:Array.from(keys),globe,bootReady}),
    probeGround:(x=0,z=0)=>{
      const candidates=[...active.values()].filter(r=>contains(r.data.tile,x,z)).map(r=>({
        tile:r.data.tile.id,size:r.data.tile.size,
        xyz:[r.data.tile.x,r.data.tile.z],
        groundY:meshGroundY(r.data,x,z)
      }));
      return {x,z,candidates,ground:findGround(x,z),analytic:analyticGround(x,z)};
    },
    revision:INSPECTION_REV,hydrologyCouplingRevision:COUPLING_REV,planetFoundationRevision:EARTH_LAB_REV,profile,survey,runAudit:()=>({profile:profile(),survey:survey(2048),activeTiles:active.size,collisionReady:!!findGround(player.x,player.z)}),
    getCliffSurfaceStatus:()=>{
      let refinedTiles=0,gradientNormalTiles=0,activeVertexCount=0;
      let maxMeasuredGradient=0;
      for(const [id,item] of active){
        const base=terrainLodSegments(item.data.tile,
          terrainHeight(directionFromTangent(frame,
            item.data.tile.x+item.data.tile.size/2,
            item.data.tile.z+item.data.tile.size/2)));
        if(item.data.segments>base)refinedTiles++;
        if(item.data.analyticCliffNormals)gradientNormalTiles++;
        activeVertexCount+=item.data.vertices.length/3;
        maxMeasuredGradient=Math.max(maxMeasuredGradient,
          terrainCliffMetrics.get(id)?.maxGradient??0);
      }
      return {revision:CLIFF_SURFACE_REV,refinedTiles,gradientNormalTiles,
        activeVertexCount,maxMeasuredGradient,collisionChunkMeters:CHUNK_METERS,
        collisionChunkSegments:8,activeTiles:active.size};
    },
    getTerrainSeamStatus:()=>{
      let stitchedCells=0,addedEdgeVertices=0,stitchedTiles=0;
      for(const {data} of active.values()){
        stitchedCells+=data.seamStatistics?.stitchedCells??0;
        addedEdgeVertices+=data.seamStatistics?.addedEdgeVertices??0;
        if(data.seamStatistics?.stitchedCells)stitchedTiles++;
      }
      return {revision:TERRAIN_LOD_SEAMS_REV,skirtTriangles:0,
        stitchedTiles,stitchedCells,addedEdgeVertices,
        activeTiles:active.size,seamPlans:terrainSeamPlans.size,
        pending:queue.length};
    },
    getGlobeTravelState:()=>({...travelState,globe,travelLoading}),
    chooseGlobeTravelPoint:selectGlobePointByDirection,
    travelToSelectedGlobePoint,
    getPlayer:()=>({direction:directionFromTangent(frame,player.x,player.z),x:player.x,z:player.z,yaw:player.yaw,pitch:player.pitch}),getStreaming:()=>({active:active.size,pending:queue.length,built,disposed,maxBuildMs,fps,
      ...terrainVisibilitySettings(terrainHeight(directionFromTangent(frame,player.x,player.z)),{
        touch:window.matchMedia?.('(pointer: coarse)')?.matches??false})})
  });
}catch(e){boot.fail(e,'ENGINE_INITIALIZATION');console.error(e)}
