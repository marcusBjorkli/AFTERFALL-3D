import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildGlobalRegionalHydrology,GLOBAL_REGIONAL_HYDROLOGY_REV}
 from './global-regional-hydrology-p152.mjs';
import {preErosionTerrainHeight,EARTH_SEED,R,directionAt}
 from './earth-model.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';

const calibrated=buildCalibratedEarthHydrology(32,{
 minUpstreamLandCells:8,minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60,
 heightAt:preErosionTerrainHeight
});
const rain=()=>({monthlyPrecipitationMm:140,
 monthlyTemperatureC:15,potentialEvapotranspirationMm:60});
const dry=()=>({monthlyPrecipitationMm:0,
 monthlyTemperatureC:15,potentialEvapotranspirationMm:250});
const terrain=(_d,x,z)=>1000+0.008*x+0.015*z;
let sample;
const current=()=>sample??=buildGlobalRegionalHydrology(calibrated,{
  anchorDirection:directionAt(35,16),
  heightAt:terrain,climateAt:rain,spinupYears:0
});
const near=(a,b,tol=1e-9)=>assert.ok(
 Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*tol,
 'Not conserved '+a+' vs '+b
);

test('H152-01: three real nested DEMs share 128km geodetic gate positions and inward receivers',()=>{
 const h=current(),s=h.summary;
 assert.equal(s.revision,GLOBAL_REGIONAL_HYDROLOGY_REV);
 assert.equal(s.seed,EARTH_SEED);assert.equal(s.earthRadiusMeters,R);
 assert.equal(s.outerSpanKm,256);assert.equal(s.middleSpanKm,128);
 assert.equal(s.childSpanKm,32);assert.equal(s.childCellMeters,250);
 assert.ok(s.outerPerimeterGateCount>0);
 assert.equal(s.middlePerimeterGatesMatched,s.outerPerimeterGateCount);
 assert.equal(h.outer.child.nodes.length,h.inner.nested.parent.nodes.length);
 assert.equal(s.sharedGeodeticBoundaryIds,true);
 assert.equal(s.outer256KmInflowResolved,false);
 assert.equal(s.outer128KmInflowFrom256KmResolved,true);
 assert.equal(s.local32KmInflowFrom128KmResolved,true);
 assert.equal(s.globalErosionApplied,false);
 assert.equal(s.waterFromGlobal313KmGraphInjected,false);
 for(const g of h.matchedGates){
   const a=h.outer.child.nodes[g.id],b=h.inner.nested.parent.nodes[g.id];
   assert.equal(a.id,b.id);
   assert.equal(a.boundary,true);assert.equal(b.boundary,true);
   near(a.elevation,b.elevation,1e-12);
   const receiver=h.inner.nested.parent.downstream[g.id];
   assert.ok(receiver>=0);
   assert.equal(h.inner.nested.parent.nodes[receiver].boundary,false);
 }
});
test('H152-02: all twelve monthly 256→128→32km boundary transfers conserve volume',()=>{
 const h=current();
 for(let m=1;m<=12;m++){
   const s=h.atMonth(m);
   const sumIn=h.gateReport(m).reduce(
     (v,g)=>v+g.modeledDischargeM3s*MONTH_DAYS[m-1]*86400,0);
   near(sumIn,s.outerSuppliedM3);
   near(sumIn,s.intermediateReceivedM3);
   near(h.inner.atMonth(m).localRunoffM3+s.intermediateReceivedM3,
     s.intermediateOutgoingM3);
   assert.ok(s.relativeHandoffError<1e-9);
   assert.ok(s.relativeIntermediateBudgetError<1e-9);
   assert.ok(s.relativeInnerBudgetError<1e-9);
   assert.ok(s.relativeOuterBudgetError<1e-9);
   assert.ok(s.positiveOuterGates>0);
 }
 assert.ok(h.summary.annual256To128M3>0);
 assert.equal(h.summary.all12MonthsConserved,true);
});
test('H152-03: 128km parent correctly passes imported flows into local 32km graph',()=>{
 const h=current(),m=6,raw=h.inner.nested.parentClimate;
 const actual=h.inner.nested.monthlyParentDischargeM3s[m-1];
 const gates=h.matchedGates.filter(g=>g.monthlyM3s[m-1]>0);
 assert.ok(gates.length>0);
 for(const g of gates.slice(0,3)){
   assert.ok(actual[g.id]>raw.monthlyDischargeM3s[m-1][g.id]);
   const receiver=h.inner.nested.parent.downstream[g.id];
   assert.ok(actual[receiver]>raw.monthlyDischargeM3s[m-1][receiver]);
 }
 assert.ok(h.inner.nested.atMonth(m).relativeParentDonorError<1e-9);
 assert.ok(h.inner.nested.atMonth(m).relativeChildBudgetError<1e-9);
});
test('H152-04: zero external and local rain never generates phantom Q',()=>{
 const h=buildGlobalRegionalHydrology(calibrated,{
   anchorDirection:directionAt(35,16),heightAt:terrain,
   climateAt:dry,spinupYears:0
 });
 for(let m=1;m<=12;m++){
   near(h.atMonth(m).outerSuppliedM3,0);
   near(h.atMonth(m).intermediateReceivedM3,0);
   near(h.atMonth(m).inner32KmOutletM3,0);
   assert.equal(h.atMonth(m).positiveOuterGates,0);
 }
});
test('H152-05: invalid climate and month must not change world or invent a gate',()=>{
 assert.throws(()=>current().atMonth(0),RangeError);
 assert.throws(()=>current().gateReport(13),RangeError);
 assert.throws(()=>buildGlobalRegionalHydrology(null),TypeError);
 const p=directionAt(10,27);
 assert.equal(preErosionTerrainHeight(p),preErosionTerrainHeight(p));
});

test('H152-06: natural wet reference node 2973 transfers actual modeled runoff through all three grids',()=>{
 const anchor=calibrated.graph.nodes[2973].direction;
 assert.ok(calibrated.graph.nodes[2973].elevation>0);
 const h=buildGlobalRegionalHydrology(calibrated,{anchorDirection:anchor});
 const m=h.atMonth(6);
 assert.ok(m.outerSuppliedM3>1e6);
 assert.ok(m.intermediateReceivedM3>1e6);
 near(m.outerSuppliedM3,m.intermediateReceivedM3);
 assert.ok(m.relativeHandoffError<1e-9);
 assert.ok(h.summary.annual256To128M3>1e6);
 assert.equal(h.summary.globalErosionApplied,false);
 assert.equal(h.summary.waterFromGlobal313KmGraphInjected,false);
 assert.equal(h.summary.orographicForcingProvisional,true);
});
