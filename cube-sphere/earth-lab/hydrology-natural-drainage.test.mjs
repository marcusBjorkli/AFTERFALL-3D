import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {buildHydrologyAnalysisMap} from './hydrology-analysis-map.mjs';
import {chooseSpawn} from './earth-model.mjs';

const global=buildCalibratedEarthHydrology(32,{minUpstreamLandCells:8,
  minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60});
const opts={
  anchorDirection:chooseSpawn().direction,regionSizeMeters:8000,
  cellMeters:250,outletPolicy:'open-boundary',routingMode:'steepest-filled',
  minStreamLandCells:64,minStreamCatchmentKm2:4,
  tributaryCells:256,mainstemCells:640
};
const interior=e=>Math.min(8000-Math.abs(e.fromLocal.x),
  8000-Math.abs(e.fromLocal.z))>250;
const real=buildCoupledRegionalHydrology(global,opts);
test('ND01: real lowland relief retains open boundaries and routes channels through interior',()=>{
  const legacy=buildCoupledRegionalHydrology(global,{
    ...opts,outletPolicy:'topography-first',routingMode:'priority-tree'
  });
  assert.ok(legacy.riverEdges.length>100);
  // Detailed lowlands now contain real local relief. The previous test
  // expectation of zero interior channels depended on a near-flat DEM.
  assert.ok(legacy.riverEdges.filter(interior).length>100);
  assert.equal(real.summary.openBoundaryOutlets,true);
  assert.equal(real.summary.outletPolicy,'open-boundary');
  assert.equal(real.summary.routingMode,'steepest-filled');
  assert.equal(real.summary.exteriorTerminals,256);
  assert.equal(real.summary.internalSeamTerminals,0);
  assert.ok(real.riverEdges.length>100,
    'Real detailed terrain should contain eligible interior drainage paths');
  assert.ok(real.riverEdges.filter(interior).length/real.riverEdges.length>.7,
    'Open boundary policy must not concentrate river candidates on tile edges');
  for(const edge of real.riverEdges)
    assert.equal(real.downstream[edge.from],edge.to);
  assert.equal(real.summary.catchmentMassRelativeError,0);
  const map=buildHydrologyAnalysisMap(real);
  assert.equal(map.summary.openBoundaryOutlets,true);
  assert.equal(map.summary.mappedReaches,real.riverEdges.length);
  assert.ok(map.summary.maxInteriorContributingAreaKm2>4);
  assert.ok(map.contributingAreaKm2.some(area=>area>=.25));
});
test('ND02: physically sloping synthetic valley creates interior branching channels',()=>{
  const valley=buildCoupledRegionalHydrology(global,{
    ...opts,
    // Analytic test DEM only, never substitute for actual planet terrain.
    // Elevation declines north; side slopes feed a gently sinuous thalweg.
    heightAt:(_,x,z)=>160-.009*z+
      .000004*Math.pow(x-450*Math.sin(z/2400),2)
  });
  assert.ok(valley.riverEdges.length>120,'Synthetic valley should drain');
  assert.ok(valley.riverEdges.filter(interior).length/valley.riverEdges.length>.8,
    'An actual valley should produce substantial interior channels');
  assert.ok(valley.summary.crossRegionReaches>0);
  assert.ok(valley.summary.catchmentMassRelativeError<1e-12);
  assert.equal(valley.summary.internalSeamTerminals,0);
  const map=buildHydrologyAnalysisMap(valley);
  assert.ok(map.summary.maxInteriorContributingAreaKm2>8);
  assert.equal(map.summary.mappedReaches,valley.riverEdges.length);
  for(const edge of valley.riverEdges){
    assert.equal(valley.downstream[edge.from],edge.to);
    assert.ok(edge.waterHeadMeters>edge.receiverWaterHeadMeters);
  }
});
test('ND03: terrain-steepest receivers have no loops and route every sample to a real exterior',()=>{
  for(const v of real.nodes){
    let cur=v.id,steps=0;
    while(real.downstream[cur]>=0){
      const receiver=real.downstream[cur];
      assert.ok(real.nodes[cur].neighbors.includes(receiver));
      assert.ok(real.spill[cur]>real.spill[receiver]);
      cur=receiver;
      assert.ok(++steps<real.nodes.length);
    }
    assert.equal(real.nodes[cur].boundary,true);
  }
  const total=real.terminalIds.reduce((sum,id)=>sum+real.landAreaM2[id],0);
  assert.ok(Math.abs(total-256e6)<1e-4);
  for(const patch of real.patches){
    assert.equal(patch.nodeIds.length,33*33);
  }
});
test('ND04: deterministic routing and policy validation',()=>{
  const copy=buildCoupledRegionalHydrology(global,opts);
  assert.deepEqual(real.summary,copy.summary);
  assert.deepEqual(real.downstream,copy.downstream);
  assert.deepEqual(real.riverEdges,copy.riverEdges);
  for(const invalid of [
    {...opts,routingMode:'river-corners'},
    {...opts,outletPolicy:'pinned-all'},
  ])assert.throws(()=>buildCoupledRegionalHydrology(global,invalid));
});
