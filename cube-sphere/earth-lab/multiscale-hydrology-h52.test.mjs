import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildMultiscaleHydrology,MULTISCALE_HYDROLOGY_REV}
  from './multiscale-hydrology-h52.mjs';
import {EARTH_SEED,chooseSpawn,directionAt} from './earth-model.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';

const global=buildCalibratedEarthHydrology(32,{
  minUpstreamLandCells:8,minCatchmentKm2:28000,
  tributaryCells:20,mainstemCells:60
});
const summer=()=>({monthlyPrecipitationMm:150,monthlyTemperatureC:18,
  potentialEvapotranspirationMm:110});
const dry=()=>({monthlyPrecipitationMm:0,monthlyTemperatureC:18,
  potentialEvapotranspirationMm:110});
const slope=(d,x,z)=>350+.01*z+.003*Math.abs(x);
let sample=null;
const synthetic=()=>sample??=buildMultiscaleHydrology(global,{
  heightAt:slope,climateAt:summer,spinupYears:0
});
function nearly(a,b,tolerance=1e-10){
  assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*tolerance,
    'Not conservative: '+a+' != '+b);
}
test('MS01: parent and child solve ONE 64km→32km nested catchment with no internal seam outlets',()=>{
  const h=synthetic(),s=h.summary;
  assert.equal(s.revision,MULTISCALE_HYDROLOGY_REV);
  assert.equal(s.seed,EARTH_SEED);
  assert.equal(s.parentSpanKm,64);
  assert.equal(s.childSpanKm,32);
  assert.equal(s.parentNodes,4225);
  assert.equal(s.childNodes,16641);
  assert.equal(s.childClusters,4);
  assert.equal(s.childRegions,16);
  assert.equal(h.parent.summary.internalSeamTerminals,0);
  assert.equal(h.child.summary.internalSeamTerminals,0);
  assert.equal(h.connectivity.summary.interiorClusterBoundaryTerminals,0);
  assert.equal(s.physicalWaterMeshes,false);
  assert.equal(s.childRiverGeometryChanged,false);
  assert.equal(s.externalParentBoundaryFluxKnown,false);
});
test('MS02: each terrestrial imported flow gate has a physical inward DAG receiver, not a boundary sink',()=>{
  const h=synthetic(),gates=h.inspectorGates(6).filter(g=>g.land);
  assert.ok(gates.length>0,'Expected a northern catchment entering the 32km child');
  assert.ok(gates.some(g=>g.modeledInflowM3s>0),'No external simulated runoff crossed boundary');
  assert.equal(h.summary.inletGateCount,gates.length);
  for(const g of gates){
    assert.ok(g.constrainedReceiver>=0);
    assert.equal(h.child.nodes[g.nodeId].boundary,true);
    assert.equal(h.child.nodes[g.constrainedReceiver].boundary,false);
    assert.ok(g.modeledInflowM3s>=0);
  }
  const inlets=new Set(gates.map(g=>g.nodeId));
  assert.equal(inlets.size,gates.length);
});
test('MS03: monthly exterior donor mass is neither fabricated nor duplicated at resolution boundary',()=>{
  const h=synthetic();
  for(let month=1;month<=12;month++){
    const m=h.atMonth(month);
    nearly(m.externalRunoffFromParentM3,
      m.externalInletM3+m.directCoastalTransferM3+
      m.externalRunoffExitingParentM3);
    nearly(m.childTerminalM3,m.internallyGeneratedM3+m.externalInletM3);
    assert.ok(m.relativeChildBudgetError<1e-10);
    assert.ok(m.relativeParentDonorError<1e-10);
    const seconds=MONTH_DAYS[month-1]*86400;
    nearly(h.gateList.filter(g=>g.land)
      .reduce((s,g)=>s+g.monthlyM3s[month-1]*seconds,0),m.externalInletM3);
  }
  assert.ok(h.summary.annualParentToChildM3>0);
});
test('MS04: local hydrological discharge contains incoming modeled freshwater, not only local precipitation',()=>{
  const h=synthetic();
  const incoming=h.inspectorGates(6).find(g=>g.land&&g.modeledInflowM3s>0);
  assert.ok(incoming);
  const gate=h.atNode(incoming.nodeId,6);
  assert.ok(gate.withExternalM3s>gate.localOnlyM3s);
  assert.ok(gate.externalContributionM3s>0);
  const downstream=h.atNode(incoming.constrainedReceiver,6);
  assert.ok(downstream.externalContributionM3s>=gate.externalContributionM3s-1e-8);
  assert.ok(h.childClimate.summary.openBoundary);
  assert.equal(h.summary.externalParentBoundaryFluxKnown,false);
  assert.throws(()=>h.atNode(-1,6),RangeError);
  assert.throws(()=>h.atMonth(13),RangeError);
});
test('MS05: zero modeled precipitation yields no fake donor inflow or rivers, even with constrained inlets',()=>{
  const zero=buildMultiscaleHydrology(global,{
    heightAt:slope,climateAt:dry,spinupYears:0
  });
  assert.ok(zero.summary.inletGateCount>0);
  for(let month=1;month<=12;month++){
    assert.equal(zero.atMonth(month).externalInletM3,0);
    assert.equal(zero.atMonth(month).childTerminalM3,0);
    assert.equal(zero.atMonth(month).internallyGeneratedM3,0);
    assert.equal(zero.atMonth(month).relativeParentDonorError,0);
  }
});
test('MS06: wet-season forcing adds supply but preserves topography and global DAG',()=>{
  const h=synthetic();
  const original=Array.from(global.drainage.downstream);
  const wet=buildMultiscaleHydrology(global,{
    heightAt:slope,spinupYears:0,
    climateAt:()=>({monthlyPrecipitationMm:280,monthlyTemperatureC:18,
      potentialEvapotranspirationMm:80})
  });
  assert.ok(wet.summary.annualParentToChildM3>h.summary.annualParentToChildM3);
  assert.ok(wet.summary.annualChildTerminalM3>h.summary.annualChildTerminalM3);
  assert.deepEqual(Array.from(global.drainage.downstream),original);
});
test('MS07: all four 16km clusters share identical receiving and outgoing node indices',()=>{
  const h=synthetic(),links=h.connectivity.transfers;
  assert.ok(links.length>0);
  for(const edge of links){
    assert.equal(h.child.downstream[edge.fromNode],edge.toNode);
    assert.ok(edge.fromCluster!==edge.toCluster);
    assert.equal(h.child.nodes[edge.fromNode].id,edge.fromNode);
  }
  assert.ok(h.connectivity.summary.crossClusterRunoffLinks>0);
});
test('MS08: invalid dimensions and misconfigured sources fail instead of silently creating water',()=>{
  assert.throws(()=>buildMultiscaleHydrology(global,{
    heightAt:slope,climateAt:summer,parentSpanMeters:24000
  }),RangeError);
  assert.throws(()=>buildMultiscaleHydrology(global,{
    heightAt:slope,climateAt:summer,childCellMeters:333
  }),RangeError);
  assert.throws(()=>buildMultiscaleHydrology(global,{
    heightAt:slope,climateAt:42
  }),TypeError);
});
test('MS10: naturally wet planetary reference area supplies genuine nonzero local cross-boundary flow',()=>{
  // Node 2973 is a deterministic, naturally wet land node for seed 206414.
  // Uses the REAL procedural climate, not synthetic rain forcing.
  const h=buildMultiscaleHydrology(global,{anchorDirection:global.graph.nodes[2973].direction});
  assert.ok(h.summary.inletGateCount>0);
  assert.ok(h.summary.annualParentToChildM3>0);
  assert.ok(h.atMonth(6).positiveInletGates>0);
  assert.ok(h.atMonth(6).externalInletM3>0);
  assert.ok(h.summary.maxChildBudgetRelativeError<1e-10);
  assert.equal(h.summary.externalParentBoundaryFluxKnown,false);
});

test('MS09: real seed climate may genuinely produce a dry patch; never invent external discharge',()=>{
  const h=buildMultiscaleHydrology(global);
  assert.equal(h.summary.seed,206414);
  assert.ok(h.summary.maxChildBudgetRelativeError<1e-10);
  assert.ok(h.summary.maxExternalBudgetRelativeError<1e-10);
  assert.ok(h.atMonth(6).externalInletM3>=0);
  assert.equal(h.summary.physicalWaterMeshes,false);
});
