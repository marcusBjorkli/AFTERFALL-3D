import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildPlanetaryClimateHydrology} from './planetary-hydrology-h51.mjs';
import {buildGlobalHydrologyCoupling} from './global-hydrology-coupling-p151.mjs';
import {buildPlanetaryBoundaryGates,PLANETARY_BOUNDARY_GATES_REV}
 from './planetary-boundary-gates-p153.mjs';
import {preErosionTerrainHeight,directionAt,R,EARTH_SEED}
 from './earth-model.mjs';

const calibrated=buildCalibratedEarthHydrology(32,{
 minUpstreamLandCells:8,minCatchmentKm2:28000,
 tributaryCells:20,mainstemCells:60,heightAt:preErosionTerrainHeight
});
const planetary=buildPlanetaryClimateHydrology(calibrated);
const audit=buildGlobalHydrologyCoupling(calibrated,planetary);
const at=anchorDirection=>buildPlanetaryBoundaryGates(calibrated,planetary,audit,{
 anchorDirection
});
const reference=()=>at(calibrated.graph.nodes[2973].direction);
const close=(a,b,tol=1e-9)=>assert.ok(
 Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*tol,
 `${a} != ${b}`);

test('GB153-01: H.5.1 great-circle inlet/outlet boundary flux is receiver-conservative on all months',()=>{
 const x=reference(),s=x.summary;
 assert.equal(s.revision,PLANETARY_BOUNDARY_GATES_REV);
 assert.equal(s.seed,EARTH_SEED);assert.equal(s.radiusMeters,R);
 assert.equal(s.localSpanKm,256);assert.equal(s.localCellMeters,2000);
 assert.equal(s.globalGuideCellKm,audit.summary.nominalCellKm);
 assert.ok(s.canonicalGlobalNodesInside>=1);
 assert.ok(s.canonicalGlobalIncomingEdges>0||s.canonicalGlobalOutgoingEdges>0);
 assert.equal(s.all12CoarseBudgetConserved,true);
 assert.ok(s.maxCoarseRelativeBudgetError<1e-8);
 for(let m=1;m<=12;m++){
   const a=x.atMonth(m);
   close(a.localCoarseRunoffM3+a.boundaryIncomingM3,
     a.boundaryOutgoingM3+a.internalOceanM3);
   close(a.physicallyMatchedCandidateM3+a.unresolvedM3,
     a.boundaryIncomingM3);
   assert.ok(a.relativeMappedInflowError<1e-8);
 }
});
test('GB153-02: coastal/land classification never invents a river at an unmatched gate',()=>{
 const x=reference(),s=x.summary;
 assert.equal(s.importedIntoPhysical256kmModel,false);
 assert.equal(s.globallyAuthoritative250mRiverLocations,false);
 assert.equal(s.runoffSourceOwnershipReconciled,false);
 assert.equal(s.globalErosionApplied,false);
 assert.equal(s.canonicalGlobalIncomingEdges,
   x.incoming.length);
 assert.equal(s.canonicalGlobalOutgoingEdges,
   x.outgoing.length);
 for(const e of x.incoming){
   assert.equal(calibrated.drainage.downstream[e.from],e.to);
   if(e.landMatch)assert.ok(e.separationMeters<=3200);
 }
 for(const e of x.unresolved)assert.ok(
   !e.landMatch||!e.sourceLand||!e.receiverLand);
});
test('GB153-03: 2km candidate boundary gates have stable geodetic IDs and physical land',()=>{
 const x=reference();
 const ids=new Set();
 for(const gate of x.gateList){
   assert.ok(gate.id>=0&&gate.id<129*129);
   assert.ok(gate.row===0||gate.row===128||
     gate.col===0||gate.col===128);
   assert.equal(ids.has(gate.id),false);
   ids.add(gate.id);
   assert.ok(gate.elevationMeters>0);
   assert.ok(gate.separationMeters<=3200);
   assert.ok(gate.sourceEdges.length>=1);
   for(const e of gate.sourceEdges){
     assert.equal(calibrated.drainage.downstream[e.from],e.to);
   }
   assert.equal(gate.monthlyM3s.length,12);
 }
 const sixth=x.matchedGateReport(6);
 assert.equal(sixth.length,x.gateList.length);
 sixth.forEach(g=>{
   assert.ok(g.modeledCoarseIncomingM3s>=0);
   assert.equal(g.monthlyM3s,undefined);
 });
 assert.throws(()=>x.matchedGateReport(0),RangeError);
 assert.throws(()=>x.atMonth(13),RangeError);
});
test('GB153-04: polar/face seams and other world points pass the same water ledger',()=>{
 for(const d of [directionAt(86,0),directionAt(-87,160),
   directionAt(28,17),directionAt(-18,155),directionAt(37,-109)]){
   const x=at(d);
   assert.equal(x.summary.globalErosionApplied,false);
   for(const m of x.summary.monthly){
     assert.ok(m.relativeCoarseWaterBudgetError<1e-8);
     close(m.localCoarseRunoffM3+m.boundaryIncomingM3,
       m.boundaryOutgoingM3+m.internalOceanM3);
   }
 }
});
test('GB153-05: malformed planet/month/anchor is rejected',()=>{
 const d=calibrated.graph.nodes[2973].direction;
 assert.throws(()=>buildPlanetaryBoundaryGates(null,planetary,audit,{
   anchorDirection:d}),TypeError);
 assert.throws(()=>buildPlanetaryBoundaryGates(calibrated,planetary,
   {summary:{...audit.summary,globalWaterBudgetClosed:false}},{
     anchorDirection:d}),TypeError);
 assert.throws(()=>buildPlanetaryBoundaryGates(calibrated,planetary,audit,{
   anchorDirection:[0,0,0]}),TypeError);
 assert.throws(()=>buildPlanetaryBoundaryGates(calibrated,planetary,audit,{
   anchorDirection:d,cellMeters:1250}),RangeError);
});

test('GB153-06: actual H.5.1 cube-face receiver crossing remains a single geographic flux',()=>{
 const faceEdge=audit.connections.find(e=>e.faceCrossing&&
   calibrated.graph.nodes[e.from].elevation>0&&
   calibrated.graph.nodes[e.to].elevation>0);
 assert.ok(faceEdge,'Expected physical cross-face continental drainage edge');
 const patch=at(calibrated.graph.nodes[faceEdge.to].direction);
 assert.ok(patch.summary.crossCubeFaceIncomingEdges>=1);
 const tagged=patch.incoming.filter(e=>e.fromFace!==e.toFace);
 assert.ok(tagged.some(e=>e.from===faceEdge.from&&e.to===faceEdge.to));
 const month=patch.atMonth(6);
 assert.ok(month.relativeCoarseWaterBudgetError<1e-9);
 assert.ok(month.boundaryIncomingM3>=0);
 assert.equal(patch.summary.globalErosionApplied,false);
});
