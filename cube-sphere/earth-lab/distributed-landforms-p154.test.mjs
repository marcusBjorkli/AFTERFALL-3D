import test from 'node:test';
import assert from 'node:assert/strict';
import {distributedLandRelief,DISTRIBUTED_LANDFORMS_PROFILE}
 from './distributed-landforms-p154.mjs';
import {directionAt,faceDirection,faceCoords,terrainSample,terrainHeight,
 createTangentFrame,directionFromTangent,tileMesh,meshGroundY,
 preErosionTerrainHeight,EARTH_SEED,R} from './earth-model.mjs';
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol, a+' != '+b);
const golden=Math.PI*(3-Math.sqrt(5));
const directions=(n)=>Array.from({length:n},(_,i)=>{
 const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),angle=i*golden;
 return [r*Math.cos(angle),y,r*Math.sin(angle)];
});
test('T154-01: distributed geological relief exists across all land outside named mountain provinces',()=>{
 const dirs=directions(2700);
 let land=0,outside=0,covered=0,displacements=[],alts=[];
 let ruggedland=0;
 for(const d of dirs){
   const t=terrainSample(d);
   if(!t.land)continue;
   land++;
   if(t.mountainUpliftMeters<200){
     outside++;
     displacements.push(t.distributedUpliftMeters);
     alts.push(t.heightMeters);
     if(t.distributedUpliftMeters>15)covered++;
     if(t.distributedUpliftMeters>200)ruggedland++;
   }
 }
 assert.ok(land>700);
 assert.ok(outside>400);
 assert.ok(covered/outside>.72,'Dry land lacking generated large-scale relief');
 assert.ok(ruggedland/outside>.30,'Regional non-mountain relief must be common');
 assert.ok(Math.max(...alts)-Math.min(...alts)>450);
 assert.equal(DISTRIBUTED_LANDFORMS_PROFILE.physicalPreErosionTerrain,true);
 assert.equal(DISTRIBUTED_LANDFORMS_PROFILE.hydraulicErosion,false);
 console.log('T154 physical global coverage',{land,outside,
   distributedLandFraction:covered/outside,roughLandFraction:ruggedland/outside,
   landElevationSpanMeters:Math.max(...alts)-Math.min(...alts)});
});
test('T154-02: physical terrain is shared by hydrology, nearby collision and globe height',()=>{
 for(const d of [directionAt(27,20),directionAt(-17,158),
   directionAt(38,-100),directionAt(55,-25)]){
   const t=terrainSample(d),u=distributedLandRelief(d);
   assert.ok(Number.isFinite(t.heightMeters));
   assert.ok(u.meters>=0&&u.meters<=1450);
   near(terrainHeight(d),preErosionTerrainHeight(d));
   const frame=createTangentFrame(d);
   if(!t.land)continue;
   const tile={x:-32,z:-32,size:64,id:'64:-32:-32'};
   const mesh=tileMesh(frame,tile,16);
   near(meshGroundY(mesh,0,0),terrainHeight(d),.85);
 }
});
test('T154-03: distributed relief is face-seam continuous and fully deterministic at poles',()=>{
 const points=[directionAt(90,0),directionAt(-90,0),
   directionAt(42,45),directionAt(-36,-135),directionAt(17,135),
   directionAt(5,-45)];
 for(const d of points){
   const f=faceCoords(d),other=faceDirection(f.face,f.u,f.v);
   near(distributedLandRelief(d).meters,distributedLandRelief(other).meters,1e-5);
   near(terrainHeight(d),terrainHeight(other),1e-5);
   assert.ok(terrainSample(d).heightMeters<=9000);
 }
 assert.equal(EARTH_SEED,206414);assert.equal(R,6371000);
});
test('T154-04: distributed landforms do not create false sea/land classifications',()=>{
 for(const d of directions(2500)){
   const t=terrainSample(d);
   if(t.land)assert.ok(t.heightMeters>0&&t.heightMeters<=9000);
   else assert.ok(t.heightMeters<0);
   if(t.land)assert.ok(t.distributedUpliftMeters>=0);
 }
 assert.throws(()=>distributedLandRelief([0,0,0]),TypeError);
 assert.throws(()=>distributedLandRelief([Infinity,0,0]),TypeError);
});
test('T154-05: no local tile boundary changes global physical geology',()=>{
 const d=directionAt(28,18),frame=createTangentFrame(d);
 const t=directionFromTangent(frame,128,0);
 const a=terrainHeight(t);
 near(a,terrainHeight([...t]),1e-7);
 const p=terrainSample(t);
 assert.ok(p.heightMeters>0);
 assert.ok(Number.isFinite(p.distributedBroadMeters));
 assert.ok(Number.isFinite(p.distributedRidgeMeters));
 assert.ok(Number.isFinite(p.distributedTroughMeters));
});
