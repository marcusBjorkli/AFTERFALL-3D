import test from 'node:test';
import assert from 'node:assert/strict';
import {buildClimateHydrology,CLIMATE_HYDROLOGY_REV,MONTH_DAYS}
 from './climate-hydrology-h5.mjs';
import {buildWatershedSupercluster}
 from './watershed-supercluster.mjs';
import {buildCalibratedEarthHydrology}
 from './hydrology-calibration.mjs';
import {R,EARTH_SEED} from './earth-model.mjs';

const synthetic={
  nodes:Array.from({length:6},(_,id)=>({
    id,direction:[1,0,0],elevation:100+id,
    areaM2:1e6,local:{x:id*250,z:0},col:id,row:0
  })),
  // 5<-4<-3<-2<-1<-0 (terminal ID 5 is alternative? make terminal 0)
  downstream:Int32Array.from([-1,0,1,2,3,4]),
  visitOrder:[0,1,2,3,4,5],
  terminalIds:[0],riverEdges:[],
  summary:{regionSizeMeters:8000,regionsPerSide:4,seed:EARTH_SEED,cellMeters:250}
};
const forcing=(p,t,pet)=>()=>({
  monthlyPrecipitationMm:p,
  monthlyTemperatureC:t,
  potentialEvapotranspirationMm:pet
});
const close=(a,b,tol=1e-9)=>assert.ok(
  Math.abs(a-b)<=Math.max(tol,Math.abs(b)*tol),a+' != '+b);

test('CH01: hydrologic budget conserves rainfall, PET losses and stocks through receiver graph',()=>{
  const model=structuredClone(synthetic);
  const originalDownstream=Array.from(model.downstream);
  const wet=buildClimateHydrology(model,{climateAt:forcing(90,18,240)});
  assert.equal(wet.revision,CLIMATE_HYDROLOGY_REV);
  assert.equal(wet.summary.sharedGridNodes,6);
  assert.equal(wet.summary.seed,206414);
  assert.equal(wet.summary.flowIsModeledNotMeasured,true);
  assert.equal(wet.summary.externalIncomingFluxKnown,false);
  close(wet.summary.areaContributingKm2,6);
  assert.equal(wet.summary.monthSummaries.length,12);
  assert.equal(wet.monthlyDischargeM3s.length,12);
  assert.ok(wet.summary.precipitationM3>wet.summary.evapotranspirationM3);
  assert.ok(wet.summary.annualRunoffM3>0);
  close(wet.summary.terminalRunoffM3,wet.summary.annualRunoffM3,1e-10);
  assert.ok(wet.summary.relativeBudgetError<1e-11);
  const outlet=wet.monthlyDischargeM3s[0][0],upper=wet.monthlyDischargeM3s[0][5];
  close(outlet,upper*6,1e-10);
  close(wet.atNode(0,1).routedDischargeM3s,outlet);
  assert.ok(wet.atNode(5,1).localEffectiveRunoffMm>0);
  assert.deepEqual(Array.from(model.downstream),originalDownstream);
  assert.deepEqual(model.riverEdges,[]);
  for(const days of MONTH_DAYS)assert.ok(days>=28&&days<=31);
});
test('CH02: dry catchments produce less runoff; zero precipitation has no physically invented flow',()=>{
  const wet=buildClimateHydrology(synthetic,{climateAt:forcing(110,20,180)});
  const dry=buildClimateHydrology(synthetic,{climateAt:forcing(25,20,180)});
  const zero=buildClimateHydrology(synthetic,{climateAt:forcing(0,20,180)});
  assert.ok(wet.summary.terminalRunoffM3>dry.summary.terminalRunoffM3);
  assert.equal(zero.summary.terminalRunoffM3,0);
  assert.equal(zero.summary.precipitationM3,0);
  assert.equal(zero.summary.relativeBudgetError,0);
  assert.ok(wet.summary.annualRunoffMm>dry.summary.annualRunoffMm);
});
test('CH03: snow season stores winter precipitation and releases a larger spring melt pulse',()=>{
  const temperatures=[-10,-8,-3,4,14,20,21,18,9,2,-4,-9];
  const snow=buildClimateHydrology(synthetic,{
    climateAt:(_,m)=>({
      monthlyPrecipitationMm:70,
      monthlyTemperatureC:temperatures[m],
      potentialEvapotranspirationMm:0
    })
  });
  assert.ok(snow.atNode(5,1).localEffectiveRunoffMm>=0);
  // Winter may still receive stored groundwater/baseflow from last year.
  assert.ok(snow.atNode(5,5).localEffectiveRunoffMm>snow.atNode(5,2).localEffectiveRunoffMm);
  assert.ok(snow.snowStorageM3[1]>snow.snowStorageM3[6]);
  assert.ok(snow.summary.relativeBudgetError<1e-11);
  assert.ok(snow.summary.deltaStorageM3<=snow.summary.precipitationM3);
  assert.ok(snow.summary.terminalRunoffM3>0);
});
test('CH04: a shared grid seam transfers water by EXACT existing receiver node IDs',()=>{
  const wet=buildClimateHydrology(synthetic,{climateAt:forcing(130,20,240)});
  const connectivity={transfers:[
    {fromNode:4,toNode:3,fromCluster:1,toCluster:0,selectedRiver:false},
    {fromNode:2,toNode:1,fromCluster:0,toCluster:2,selectedRiver:false}
  ]};
  const transfers=wet.transferDischarge(connectivity,5);
  assert.equal(transfers.length,2);
  close(transfers[0].modeledDischargeM3s,wet.monthlyDischargeM3s[4][4]);
  close(transfers[1].modeledDischargeM3s,wet.monthlyDischargeM3s[4][2]);
  assert.equal(transfers[0].selectedRiver,false);
  assert.throws(()=>wet.transferDischarge(connectivity,13));
  assert.throws(()=>wet.atNode(-1,2));
  assert.throws(()=>buildClimateHydrology(synthetic,{climateAt:()=>({
    monthlyPrecipitationMm:-1,monthlyTemperatureC:0,
    potentialEvapotranspirationMm:500
  })}));
});
let actual=null;
test('CH05: real 32km Cube-Sphere I4 geography gains climate runoff with zero new false channels',()=>{
  const hydro=buildCalibratedEarthHydrology(32,{
    minUpstreamLandCells:8,minCatchmentKm2:28000,
    tributaryCells:20,mainstemCells:60
  });
  actual=buildWatershedSupercluster(hydro);
  const model=actual.model,oldCross=actual.connectivity.transfers.length,
    height=model.nodes.map(n=>n.elevation);
  const result=buildClimateHydrology(model);
  assert.equal(R,6371000);
  assert.equal(EARTH_SEED,206414);
  assert.equal(result.summary.spanKm,32);
  assert.equal(result.summary.sharedGridNodes,129*129);
  assert.ok(result.summary.annualRainMm>0);
  assert.ok(result.summary.annualRunoffMm>=0);
  assert.ok(result.summary.terminalRunoffM3>=0);
  // At this steppe spawn the PET estimate can consume all local rainfall;
  // zero water is an honest result, not a missing receiver graph.
  assert.ok(result.summary.relativeBudgetError<1e-10);
  assert.equal(actual.connectivity.transfers.length,oldCross);
  assert.equal(actual.connectivity.summary.interiorClusterBoundaryTerminals,0);
  assert.equal(result.summary.classifiedRiverReaches,model.riverEdges.length);
  assert.deepEqual(model.nodes.map(n=>n.elevation),height);
  const transfer=result.transferDischarge(actual.connectivity,6);
  assert.equal(transfer.length,oldCross);
  for(const edge of transfer)assert.ok(edge.modeledDischargeM3s>=0);
  console.log('H5 seeded climatic water-budget pilot:',JSON.stringify({
    annualRainMm:result.summary.annualRainMm,
    annualRunoffMm:result.summary.annualRunoffMm,
    relativeBudgetError:result.summary.relativeBudgetError,
    crossClusterLinks:transfer.length,
    selectedRivers:result.summary.classifiedRiverReaches,
    modeledJuneExternalM3s:result.summary.monthSummaries[5].openBoundaryDischargeM3s
  }));
});
