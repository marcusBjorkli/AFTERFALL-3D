import test from 'node:test';
import assert from 'node:assert/strict';
import {ridgeValleyLandforms,RIDGE_VALLEY_REV} from './ridge-valley-landforms.mjs';
import {MOUNTAIN_MASSIFS,mountainReliefSample,MOUNTAIN_GENERATOR_REV}
 from './mountain-generator.mjs';
import {R,terrainSample,terrainHeight,createTangentFrame,directionFromTangent,
 tileMesh,meshGroundY,selectTiles,faceCoords,faceDirection,directionAt}
 from './earth-model.mjs';

const m=MOUNTAIN_MASSIFS[0];
function massifDirection(x,z){
 const v=m.center.map((c,i)=>c+m.axis[i]*x/R+m.normal[i]*z/R);
 const n=Math.hypot(...v);return v.map(v=>v/n);
}
test('RV01: P1.3 branch-dependent tectonic relief stays deterministic',()=>{
 assert.equal(RIDGE_VALLEY_REV,'AF.RV.P1.3');
 assert.equal(MOUNTAIN_GENERATOR_REV,'AF.MG.P1.4');
 const a=ridgeValleyLandforms(m.center,6000);
 assert.deepEqual(a,ridgeValleyLandforms(m.center,6000));
 assert.ok(a.mask>.95);
 assert.ok(a.ridgeMeters>0&&a.troughMeters>0);
 assert.deepEqual(ridgeValleyLandforms(m.center,0),
  {meters:0,ridgeMeters:0,troughMeters:0,mask:0});
 assert.throws(()=>ridgeValleyLandforms([0,0,0],500),TypeError);
 assert.throws(()=>ridgeValleyLandforms([1,0,0],-5),TypeError);
});
test('RV02: 40 km alpine core has distinct real crest and trough ranges',()=>{
 let lo=Infinity,hi=-Infinity,deep=0,ridge=0;
 for(let x=-20000;x<=20000;x+=2000){
  for(let z=-20000;z<=20000;z+=2000){
   const t=terrainSample(massifDirection(x,z));
   lo=Math.min(lo,t.heightMeters);hi=Math.max(hi,t.heightMeters);
   deep=Math.max(deep,t.tectonicTroughMeters);
   ridge=Math.max(ridge,t.tectonicRidgeMeters);
   assert.ok(t.land&&t.heightMeters<9000);
  }
 }
 assert.ok(hi-lo>3000,'Core lacks visible elevation variation: '+(hi-lo));
 assert.ok(deep>200,'Tectonic trough relief absent: '+deep);
 assert.ok(ridge>250,'Ridge relief absent: '+ridge);
});
test('RV03: regional mountain shoulder contains a genuine nonflat landscape',()=>{
 const d=directionAt(40.745,4.824),f=createTangentFrame(d);
 const center=terrainSample(d);
 assert.ok(center.land&&center.mountainUpliftMeters>100);
 let min=Infinity,max=-Infinity;
 for(let x=-8000;x<=8000;x+=2000)for(let z=-8000;z<=8000;z+=2000){
  const t=terrainSample(directionFromTangent(f,x,z));
  min=Math.min(min,t.heightMeters);max=Math.max(max,t.heightMeters);
 }
 assert.ok(max-min>400,'Regional 16 km valley has inadequate physical height range');
});
test('RV04: tectonic valleys never replace procedural coastal or ocean mask',()=>{
 const water=terrainSample(directionAt(0,-145));
 assert.equal(water.land,false);
 assert.ok(water.heightMeters<0);
 const mountain=mountainReliefSample(m.center);
 assert.ok(mountain.totalMeters>0);
 assert.ok(Math.abs(mountain.totalMeters-
  Math.max(0,Math.max(mountain.primaryMeters+mountain.summitMeters,
    mountain.sideChainMeters)+mountain.tectonicRidgeMeters-
    mountain.tectonicTroughMeters))<1e-8);
});
test('RV05: non-overlapping legacy 38km and extended P1.5.4A 96km physical quadtree',()=>{
 const tiles=selectTiles(0,0,38000);
 assert.ok(tiles.length>selectTiles(0,0).length);
 assert.ok(tiles.some(t=>t.distance>20000));
 assert.ok(tiles.every(t=>t.size>=64&&Number.isFinite(t.distance)));
 assert.equal(new Set(tiles.map(t=>t.id)).size,tiles.length);
 const horizon=selectTiles(0,0,96000);
 assert.ok(horizon.some(t=>t.size===16384&&t.distance>40000));
 assert.equal(new Set(horizon.map(t=>t.id)).size,horizon.length);
 assert.throws(()=>selectTiles(0,0,110000),RangeError);
});
test('RV06: terrain mesh collision shares the mountain relief at 64 m',()=>{
 const d=massifDirection(4000,2000),f=createTangentFrame(d);
 const m64=tileMesh(f,{x:-32,z:-32,size:64,id:'64:-32:-32'},8);
 const surface=meshGroundY(m64,0,0);
 assert.ok(surface!==null);
 assert.ok(Math.abs(surface-terrainHeight(d))<3);
 const coords=faceCoords(d),roundTrip=faceDirection(coords.face,coords.u,coords.v);
 assert.ok(Math.abs(terrainHeight(roundTrip)-terrainHeight(d))<1e-6);
});

test('RV07: localized fault escarpment creates steep but continuous physical cliffs',()=>{
 let steep=0;
 for(let x=-10000;x<=10000;x+=5000){
   for(let z=10000;z<=30000;z+=5000){
     const d=massifDirection(x,z),f=createTangentFrame(d),h=terrainHeight(d);
     const right=terrainHeight(directionFromTangent(f,250,0));
     const forward=terrainHeight(directionFromTangent(f,0,250));
     steep=Math.max(steep,Math.abs(right-h)/250,Math.abs(forward-h)/250);
   }
 }
 assert.ok(steep>.9,'Fault scarps remain rounded: max gradient '+steep);
});
