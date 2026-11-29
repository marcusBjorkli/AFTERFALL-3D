import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology}
 from './hydrology-calibration.mjs';
import {buildPlanetaryClimateHydrology}
 from './planetary-hydrology-h51.mjs';
import {buildGlobalHydrologyCoupling,canonicalGlobalRegionOwners,
 GLOBAL_HYDROLOGY_COUPLING_REV} from './global-hydrology-coupling-p151.mjs';
import {preErosionTerrainHeight,EARTH_SEED,R,directionAt}
 from './earth-model.mjs';

const calibrated=buildCalibratedEarthHydrology(32,{
 minUpstreamLandCells:8,minCatchmentKm2:28000,
 tributaryCells:20,mainstemCells:60,heightAt:preErosionTerrainHeight
});
let cache;
const global=()=>cache??=(()=>{
 const planetary=buildPlanetaryClimateHydrology(calibrated);
 return {planetary,coupled:buildGlobalHydrologyCoupling(calibrated,planetary)};
})();
const near=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*tol,
  a+' != '+b);

test('GC01: full global 6-face Cube-Sphere uses exactly one region per canonical vertex',()=>{
 const {coupled}=global(),s=coupled.summary;
 assert.equal(s.revision,GLOBAL_HYDROLOGY_COUPLING_REV);
 assert.equal(s.seed,EARTH_SEED);
 assert.equal(s.radiusMeters,R);
 assert.equal(s.cubeFaces,6);
 assert.equal(s.regionCount,96);
 assert.equal(s.nodes,calibrated.graph.nodeCount);
 assert.ok(s.crossRegionEdges>0&&s.crossCubeFaceEdges>0);
 assert.equal(s.interiorBoundaryTerminals,0);
 assert.equal(s.oceanTerminalNodes,calibrated.drainage.oceanOutlets);
 assert.equal(s.externalGlobalInflowUnknown,false);
 assert.equal(s.external128KmInflowRemappedTo250m,false);
 assert.equal(s.globalErosionApplied,false);
 assert.equal(s.physicalLocalChannelsGenerated,false);
 assert.equal(coupled.owners.length,s.nodes);
 assert.equal(coupled.regionIds.length,s.regionCount);
 assert.equal(canonicalGlobalRegionOwners(calibrated).counts.reduce((a,b)=>a+b,0),s.nodes);
});
test('GC02: all 12 months conserve Q locally, between global regions and at ocean',()=>{
 const {coupled,planetary}=global();
 for(let month=1;month<=12;month++){
   const result=coupled.summary.monthly[month-1];
   assert.equal(result.month,month);
   assert.ok(result.generatedRunoffM3>=0);
   assert.ok(result.wetCrossRegionLinks>0);
   assert.ok(result.crossRegionTransportM3>0);
   assert.ok(result.maxRegionalRelativeError<1e-9);
   assert.ok(result.globalRelativeError<1e-9);
   near(result.generatedRunoffM3,result.oceanOutflowM3);
   near(result.generatedRunoffM3,
     planetary.oceanFluxAudit(month).sourceRunoffM3);
   for(const region of coupled.monthlyLedger(month))
     near(region.localGeneratedM3s+region.upstreamIncomingM3s,
       region.downstreamOutgoingM3s+region.oceanOutflowM3s);
 }
});
test('GC03: each global transfer is an actual receiver edge, not a painted seam corridor',()=>{
 const {coupled}=global();
 for(const edge of coupled.connections){
   assert.equal(calibrated.drainage.downstream[edge.from],edge.to);
   assert.notEqual(edge.fromRegion,edge.toRegion);
   assert.ok(edge.distanceMeters>0);
   assert.equal(coupled.owners[edge.from],edge.fromRegion);
   assert.equal(coupled.owners[edge.to],edge.toRegion);
 }
 const wet=coupled.transferReport(6);
 assert.ok(wet.length>0);
 assert.ok(wet.every(v=>v.modeledDischargeM3s>0));
 assert.ok(coupled.transferReport(6,{positiveOnly:false}).length>=wet.length);
 assert.throws(()=>coupled.monthlyLedger(0),RangeError);
 assert.throws(()=>coupled.transferReport(13),RangeError);
});
test('GC04: poles and cube-face corner paths cross real receiver owners until ocean',()=>{
 const {coupled}=global();
 const north=calibrated.graph.nodes.reduce((a,b)=>a.direction[1]>b.direction[1]?a:b);
 const south=calibrated.graph.nodes.reduce((a,b)=>a.direction[1]<b.direction[1]?a:b);
 const seams=calibrated.graph.nodes.filter(n=>n.aliases>1);
 assert.ok(seams.length>0);
 for(const node of [north,south,...seams.filter(n=>n.aliases===3)]){
   const route=coupled.traceToOcean(node.id);
   assert.ok(route.oceanReached);
   assert.ok(route.route.length>0);
   assert.ok(route.route.length<=calibrated.graph.nodeCount);
   assert.ok(calibrated.graph.nodes[route.oceanNodeId].elevation<=0);
   assert.ok(route.regions.length>0);
 }
 assert.throws(()=>coupled.traceToOcean(-2),RangeError);
});
test('GC05: deterministic multi-resolution audit regions never introduce internal sinks',()=>{
 const {planetary}=global();
 for(const div of [2,4,8]){
   const x=buildGlobalHydrologyCoupling(calibrated,planetary,{
     regionsPerFaceSide:div});
   assert.equal(x.summary.regionCount,6*div*div);
   assert.equal(x.summary.interiorBoundaryTerminals,0);
   assert.equal(x.summary.oceanTerminalNodes,
     calibrated.drainage.oceanOutlets);
   assert.ok(x.summary.crossRegionEdges>0);
 }
 assert.throws(()=>canonicalGlobalRegionOwners(calibrated,{regionsPerFaceSide:3}),RangeError);
});
test('GC06: dry-weather planet does not invent cross-region freshwater',()=>{
 const dry=buildPlanetaryClimateHydrology(calibrated,{
  climateAt:()=>({monthlyPrecipitationMm:0,monthlyTemperatureC:20,
    potentialEvapotranspirationMm:210}),spinupYears:0});
 const coupled=buildGlobalHydrologyCoupling(calibrated,dry);
 for(const m of coupled.summary.monthly){
   near(m.generatedRunoffM3,0);
   near(m.oceanOutflowM3,0);
   near(m.crossRegionTransportM3,0);
   assert.equal(m.wetCrossRegionLinks,0);
 }
});
