import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildPlanetaryClimateHydrology,PLANETARY_HYDROLOGY_REV}
 from './planetary-hydrology-h51.mjs';
import {EARTH_SEED,R,faceDirection,terrainHeight} from './earth-model.mjs';
import {planetaryFlowLineData} from './planetary-hydro-visual-h51.mjs';

const global=buildCalibratedEarthHydrology(32,{
  minUpstreamLandCells:8,minCatchmentKm2:28000,
  tributaryCells:20,mainstemCells:60
});
let reference=null;
function current(){return reference??=buildPlanetaryClimateHydrology(global)}
const nearly=(a,b,epsilon=1e-10)=>{
  assert.ok(Math.abs(a-b)<=Math.max(1,Math.abs(b))*epsilon,
    'Expected '+a+' ~= '+b);
};

test('PH01: 12 monthly water budgets route all terrestrial runoff across the entire sphere into ocean terminals',()=>{
  const output=current(),s=output.summary;
  assert.equal(output.revision,PLANETARY_HYDROLOGY_REV);
  assert.equal(s.seed,EARTH_SEED);
  assert.equal(s.earthRadiusMeters,R);
  assert.equal(s.cubeFaces,6);
  assert.equal(s.closedGlobalWaterAccounting,true);
  assert.equal(s.externalBoundaryFluxUnknown,false);
  assert.ok(s.nodes>5000);
  assert.ok(s.landAreaKm2>1000000);
  assert.ok(s.annualPrecipitationMm>0);
  assert.ok(s.annualEffectiveRunoffMm>0);
  assert.ok(s.annualOceanFreshwaterM3>0);
  assert.ok(s.waterBudgetRelativeError<1e-10);
  for(let month=1;month<=12;month++){
    const audit=output.oceanFluxAudit(month);
    assert.ok(audit.relativeError<1e-10,'Failed mass budget month '+month);
    nearly(audit.sourceRunoffM3,audit.oceanRunoffM3,1e-10);
  }
});
test('PH02: all Cube-Sphere face seams, corners, north and south poles use canonical node identifiers',()=>{
  const output=current(),s=output.summary;
  assert.equal(s.nodes,global.graph.nodes.length);
  assert.ok(s.sharedFaceBoundaryNodes>0);
  assert.equal(s.sharedFaceCorners,8);
  assert.equal(global.graph.nodes[s.northPoleNode].direction[1],1);
  assert.equal(global.graph.nodes[s.southPoleNode].direction[1],-1);
  for(const n of global.graph.nodes.filter(n=>n.aliases>1)){
    assert.equal(n.faceCoordinates.length,n.aliases);
    assert.ok(n.aliases===2||n.aliases===3);
    const v=output.atNode(n.id,6);
    assert.equal(v.aliases,n.aliases);
    assert.ok(v.routedDischargeM3s>=0);
    for(const f of n.faceCoordinates){
      const dir=faceDirection(f.face,2*f.i/32-1,2*f.j/32-1);
      const discrepancy=Math.hypot(...dir.map((x,k)=>x-n.direction[k]));
      assert.ok(discrepancy<1e-12,'Cube face alias diverged from canonical shared node');
    }
  }
  for(const id of [s.northPoleNode,s.southPoleNode]){
    const a=output.atNode(id,1),b=output.atNode(id,7);
    assert.ok(Number.isFinite(a.temperatureC));
    assert.ok(Number.isFinite(b.temperatureC));
    assert.ok(a.routedDischargeM3s>=0&&b.routedDischargeM3s>=0);
  }
});
test('PH03: wet continental guide segments are shown only with modelled water; no physical river geometry changes',()=>{
  const output=current();
  const dryCount=output.guides(1).length;
  assert.ok(dryCount>=0);
  assert.ok(output.guides(1,{includeDry:true}).length>=dryCount);
  assert.ok(output.guides(6,{includeDry:true}).length===global.drainage.riverEdges.length);
  for(const edge of output.guides(6)){
    assert.ok(edge.modeledMonthlyMeanM3s>1e-8);
    assert.equal(edge.diagnosticOnly,true);
    assert.deepEqual(edge.fromDirection,global.graph.nodes[edge.from].direction);
  }
  assert.equal(output.summary.physicalWaterMeshes,false);
  assert.equal(output.summary.riverGeometryChanged,false);
  assert.throws(()=>output.guides(0));
  assert.throws(()=>output.atNode(-2,3));
});
test('PH04: planet overlay includes exactly the wet routes and does not invent zero-flow channels',()=>{
  const h=current(),g=planetaryFlowLineData(h,6);
  assert.equal(g.positions.length,g.visibleSegments*6);
  assert.ok(g.visibleSegments>=g.guideCount);
  assert.equal(g.landMaskApplied,true);
  for(let p=0;p<g.positions.length;p+=3){
    const d=Array.from(g.positions.slice(p,p+3));const n=Math.hypot(...d);
    assert.ok(terrainHeight(d.map(v=>v/n))>0,'A diagnostic river segment was painted over sea');
  }
  assert.equal(g.colors.length,g.positions.length);
  assert.ok(g.guideCount>0&&g.guideCount<=global.drainage.riverEdges.length);
  assert.ok(Array.from(g.colors).every(v=>v>=0&&v<=1));
  assert.ok(Array.from(g.positions).every(Number.isFinite));
  assert.ok(g.minModeledM3s>0);
  assert.throws(()=>planetaryFlowLineData(h,13));
});
test('PH05: forcing without rainfall cannot create false planetary freshwater inflows',()=>{
  const noRain=()=>({monthlyPrecipitationMm:0,
    monthlyTemperatureC:17,potentialEvapotranspirationMm:260});
  const x=buildPlanetaryClimateHydrology(global,{climateAt:noRain,spinupYears:0});
  assert.equal(x.summary.annualOceanFreshwaterM3,0);
  assert.equal(x.summary.annualEffectiveRunoffMm,0);
  for(let m=1;m<=12;m++){
    assert.equal(x.guides(m).length,0);
    assert.equal(x.oceanFluxAudit(m).relativeError,0);
  }
});
test('PH06: wetter planetary forcing increases discharge and preserves receiver topology',()=>{
  const oldDown=Array.from(global.drainage.downstream);
  const weather=(mm)=>()=>({monthlyPrecipitationMm:mm,
    monthlyTemperatureC:20,potentialEvapotranspirationMm:120});
  const dry=buildPlanetaryClimateHydrology(global,{climateAt:weather(10),spinupYears:0});
  const wet=buildPlanetaryClimateHydrology(global,{climateAt:weather(130),spinupYears:0});
  assert.ok(wet.summary.annualOceanFreshwaterM3>dry.summary.annualOceanFreshwaterM3);
  assert.ok(wet.summary.annualEffectiveRunoffMm>dry.summary.annualEffectiveRunoffMm);
  assert.deepEqual(Array.from(global.drainage.downstream),oldDown);
  assert.equal(wet.summary.waterBudgetRelativeError<1e-10,true);
});
