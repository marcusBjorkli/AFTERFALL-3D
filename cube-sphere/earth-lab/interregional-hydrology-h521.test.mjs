import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildInterregionalHydrology,INTERREGIONAL_REV}
  from './interregional-hydrology-h521.mjs';
import {EARTH_SEED} from './earth-model.mjs';

const global=buildCalibratedEarthHydrology(32,{
  minUpstreamLandCells:8,minCatchmentKm2:28000,
  tributaryCells:20,mainstemCells:60
});
const terrain=(d,x,z)=>350+.01*z+.003*Math.abs(x);
const rain=()=>({monthlyPrecipitationMm:150,monthlyTemperatureC:18,
  potentialEvapotranspirationMm:110});
let memo;
const model=()=>memo??=buildInterregionalHydrology(global,{
  heightAt:terrain,climateAt:rain,spinupYears:0
});
const approx=(a,b)=>assert.ok(Math.abs(a-b)<=
  1e-10*Math.max(1,Math.abs(a),Math.abs(b)),`${a} !== ${b}`);

test('RG01: 4 64km parents share exactly one 128km graph, with no artificial interior outlets',()=>{
  const h=model();
  assert.equal(h.summary.revision,INTERREGIONAL_REV);
  assert.equal(h.summary.parentSpanKm,128);
  assert.equal(h.summary.regionalSideKm,64);
  assert.equal(h.summary.regionCount,4);
  assert.equal(h.summary.sharedParentNodes,16641);
  assert.equal(h.summary.sharedChildNodes,16641);
  assert.equal(h.summary.internalSeamTerminals,0);
  assert.equal(h.nested.parent.summary.internalSeamTerminals,0);
  assert.equal(h.nested.child.summary.internalSeamTerminals,0);
  assert.equal(h.summary.noPhysicalRiverMeshes,true);
  assert.equal(h.summary.enclosingParentBoundaryStillOpen,true);
});
test('RG02: crossing transfers point to the same existing downstream receiver IDs',()=>{
  const h=model();
  assert.ok(h.summary.crossRegionLinks>0);
  assert.equal(h.summary.canonicalCrossRegionLinks,h.summary.crossRegionLinks);
  assert.equal(h.transfers.length,h.summary.crossRegionLinks);
  for(const e of h.transfers){
    assert.equal(h.nested.parent.downstream[e.from],e.to);
    assert.notEqual(e.fromRegion,e.toRegion);
    assert.ok(e.fromRegion>=0&&e.fromRegion<4);
    assert.ok(e.toRegion>=0&&e.toRegion<4);
    assert.equal(h.nested.parent.nodes[e.from].id,e.from);
  }
});
test('RG03: all monthly cluster budgets close with seam transport counted as flux, not new rain',()=>{
  const h=model();
  for(let month=1;month<=12;month++){
    const m=h.atMonth(month);
    approx(m.localRunoffM3,m.outerPerimeterOutflowM3);
    approx(m.internalIncomingTransfersM3,m.internalOutgoingTransfersM3);
    assert.ok(m.maxClusterBudgetError<1e-10);
    assert.ok(m.relativeGlobalError<1e-10);
    for(const v of m.regions){
      approx(v.localRunoffM3+v.crossRegionIncomingM3,
        v.externalOutletM3+v.crossRegionOutgoingM3);
    }
    const transfers=h.seamFlows(month);
    assert.equal(transfers.length,h.summary.crossRegionLinks);
    assert.ok(transfers.every(t=>t.volumeM3>=0&&t.modeledDischargeM3s>=0));
  }
});
test('RG04: the enclosing 128km→32km nested child still receives modeled external supply exactly once',()=>{
  const h=model(),s=h.nested.summary;
  assert.ok(s.annualParentToChildM3>0);
  assert.equal(s.parentSpanKm,128);
  assert.equal(s.childSpanKm,32);
  assert.ok(s.maxChildBudgetRelativeError<1e-10);
  assert.ok(s.maxExternalBudgetRelativeError<1e-10);
  assert.equal(s.externalParentBoundaryFluxKnown,false);
});
test('RG05: uniformly dry climate never fabricates cross-cluster river discharge',()=>{
  const d=buildInterregionalHydrology(global,{heightAt:terrain,spinupYears:0,
    climateAt:()=>({monthlyPrecipitationMm:0,monthlyTemperatureC:20,
      potentialEvapotranspirationMm:110})});
  assert.ok(d.summary.crossRegionLinks>0);
  for(let month=1;month<=12;month++){
    const s=d.atMonth(month);
    assert.equal(s.localRunoffM3,0);
    assert.equal(s.outerPerimeterOutflowM3,0);
    assert.equal(s.internalIncomingTransfersM3,0);
    assert.equal(s.positiveSeamLinks,0);
  }
});
test('RG06: geographic real climate passes budgets, retains seed and no world topology changes',()=>{
  const before=Array.from(global.drainage.downstream);
  const x=buildInterregionalHydrology(global,{
    anchorDirection:global.graph.nodes[2973].direction
  });
  assert.equal(x.nested.parent.summary.seed,EARTH_SEED);
  assert.equal(x.summary.regionCount,4);
  assert.ok(x.summary.monthlyMaxRegionRelativeError<1e-10);
  assert.ok(x.summary.monthlyMaxGlobalRelativeError<1e-10);
  assert.ok(x.atMonth(6).localRunoffM3>0);
  assert.deepEqual(Array.from(global.drainage.downstream),before);
});
test('RG07: malformed dimensions/months are rejected explicitly',()=>{
  assert.throws(()=>buildInterregionalHydrology(global,{
    parentSpanMeters:256000
  }),RangeError);
  assert.throws(()=>buildInterregionalHydrology(global,{
    parentCellMeters:250
  }),RangeError);
  assert.throws(()=>model().atMonth(0),RangeError);
  assert.throws(()=>model().seamFlows(13),RangeError);
});
