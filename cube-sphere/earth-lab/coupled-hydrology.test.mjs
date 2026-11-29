import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildCoupledRegionalHydrology,summarizeCoupling,traceGlobalCatchment} from './coupled-hydrology.mjs';
import {chooseSpawn,directionAt,EARTH_SEED} from './earth-model.mjs';

const global=buildCalibratedEarthHydrology(32);
const anchor=chooseSpawn().direction;
const synthetic=(d,x,z)=>175-.008*x+.004*z+.0000003*z*z;

test('HG01: 4 adjacent regions share exactly the same seam node IDs and heights',()=>{
  const model=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500,heightAt:synthetic,
    minStreamLandCells:6,minStreamCatchmentKm2:1.5,tributaryCells:20,mainstemCells:60
  });
  const s=summarizeCoupling(model);
  assert.equal(s.revision,'A.3.9.1.3.4.3.3');
  assert.equal(s.seed,EARTH_SEED);
  assert.equal(s.regions,4);
  assert.ok(s.clusterId.startsWith('RCG:206414:'));
  assert.equal(new Set(model.patches.map(p=>p.id)).size,4);
  assert.equal(s.sharedGridNodes,33*33);
  assert.equal(s.dryAreaKm2,256,'half-weighted outer vertices must equal 4 x 8km x 8km');
  assert.equal(s.boundariesMatchedWithinCluster,true);
  assert.equal(s.adjacentClustersMatched,false);
  assert.equal(s.internalSeamTerminals,0);
  assert.ok(s.exteriorPorts>0&&s.exteriorPorts<=3);
  assert.ok(s.mappedRiverReaches>0);
  assert.ok(s.crossRegionReaches>0,
    'expected a stream crossing a region seam rather than terminating at it');
  assert.ok(s.catchmentMassRelativeError<1e-12);

  const [bottomLeft,bottomRight,topLeft,topRight]=model.patches;
  assert.deepEqual(bottomLeft.rightBorder,bottomRight.leftBorder);
  assert.deepEqual(bottomLeft.topBorder,topLeft.bottomBorder);
  assert.deepEqual(topLeft.rightBorder,topRight.leftBorder);
  assert.deepEqual(bottomRight.topBorder,topRight.bottomBorder);
  for(const p of model.patches){
    assert.equal(p.nodeIds.length,17*17);
    for(const id of p.nodeIds){
      assert.ok(Number.isFinite(model.nodes[id].elevation));
      assert.ok(model.nodes[id].direction.every(Number.isFinite));
    }
  }
});

test('HG02: priority-flood coupling conserves dry catchment and has no seam outlets or flow cycles',()=>{
  const model=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500,heightAt:synthetic,
    minStreamLandCells:6,minStreamCatchmentKm2:1.5,tributaryCells:20,mainstemCells:60
  });
  let visitedTerminals=new Set();
  for(const node of model.nodes){
    let cur=node.id,steps=0;
    while(model.downstream[cur]>=0){
      const receiver=model.downstream[cur];
      assert.ok(model.nodes[cur].neighbors.includes(receiver));
      assert.ok(model.spill[cur]>model.spill[receiver],
        'hydraulic spill head must decrease at each receiver');
      cur=receiver;steps++;
      assert.ok(steps<model.nodes.length,'routing loop');
    }
    visitedTerminals.add(cur);
    assert.ok(model.nodes[cur].boundary||model.nodes[cur].elevation<=0,
      'non-ocean interior point should never become temporary terminal');
  }
  assert.equal(visitedTerminals.size,model.terminalIds.length);
  const areaAtTerminals=model.terminalIds.reduce((sum,id)=>sum+model.landAreaM2[id],0);
  assert.ok(Math.abs(areaAtTerminals-model.summary.dryAreaKm2*1e6)<1e-5);
  const seen=new Set();
  for(const edge of model.riverEdges){
    assert.ok(!seen.has(edge.from));seen.add(edge.from);
    assert.equal(edge.to,model.downstream[edge.from]);
    assert.ok(edge.distanceMeters>0);
    assert.ok(edge.dropMeters>=0);
    assert.ok(edge.waterHeadMeters>edge.receiverWaterHeadMeters);
    if(edge.crossesRegion)assert.notEqual(edge.fromRegion,edge.toRegion);
  }
  assert.equal(model.summary.riverChains,model.riverChains.length);
  for(const chain of model.riverChains){
    assert.equal(chain.reachFromIds.length+1,chain.centerlineNodeIds.length);
  }
  for(const profile of model.hydraulicProfiles){
    assert.equal(profile.monotonic,true);
    assert.equal(profile.regionalChannelValidated,false);
  }
});

test('HG03: global Cube-Sphere receiver provides a stable advisory boundary direction',()=>{
  const model=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500,heightAt:synthetic
  });
  const copy=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500,heightAt:synthetic
  });
  assert.deepEqual(model.summary,copy.summary);
  assert.deepEqual(model.riverEdges,copy.riverEdges);
  assert.ok(['east','west','north','south'].includes(model.summary.globalOutletGuidance));
  assert.ok(model.summary.globalParentNode>=0);
  assert.equal(model.summary.globalGuidanceIsAdvisory,true);
  assert.equal(model.summary.regionalRiverbedMeshes,false);
  assert.equal(model.summary.globalFluxMagnitudesKnown,false);
});

test('HG04: synthetic depressed basin creates an explicit provisional lake and outlet',()=>{
  const bowl=(d,x,z)=>100+.000007*(x*x+z*z);
  const model=buildCoupledRegionalHydrology(global,{
    anchorDirection:directionAt(31,41),regionSizeMeters:6000,cellMeters:500,
    minStreamLandCells:4,minStreamCatchmentKm2:1,
    tributaryCells:12,mainstemCells:30,lakeMinDepthMeters:5,
    heightAt:bowl
  });
  assert.ok(model.summary.lakeCandidateCells>0);
  assert.ok(model.lakeBasins.length>0);
  for(const basin of model.lakeBasins){
    assert.equal(basin.validatedShoreline,false);
    assert.equal(basin.validatedWaterLevel,false);
    assert.ok(basin.maxDepthMeters>5);
    assert.ok(Array.isArray(basin.inlets));
    if(basin.outlet!==null){
      assert.ok(basin.cellIds.includes(basin.outlet.from));
      assert.ok(!basin.cellIds.includes(basin.outlet.to));
    }
  }
});

test('HG05: coupled solver bounds memory and rejects missing global graph or nonsensical settings',()=>{
  assert.throws(()=>buildCoupledRegionalHydrology(null));
  assert.throws(()=>buildCoupledRegionalHydrology({
    graph:global.graph,drainage:{...global.drainage,calibrated:false}
  }));
  for(const opts of [
    {regionsPerSide:1},{regionsPerSide:5},{regionSizeMeters:-1},
    {cellMeters:0},{regionSizeMeters:6000,cellMeters:700},
    {regionSizeMeters:16000,cellMeters:100,regionsPerSide:4},
    {minStreamLandCells:1},{tributaryCells:3,mainstemCells:2},
    {lakeMinDepthMeters:-1},{heightAt:()=>NaN},{anchorDirection:[0,0,0]},
    {outletPolicy:'unsupported'}
  ]) assert.throws(()=>buildCoupledRegionalHydrology(global,opts),JSON.stringify(opts));
});

test('HG06: real seeded 4-region terrain exposes only provisional constraints',()=>{
  const model=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500
  });
  assert.equal(model.summary.regions,4);
  assert.ok(model.summary.totalLandNodes>=0);
  assert.equal(model.summary.internalSeamTerminals,0);
  assert.ok(model.summary.catchmentMassRelativeError<1e-12);
  assert.equal(model.summary.globalParentGridKm>100,true);
  assert.equal(model.summary.globalFluxMagnitudesKnown,false);
  console.log('Coupled hydrology pilot:',JSON.stringify(model.summary));
});

test('HG07: pilot regional cluster retains auditable parent catchment and actual coarse ocean outlet',()=>{
  const result=buildCoupledRegionalHydrology(global,{
    anchorDirection:anchor,regionSizeMeters:8000,cellMeters:500,
    heightAt:synthetic
  });
  const lineage=result.summary.globalCatchment;
  const expected=traceGlobalCatchment(global.graph,global.drainage,
    result.summary.globalParentNode);
  assert.deepEqual(lineage,expected);
  assert.ok(lineage.basinId.startsWith('GCB:206414:'));
  assert.ok(lineage.coarseRouteNodes>=1);
  assert.ok(global.graph.nodes[lineage.oceanOutletNode].elevation<=0);
  assert.equal(result.patches.length,4);
  for(const patch of result.patches){
    assert.equal(patch.globalCatchmentCandidateId,lineage.basinId);
  }
  for(const e of result.riverEdges){
    assert.equal(e.globalCatchmentCandidateId,lineage.basinId);
  }
  assert.throws(()=>traceGlobalCatchment(global.graph,global.drainage,-1));
  assert.throws(()=>traceGlobalCatchment(global.graph,global.drainage,999999));
});

test('HG08: independent geographic anchors cannot accidentally reuse regional IDs',()=>{
  const options={regionSizeMeters:8000,cellMeters:500,
    heightAt:synthetic};
  const a=buildCoupledRegionalHydrology(global,{
    ...options,anchorDirection:directionAt(11,12)
  });
  const b=buildCoupledRegionalHydrology(global,{
    ...options,anchorDirection:directionAt(12,12)
  });
  assert.notEqual(a.summary.clusterId,b.summary.clusterId);
  const idsA=new Set(a.patches.map(x=>x.id));
  assert.ok(b.patches.every(p=>!idsA.has(p.id)));
  assert.equal(a.summary.adjacentClustersMatched,false);
  assert.equal(b.summary.adjacentClustersMatched,false);
});
