import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {buildWatershedSupercluster} from './watershed-supercluster.mjs';
import {buildClimateHydrology,MONTH_DAYS} from './climate-hydrology-h5.mjs';
import {buildNestedWatershedInflow,deriveBoundaryInflow,
  WATERSHED_INFLOW_REV,NESTED_LEVELS} from './watershed-inflow-h51.mjs';
import {chooseSpawn,EARTH_SEED,R} from './earth-model.mjs';
const close=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<=Math.max(1e-7,tol*Math.abs(b)),
  a+' != '+b);
function grid(span,cell){
  const d=span/cell,side=d+1,nodes=[],down=new Int32Array(side*side).fill(-1);
  for(let row=0;row<=d;row++)for(let col=0;col<=d;col++){
    const id=row*side+col;
    const local={x:col*cell-span/2,z:row*cell-span/2};
    nodes.push({id,local,direction:[1,0,0],areaM2:cell*cell,
      elevation:100+local.z*.001});
    if(row>0)down[id]=id-side;
  }
  return {nodes,downstream:down,
    visitOrder:Array.from({length:nodes.length},(_,id)=>id),
    terminalIds:Array.from({length:side},(_,id)=>id),
    riverEdges:[],
    summary:{regionSizeMeters:span/4,regionsPerSide:4,cellMeters:cell,seed:EARTH_SEED}};
}
const rainfall=(node,month)=>({
  monthlyPrecipitationMm:month===0?120:80,
  monthlyTemperatureC:18,
  potentialEvapotranspirationMm:120
});
test('H51.01 exact shared border ID mapping and first entry, no guessed river coordinates',()=>{
  const parent=grid(8000,1000),child=grid(4000,500);
  const source={localRunoffMm:Array.from({length:12},()=>Float64Array.from(
    parent.nodes.map(()=>10)))};
  const r=deriveBoundaryInflow(parent,source,child);
  assert.equal(r.parentSpanKm,8);
  assert.equal(r.childSpanKm,4);
  assert.equal(r.exactSharedBorderNodeIDs,true);
  assert.ok(r.mappedEntries>0);
  assert.ok(r.annualIncomingM3>0);
  const expectPorts=r.incomingPorts.filter(p=>p.monthlyModeledDischargeM3s[0]>0);
  assert.ok(expectPorts.length>0);
  for(const e of expectPorts){
    const point=child.nodes[e.childBoundaryNode].local;
    assert.equal(point.z,2000);
    assert.ok(Math.abs(point.x)<=2000);
    assert.ok(e.monthlyModeledDischargeM3s[0]>0);
  }
  for(const m of r.monthSummaries){
    const budget=m.incomingIntoChildM3+
      m.leavingParentWithoutEnteringChildM3;
    close(budget,m.sourceFromOutsideChildM3);
    assert.ok(m.waterBudgetRelativeError<1e-10);
  }
  assert.throws(()=>deriveBoundaryInflow(child,source,parent));
});
test('H51.02 external water injection conserves volumes without inventing local rainfall',()=>{
  const model=grid(4000,500),n=model.nodes.length;
  const external=Array.from({length:12},()=>new Float64Array(n));
  const incomingId=model.nodes.find(p=>p.local.x===0&&p.local.z===2000).id;
  for(let m=0;m<12;m++)external[m][incomingId]=2;
  const result=buildClimateHydrology(model,{
    climateAt:()=>({monthlyPrecipitationMm:0,
      monthlyTemperatureC:17,potentialEvapotranspirationMm:500}),
    monthlyExternalInflowM3s:external
  });
  assert.equal(result.summary.annualRunoffM3,0);
  assert.equal(result.summary.precipitationM3,0);
  assert.equal(result.atNode(incomingId,6).modeledExternalInflowM3s,2);
  close(result.summary.terminalRunoffM3,2*365*86400);
  close(result.summary.externalInflowM3,2*365*86400);
  assert.equal(result.summary.externalInflowFromNestedParentModeled,true);
  assert.ok(result.summary.relativeBudgetError<1e-10);
  assert.throws(()=>buildClimateHydrology(model,{monthlyExternalInflowM3s:[new Float64Array(n)]}));
  const bad=Array.from({length:12},()=>new Float64Array(n));
  bad[4][0]=-1;
  assert.throws(()=>buildClimateHydrology(model,{monthlyExternalInflowM3s:bad}));
});
const graph=buildCalibratedEarthHydrology(32,{
  minUpstreamLandCells:8,minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60
});
test('H51.03 nested wet climatic watershed transports upland input across both scales',()=>{
  const anchorDirection=chooseSpawn().direction,
    heightAt=(_d,x,z)=>400+z*.00045+Math.abs(x)*.00003;
  const local=buildCoupledRegionalHydrology(graph,{
    anchorDirection,regionsPerSide:4,regionSizeMeters:8000,
    cellMeters:250,outletPolicy:'open-boundary',routingMode:'steepest-filled',
    heightAt,minStreamLandCells:64,minStreamCatchmentKm2:4,
    tributaryCells:256,mainstemCells:640,
    minValleyDepthMeters:.6,valleyHalfWidthCells:3
  });
  const nested=buildNestedWatershedInflow(graph,{
    localModel:local,anchorDirection,heightAt,climateAt:rainfall
  });
  assert.equal(nested.summary.revision,WATERSHED_INFLOW_REV);
  assert.equal(nested.summary.largestComputedSpanKm,2048);
  assert.equal(nested.summary.localSpanKm,32);
  assert.equal(nested.summary.externalBeyond2048KmUnknown,true);
  assert.deepEqual(nested.summary.levels.map(x=>x.spanMeters),NESTED_LEVELS.map(x=>x.spanMeters));
  assert.ok(nested.incoming512.annualIncomingM3>0);
  assert.ok(nested.incoming128.annualIncomingM3>0);
  assert.ok(nested.incoming32.annualIncomingM3>0);
  assert.ok(nested.localClimate.summary.annualRunoffM3>0);
  assert.ok(nested.localClimate.summary.externalInflowM3>0);
  close(nested.localClimate.summary.externalInflowM3,nested.incoming32.annualIncomingM3);
  assert.ok(nested.localClimate.summary.terminalRunoffM3>
    nested.localClimate.summary.annualRunoffM3);
  for(const stage of [nested.incoming512,nested.incoming128,nested.incoming32])
    assert.ok(stage.budgetRelativeError<1e-10);
  assert.ok(nested.localClimate.summary.relativeBudgetError<1e-10);
  const ports=nested.getMonthlyBoundaryPorts(5);
  assert.ok(ports.some(p=>p.modeledInflowM3s>0));
  for(const p of ports){
    const node=local.nodes[p.childBoundaryNode];
    assert.ok(Math.abs(node.local.x)===16000||
      Math.abs(node.local.z)===16000);
  }
  const topo=new Set(local.riverEdges.map(e=>e.from+':'+e.to));
  assert.equal(topo.size,local.riverEdges.length);
  assert.equal(nested.summary.local.selectedRivers,local.riverEdges.length);
  assert.throws(()=>nested.getMonthlyBoundaryPorts(13));
  console.log('Synthetic wet nested multi-scale transfer:',JSON.stringify({
    incoming512to128M3:nested.incoming128.annualIncomingM3,
    incoming128to32M3:nested.incoming32.annualIncomingM3,
    terminalLocalM3:nested.localClimate.summary.terminalRunoffM3
  }));
});
test('H51.04 real seed 206414 produces finite honest 512 to 128 to 32km flux, without forced rivers',()=>{
  const root=buildWatershedSupercluster(graph);
  const before={
    reaches:root.model.riverEdges.length,
    seams:root.connectivity.transfers.length,
    heights:root.model.nodes.map(n=>n.elevation)
  };
  const nested=buildNestedWatershedInflow(graph,{localModel:root.model});
  assert.equal(EARTH_SEED,206414);assert.equal(R,6371000);
  assert.equal(nested.summary.localSpanKm,32);
  assert.equal(nested.summary.levels.length,4);
  assert.ok(nested.summary.outerToContinental.averageInflowM3s>=0);
  assert.ok(Number.isFinite(nested.summary.outerToContinental.averageInflowM3s));
  assert.equal(nested.summary.globalCatchmentGuidanceOnly,true);
  assert.equal(nested.summary.physicalRiverMeshes,false);
  assert.equal(nested.summary.local.selectedRivers,before.reaches);
  assert.equal(root.connectivity.transfers.length,before.seams);
  assert.deepEqual(root.model.nodes.map(n=>n.elevation),before.heights);
  assert.ok(nested.summary.local.relativeBudgetError<1e-10);
  for(const s of [nested.incoming512,nested.incoming128,nested.incoming32]){
    assert.ok(s.annualIncomingM3>=0&&Number.isFinite(s.annualIncomingM3));
    assert.ok(s.budgetRelativeError<1e-10);
  }
  const last=nested.localClimate.summary;
  close(last.terminalRunoffM3,last.annualRunoffM3+last.externalInflowM3);
  console.log('H5.1 seeded 512km external inflow pilot:',JSON.stringify({
    parent2048to512AnnualM3:nested.incoming512.annualIncomingM3,
    parent512to128AnnualM3:nested.incoming128.annualIncomingM3,
    parent128to32AnnualM3:nested.incoming32.annualIncomingM3,
    localAnnualRainMm:last.annualRainMm,
    localExternalM3:last.externalInflowM3,
    localOutM3:last.terminalRunoffM3,
    localSelectedRivers:before.reaches,
    relativeBudgetError:last.relativeBudgetError
  }));
});
