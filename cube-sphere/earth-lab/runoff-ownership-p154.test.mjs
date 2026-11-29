import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildPlanetaryClimateHydrology} from './planetary-hydrology-h51.mjs';
import {buildGlobalHydrologyCoupling} from './global-hydrology-coupling-p151.mjs';
import {buildPlanetaryBoundaryGates} from './planetary-boundary-gates-p153.mjs';
import {auditRunoffSourceOwnership,RUNOFF_OWNERSHIP_REV}
 from './runoff-ownership-p154.mjs';
import {preErosionTerrainHeight,EARTH_SEED,directionAt}
 from './earth-model.mjs';

const c=buildCalibratedEarthHydrology(32,{
 heightAt:preErosionTerrainHeight,minUpstreamLandCells:8,
 minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60
});
const planet=buildPlanetaryClimateHydrology(c);
const global=buildGlobalHydrologyCoupling(c,planet);
const create=direction=> {
 const patch=buildPlanetaryBoundaryGates(c,planet,global,{anchorDirection:direction});
 return {patch,owned:auditRunoffSourceOwnership(c,planet,global,patch)};
};
let cached;
const example=()=>cached??=create(c.graph.nodes[2939].direction);
function near(a,b,tol=1e-9){
 assert.ok(Math.abs(a-b)<Math.max(1,Math.abs(a),Math.abs(b))*tol,
   'Budget mismatch: '+a+' vs '+b);
}
test('O154-01: H.5.1 external Q remains disjoint from possible local climate source coverage',()=>{
 const {owned,patch}=example(),s=owned.summary;
 assert.equal(s.revision,RUNOFF_OWNERSHIP_REV);
 assert.equal(s.seed,EARTH_SEED);
 assert.equal(s.canonicalSourceGraph,true);
 assert.equal(s.eachExternalSourceImportedAtMostOnce,true);
 assert.equal(s.detectsCoarseFineRunoffOverlap,true);
 assert.equal(s.globalRunoffInjectedIntoRegionalModel,false);
 assert.equal(s.globalTerrainEroded,false);
 assert.equal(s.authoritativeDownscalingComplete,false);
 assert.ok(s.eligibleOutsideLandSourceNodes>0);
 assert.ok(s.ambiguousLandSourceNodes>=1);
 assert.ok(s.exclusionDistanceKm>350);
 assert.equal(s.geodeticGateCandidates,patch.gateList.length);
});
test('O154-02: every month partitions real global incoming Q, with no invented meters cubed',()=>{
 const {owned,patch}=example();
 for(let month=1;month<=12;month++){
   const a=owned.atMonth(month),b=patch.atMonth(month);
   near(a.allGlobalIncomingM3,b.boundaryIncomingM3);
   near(a.firstEntryOutsideOnlyM3+a.withheldUnprovenOwnershipM3,
     a.allGlobalIncomingM3);
   near(a.eligibleMatchedCandidateM3+a.eligibleUnmatchedM3,
     a.firstEntryOutsideOnlyM3);
   assert.ok(a.withheldUnprovenOwnershipM3>=0);
   assert.ok(a.relativeMassClassificationError<1e-9);
   assert.ok(a.relativeCandidateError<1e-9);
   assert.equal(a.regionalQActuallyModified,false);
   const reports=owned.crossingReport(month);
   near(reports.reduce((s,v)=>s+v.modeledTotalM3s,0)*
       [31,28,31,30,31,30,31,31,30,31,30,31][month-1]*86400,
     a.allGlobalIncomingM3);
   for(const x of reports){
     assert.ok(x.provenOutsideFirstEntryM3s<=x.modeledTotalM3s+1e-8);
     assert.ok(x.withheldM3s>=0);
   }
 }
});
test('O154-03: global gate report uses actual canonical source IDs without duplicated inflow',()=>{
 const {owned,patch}=example();
 const x=owned.crossingReport(6);
 assert.ok(x.length>0);
 assert.equal(x.length,patch.incoming.length);
 assert.equal(new Set(x.map(e=>e.from+':'+e.to)).size,x.length);
 const gates=owned.gateReport(6);
 assert.ok(gates.length>0);
 for(const g of gates){
   assert.ok(patch.gateList.some(p=>p.id===g.id));
   assert.ok(g.outsideOnlyM3s<=g.totalM3s+1e-8);
   assert.ok(g.withheldM3s>=0);
 }
});
test('O154-04: multiple continents and polar regions remain source-disjoint',()=>{
 for(const d of [
   directionAt(85,15),directionAt(-84,105),
   directionAt(28,17),directionAt(-21,155),directionAt(38,-109)]){
   const {owned}=create(d);
   assert.equal(owned.summary.globalRunoffInjectedIntoRegionalModel,false);
   for(const m of owned.summary.monthly){
     assert.ok(m.relativeMassClassificationError<1e-8);
     assert.ok(m.relativeCandidateError<1e-8);
   }
 }
});
test('O154-05: malformed / missing input rejected before source ownership audit',()=>{
 const {patch,owned}=example();
 assert.throws(()=>auditRunoffSourceOwnership(c,planet,global,null),TypeError);
 assert.throws(()=>auditRunoffSourceOwnership(c,planet,global,patch,{coarseFootprintFactor:0.6}),TypeError);
 assert.throws(()=>owned.atMonth(13),RangeError);
 assert.throws(()=>owned.gateReport(0),RangeError);
 assert.throws(()=>owned.crossingReport(-1),RangeError);
 assert.throws(()=>owned.sourceIsProvenOutside(-1),RangeError);
});
