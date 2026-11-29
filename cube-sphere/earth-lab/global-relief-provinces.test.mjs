import test from 'node:test';import assert from 'node:assert/strict';
import {GLOBAL_RELIEF_PROFILE,GLOBAL_RELIEF_REV,GLOBAL_RELIEF_PROVINCES,
 globalReliefSample,globalReliefDiagnostics} from './global-relief-provinces.mjs';
import {terrainSample,terrainHeight,chooseSpawn,createTangentFrame,
 directionFromTangent,directionAt,faceCoords,faceDirection,tileMesh,
 meshGroundY,R} from './earth-model.mjs';
import {MOUNTAIN_MASSIFS,MOUNTAIN_GENERATOR_REV} from './mountain-generator.mjs';

test('GR01: distributed geology: 18 provinces spanning all three continents',()=>{
 assert.equal(GLOBAL_RELIEF_REV,'AF.RELIEF.GLOBAL.P1.4');
 assert.equal(GLOBAL_RELIEF_PROFILE.seed,206414);
 assert.equal(GLOBAL_RELIEF_PROVINCES.length,18);
 assert.equal(MOUNTAIN_GENERATOR_REV,'AF.MG.P1.4');
 assert.equal(R,6371000);
 const by=Object.groupBy(GLOBAL_RELIEF_PROVINCES,p=>p.continentId);
 for(const c of ['C0','C1','C2'])assert.equal(by[c].length,6);
 assert.equal(globalReliefDiagnostics().provinceList.length,18);
 assert.equal(MOUNTAIN_MASSIFS.length,6);
});
test('GR02: each continent has real tall and lower mountains, not a visual decal',()=>{
 const samples=[];
 for(const p of GLOBAL_RELIEF_PROVINCES){
   const t=terrainSample(p.center),u=globalReliefSample(p.center);
   assert.equal(t.land,true,p.id+' must be on dry land');
   assert.ok(u.upliftMeters>700,p.id+' missing physical uplift');
   assert.equal(u.continentId,p.continentId);
   const f=createTangentFrame(p.center);
   const elevations=[];
   for(let x=-100000;x<=100000;x+=20000)
     for(let z=-100000;z<=100000;z+=20000){
       const s=terrainSample(directionFromTangent(f,x,z));
       if(s.land)elevations.push(s.heightMeters);
     }
   assert.ok(Math.max(...elevations)-Math.min(...elevations)>1000,
     p.id+' lacks wide physical canyon/ridge relief');
   samples.push(t.heightMeters);
 }
 assert.ok(Math.max(...samples)-Math.min(...samples)>1400);
});
test('GR03: equal-area planet survey finds significant land relief in each continent',()=>{
 let land=0,affected=0,high=0;
 const distributed={C0:0,C1:0,C2:0};
 const count=8192;
 for(let i=0;i<count;i++){
   const y=1-2*(i+.5)/count,ang=i*Math.PI*(3-Math.sqrt(5));
   const c=Math.sqrt(1-y*y),d=[c*Math.cos(ang),y,c*Math.sin(ang)];
   const t=terrainSample(d);
   if(!t.land)continue;
   land++;
   if(t.heightMeters>1800)high++;
   if(t.provinceUpliftMeters>350){
     distributed[t.provinceContinentId]++;affected++;
   }
   assert.ok(t.heightMeters>0&&t.heightMeters<=9000);
 }
 assert.ok(affected/land>.035,'Global uplift remains overly localized');
 assert.ok(affected/land<.20,'Global uplift has consumed too much lowland');
 assert.ok(high/land>.025,'Planet lacks widespread physical mountain terrain');
 for(const c of ['C0','C1','C2'])assert.ok(distributed[c]>30,c+' not distributed');
});
test('GR04: geodetic province height is continuous across the cube-sphere faces',()=>{
 for(const p of GLOBAL_RELIEF_PROVINCES){
  const c=faceCoords(p.center);
  const direction=faceDirection(c.face,c.u,c.v);
  assert.ok(Math.abs(terrainHeight(direction)-terrainHeight(p.center))<1e-4);
 }
 for(const lat of [-50,-20,0,35,62]){
  for(const lon of [-135,-45,45,135]){
   const d=directionAt(lat,lon);
   const a=globalReliefSample(d);
   assert.deepEqual(a,globalReliefSample(d));
   assert.ok(a.upliftMeters>=0);
  }
 }
});
test('GR05: planet ocean, polars, safe spawn and seed are unchanged',()=>{
 for(const p of [[0,-145],[0,95],[-85,0],[85,0]]){
  const d=directionAt(...p),t=terrainSample(d);
  assert.equal(Number.isFinite(t.heightMeters),true);
  if(!t.land)assert.ok(t.heightMeters<0);
 }
 const ocean=terrainSample(directionAt(0,-145));
 assert.equal(ocean.land,false);
 assert.equal(ocean.provinceUpliftMeters,undefined);
 const spawn=chooseSpawn();
 assert.equal(spawn.heightMeters,terrainHeight(spawn.direction));
 assert.ok(spawn.heightMeters>0&&spawn.slope<.22);
});
test('GR06: the physical terrain mesh and player collision share global province height',()=>{
 const p=GLOBAL_RELIEF_PROVINCES.find(x=>x.id==='C2-P4');
 const frame=createTangentFrame(p.center);
 const mesh=tileMesh(frame,{x:-32,z:-32,size:64,id:'GR06'},8);
 const physics=meshGroundY(mesh,0,0);
 const analytic=terrainHeight(p.center);
 assert.ok(physics!==null&&Math.abs(physics-analytic)<3);
 assert.ok(analytic>1000);
});
test('GR07: geological claims explicitly exclude unfinished physical erosion',()=>{
 assert.equal(GLOBAL_RELIEF_PROFILE.hydraulicErosion,false);
 assert.equal(GLOBAL_RELIEF_PROFILE.glacialErosion,false);
 assert.equal(GLOBAL_RELIEF_PROFILE.physicalHeightfield,true);
 assert.throws(()=>globalReliefSample([0,0,0]),TypeError);
 assert.throws(()=>globalReliefSample([NaN,0,0]),TypeError);
});

test('GR08: actual steep escarpments exist on every continent, not just M0',()=>{
 const sites=[['C0-P4',-42000,30000],['C1-P6',-30000,-54000],['C2-P4',12000,-18000]];
 for(const [id,x,z] of sites){
   const p=GLOBAL_RELIEF_PROVINCES.find(p=>p.id===id);
   const f=createTangentFrame(p.center);
   const d=directionFromTangent(f,x,z),h=terrainHeight(d);
   const east=terrainHeight(directionFromTangent(f,x+250,z));
   const north=terrainHeight(directionFromTangent(f,x,z+250));
   const steep=Math.max(Math.abs(east-h),Math.abs(north-h))/250;
   assert.ok(steep>1, id+' lacks actual steep physical cliff: '+steep);
   assert.ok(h>0,'Land cliffs must lie above sea level');
 }
});
