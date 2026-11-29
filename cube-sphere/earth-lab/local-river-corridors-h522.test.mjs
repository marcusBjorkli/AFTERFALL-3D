import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
import {buildLocalRiverCorridors,LOCAL_RIVER_REV}
  from './local-river-corridors-h522.mjs';

const global=buildCalibratedEarthHydrology(32,{
 minUpstreamLandCells:8,minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60
});
const terrain=(d,x,z)=>350+.014*z+.006*Math.abs(x);
const synthetic=()=>({monthlyPrecipitationMm:150,monthlyTemperatureC:18,
 potentialEvapotranspirationMm:110});
let h=null,river=null;
const get=()=>{
 h??=buildInterregionalHydrology(global,{
  heightAt:terrain,climateAt:synthetic,spinupYears:0
 });
 return h;
};
const corridors=()=>river??=buildLocalRiverCorridors(get(),{
 month:6,minDischargeM3s:.01,maxEdges:1500,heightAt:terrain
});

test('LR01: local river corridors exactly follow existing 250 m receiver IDs',()=>{
 const h=get(),r=corridors();
 assert.equal(r.summary.revision,LOCAL_RIVER_REV);
 assert.equal(r.summary.parentSpanKm,128);
 assert.equal(r.summary.childSpanKm,32);
 assert.equal(r.summary.localGridMeters,250);
 assert.equal(r.summary.refinedSamplingMeters,62.5);
 assert.ok(r.corridors.length>40);
 for(const e of r.corridors){
  assert.equal(h.nested.child.downstream[e.from],e.to);
  assert.equal(e.samples.length,5);
  assert.ok(e.dischargeM3s>=.01);
  assert.equal(e.dischargeM3s,h.nested.monthlyDischargeM3s[5][e.from]);
  assert.ok(e.receiverDischargeM3s>=e.dischargeM3s);
 }
});
test('LR02: sub-cell centerlines start/end at exactly the shared DEM nodes',()=>{
 const h=get(),r=corridors();
 for(const e of r.corridors){
  for(const [id,sample] of [[e.from,e.samples[0]],[e.to,e.samples.at(-1)]]){
   const node=h.nested.child.nodes[id];
   assert.ok(Math.abs(sample.x-node.local.x)<1e-8);
   assert.ok(Math.abs(sample.z-node.local.z)<1e-8);
  }
  assert.ok(e.samples.every(s=>Number.isFinite(s.terrainY)));
  assert.ok(e.samples.every(s=>Math.abs(s.x)<=16000.00001&&Math.abs(s.z)<=16000.00001));
 }
 assert.ok(r.summary.maxActualSegmentMeters<130);
 assert.equal(r.summary.terrainSamplingErrors,0);
});
test('LR03: no fake river meshes, flux changes, or terrain excavation',()=>{
 const h=get(),before=Float64Array.from(h.nested.monthlyDischargeM3s[5]);
 const r=corridors();
 assert.equal(r.summary.physicalWaterMeshes,false);
 assert.equal(r.summary.terrainExcavation,false);
 assert.equal(r.summary.conservativeDischargeSource,true);
 assert.equal(r.summary.knownExternalInflowBeyond128Km,false);
 assert.equal(r.summary.internalSeamTerminals,0);
 assert.deepEqual(h.nested.monthlyDischargeM3s[5],before);
 assert.ok(h.summary.monthlyMaxGlobalRelativeError<1e-10);
});
test('LR04: render budget limits only display paths and never hydrological water',()=>{
 const h=get();
 const tiny=buildLocalRiverCorridors(h,{
  month:6,maxEdges:12,minDischargeM3s:0,heightAt:terrain
 });
 assert.equal(tiny.corridors.length,12);
 assert.ok(tiny.summary.candidateRiverEdges>=12);
 assert.equal(tiny.summary.displayClipped,true);
 assert.ok(h.atMonth(6).relativeGlobalError<1e-10);
});
test('LR05: river reaches can cross 16 km cluster boundaries without stopping',()=>{
 const r=corridors();
 assert.ok(r.summary.seamCrossings>0);
 assert.equal(r.summary.dischargeMonotonicityViolations,0);
 assert.equal(r.summary.internalSeamTerminals,0);
 assert.ok(r.corridors.some(e=>e.seamCrossing));
});
test('LR06: dry forcing cannot produce false water corridors',()=>{
 const dry=buildInterregionalHydrology(global,{
  heightAt:terrain,spinupYears:0,
  climateAt:()=>({monthlyPrecipitationMm:0,monthlyTemperatureC:18,
    potentialEvapotranspirationMm:100})
 });
 const r=buildLocalRiverCorridors(dry,{month:6,heightAt:terrain});
 assert.equal(r.corridors.length,0);
 assert.equal(r.summary.candidateRiverEdges,0);
});
test('LR07: invalid month, threshold, and budget fail deterministically',()=>{
 assert.throws(()=>buildLocalRiverCorridors(get(),{month:13}),RangeError);
 assert.throws(()=>buildLocalRiverCorridors(get(),{maxEdges:0}),RangeError);
 assert.throws(()=>buildLocalRiverCorridors(get(),{minDischargeM3s:-1}),RangeError);
 assert.throws(()=>buildLocalRiverCorridors(get(),{subdivision:1}),RangeError);
 assert.throws(()=>buildLocalRiverCorridors({}),TypeError);
});
test('LR08: real climate may produce dry river map; it must not invent water',()=>{
 const real=buildInterregionalHydrology(global,{
  anchorDirection:global.graph.nodes[2973].direction
 });
 const r=buildLocalRiverCorridors(real,{month:6,minDischargeM3s:.08});
 assert.equal(r.summary.seed,206414);
 assert.ok(r.summary.renderedRiverEdges>=0);
 assert.equal(r.summary.dischargeMonotonicityViolations,0);
 assert.ok(r.summary.maxActualSegmentMeters<140);
 assert.equal(r.summary.physicalWaterMeshes,false);
});
