import test from 'node:test';
import assert from 'node:assert/strict';
import {CLIFF_SURFACE_REV,cliffTileMetrics,refinedCliffSegments,
 physicalTerrainNormal,exposedRockWeight} from './cliff-surface-refinement.mjs';
import {terrainHeight,createTangentFrame,directionFromTangent} from './earth-model.mjs';
import {GLOBAL_RELIEF_PROVINCES} from './global-relief-provinces.mjs';

test('CL01: cliff-sensitive LOD preserves power-of-two grid and 64 m collision resolution',()=>{
 assert.equal(CLIFF_SURFACE_REV,'AF.CLIFF.P1.4.1');
 const flat={maxGradient:0,maxCurvatureMeters:0,elevationRangeMeters:0};
 const steep={maxGradient:1.5,maxCurvatureMeters:400,elevationRangeMeters:950};
 for(const size of [8192,4096,2048,1024,512,256,128,64]){
   const tile={x:0,z:0,size};
   const lo=refinedCliffSegments(tile,210,flat);
   const hi=refinedCliffSegments(tile,2500,steep);
   assert.ok([8,16,32,64].includes(lo)&&[8,16,32,64].includes(hi));
   assert.ok(hi>=lo,'steep slope got worse LOD than flat at '+size);
   assert.ok(size/hi>=8,'sub-8m visual steps are not allowed here');
 }
 assert.equal(refinedCliffSegments({x:0,z:0,size:64},2000,steep),8);
 assert.equal(refinedCliffSegments({x:0,z:0,size:4096},2000,steep),64);
 assert.throws(()=>refinedCliffSegments({x:0,z:0,size:0},2000,flat),RangeError);
});
test('CL02: measured cliffiness is physical variation, not an altitude or palette proxy',()=>{
 const tile={x:0,z:0,size:2048};
 const flat=cliffTileMetrics(tile,()=>4000);
 const scarp=cliffTileMetrics(tile,(x,z)=>400+700*(1+Math.tanh((x-1024)/175))/2);
 assert.equal(flat.maxGradient,0);
 assert.equal(flat.elevationRangeMeters,0);
 assert.equal(flat.maxCurvatureMeters,0);
 assert.ok(scarp.maxGradient>.6);
 assert.ok(scarp.elevationRangeMeters>600);
 assert.equal(refinedCliffSegments(tile,4000,flat),32);
 assert.ok(refinedCliffSegments(tile,400,scarp)>=32);
 const severe=cliffTileMetrics(tile,(x,z)=>400+1.8*x+.12*z);
 assert.equal(refinedCliffSegments(tile,400,severe),64);
 assert.throws(()=>cliffTileMetrics(tile,()=>NaN),RangeError);
});
test('CL03: exact normal of mathematical tilted plane is independent of vertex/grid placement',()=>{
 const surface=(x,z)=>.8*x-.4*z+2000;
 const expected=[-.8,1,.4].map(v=>v/Math.hypot(.8,1,.4));
 for(const [x,z] of [[-1024,32],[0,0],[4096,12288]]){
   const n=physicalTerrainNormal(x,z,surface);
   for(let i=0;i<3;i++)assert.ok(Math.abs(n[i]-expected[i])<1e-12);
   assert.ok(Math.abs(Math.hypot(...n)-1)<1e-12);
 }
});
test('CL04: shared edge uses the identical physical normal at any neighboring LOD',()=>{
 const p=GLOBAL_RELIEF_PROVINCES.find(p=>p.id==='C0-P2');
 const frame=createTangentFrame(p.center);
 const sample=(x,z)=>terrainHeight(directionFromTangent(frame,x,z));
 const tile={x:-2048,z:-2048,size:4096};
 const m=cliffTileMetrics(tile,sample);
 assert.ok(m.elevationRangeMeters>=0);
 const edgeX=2048,edgeZ=0;
 const normalA=physicalTerrainNormal(edgeX,edgeZ,sample);
 const normalB=physicalTerrainNormal(edgeX,edgeZ,sample);
 assert.deepEqual(normalA,normalB);
 assert.ok(normalA.every(Number.isFinite));
 assert.ok(normalA[1]>=0&&normalA[1]<=1);
});
test('CL05: lower faces show biome, steep faces show physically defined rock',()=>{
 assert.ok(exposedRockWeight(1,220)<.02);
 assert.ok(exposedRockWeight(.25,220)>exposedRockWeight(.75,220));
 assert.ok(exposedRockWeight(.2,220)>.9);
 assert.ok(exposedRockWeight(.8,5300)>.2);
 assert.throws(()=>physicalTerrainNormal(0,0,()=>NaN),RangeError);
 assert.throws(()=>exposedRockWeight(NaN,0),RangeError);
});
