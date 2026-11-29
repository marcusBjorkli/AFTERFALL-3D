import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accumulateLandCatchment,calibrateHydrology,buildCalibratedEarthHydrology,
  calibratedSummary
} from './hydrology-calibration.mjs';
import {buildRegionalHydrology,summarizeRegionalHydrology} from './regional-hydrology.mjs';
import {buildHydrologyGraph,routeDrainage} from './hydrology-model.mjs';
import {EARTH_SEED,chooseSpawn,directionAt} from './earth-model.mjs';

test('HC01: every land point retains a receiver but only qualifying subcatchments become mapped rivers',()=>{
  const {graph,drainage}=buildCalibratedEarthHydrology(32,{
    minUpstreamLandCells:8,minCatchmentKm2:28000,tributaryCells:20,mainstemCells:60
  });
  const s=calibratedSummary(drainage);
  assert.equal(s.seed,EARTH_SEED);
  assert.equal(s.drainageLandNodes,graph.nodes.filter(n=>n.elevation>0).length);
  assert.ok(s.rawRiverReaches>0);
  assert.ok(s.selectedRiverReaches>0,'expected visible continental waterways');
  assert.ok(s.selectedRiverReaches<s.rawRiverReaches,
    'calibration did not filter low-catchment drainage lines');
  assert.ok(s.hiddenDrainageLinks>0);
  assert.equal(s.classes.minor+s.classes.tributary+s.classes.mainstem,s.selectedRiverReaches);
  const origins=new Set();
  for(const e of drainage.riverEdges){
    assert.ok(!origins.has(e.from),'duplicate reach');
    origins.add(e.from);
    assert.ok(graph.nodes[e.from].elevation>0);
    assert.ok(e.upstreamLandCells>=8);
    assert.ok(e.contributingAreaKm2>=28000);
    assert.equal(drainage.downstream[e.from],e.to);
    assert.ok(e.dropMeters>=0);
    assert.ok(e.distanceMeters>0);
    assert.ok(['minor','tributary','mainstem'].includes(e.riverClass));
  }
  assert.equal(drainage.riverChains.length>0,true);
  assert.equal(drainage.hydraulicProfiles.length,drainage.riverChains.length);
  console.log('Hydrology calibration baseline:',JSON.stringify(s));
});

test('HC02: upstream catchment area conserves dry-land contributions to all outlets',()=>{
  const graph=buildHydrologyGraph(12,d=>d[1]>-.2?100+20*d[0]:-100);
  const raw=routeDrainage(graph,{riverMinAreaKm2:1000});
  const {landCells,landAreaM2}=accumulateLandCatchment(graph,raw);
  const totalDryArea=graph.nodes.reduce((sum,p)=>sum+(p.elevation>0?p.areaM2:0),0);
  let drainedArea=0,drainedCells=0;
  for(const node of graph.nodes){
    if(raw.downstream[node.id]>=0){
      const down=raw.downstream[node.id];
      assert.ok(landCells[down]>=landCells[node.id]);
      assert.ok(landAreaM2[down]+1e-4>=landAreaM2[node.id]);
    }else{
      drainedArea+=landAreaM2[node.id];drainedCells+=landCells[node.id];
    }
  }
  assert.ok(Math.abs(drainedArea-totalDryArea)/totalDryArea<1e-10);
  assert.equal(drainedCells,graph.nodes.filter(p=>p.elevation>0).length);
  const selected=calibrateHydrology(graph,raw,{
    minUpstreamLandCells:3,minCatchmentKm2:1000,tributaryCells:10,mainstemCells:30
  });
  assert.ok(selected.reachCount<=raw.reachCount);
});

test('HC03: global classification stable for fixed seed and configurable',()=>{
  const {graph,drainage}=buildCalibratedEarthHydrology(16,{
    minUpstreamLandCells:5,tributaryCells:14,mainstemCells:35
  });
  const raw=routeDrainage(graph);
  const second=calibrateHydrology(graph,raw,{
    minUpstreamLandCells:5,tributaryCells:14,mainstemCells:35
  });
  assert.deepEqual(drainage.riverEdges,second.riverEdges);
  const stricter=calibrateHydrology(graph,raw,{
    minUpstreamLandCells:12,tributaryCells:28,mainstemCells:80
  });
  assert.ok(stricter.reachCount<=drainage.reachCount);
  assert.throws(()=>calibrateHydrology(graph,raw,{minUpstreamLandCells:1}));
  assert.throws(()=>calibrateHydrology(graph,raw,{tributaryCells:2}));
  assert.throws(()=>calibrateHydrology(graph,raw,{mainstemCells:12}));
  assert.throws(()=>calibrateHydrology(graph,raw,{minCatchmentKm2:-100}));
});

test('HC04: regional open-boundary model routes every interior node to an outlet without cycles',()=>{
  const anchor=directionAt(24,8);
  const opts={
    sizeMeters:8000,cellMeters:250,minStreamCells:5,
    minStreamCatchmentKm2:.25,tributaryCells:12,mainstemCells:36,
    heightAt:(d,x,z)=>150+.000015*x*x+.007*z
  };
  const m=buildRegionalHydrology(anchor,opts),n=m.summary.gridPoints;
  assert.equal(n,33*33);
  assert.equal(m.visitOrder.length,n);
  assert.ok(m.summary.streamReaches>0,'expected local stream segments');
  assert.ok(m.summary.streamReaches<m.summary.totalDrainedLinks);
  assert.equal(m.streamEdges.length,m.summary.streamReaches);
  assert.ok(m.summary.openBoundaryOutlets>0);
  for(let i=0;i<n;i++){
    let id=i,steps=0;
    while(m.downstream[id]>=0){
      assert.ok(m.spill[id]>m.spill[m.downstream[id]],
        'local hydraulic head must decrease downstream');
      id=m.downstream[id];steps++;
      assert.ok(steps<n,'local drainage cycle');
    }
    assert.ok(m.border[id]||m.elevation[id]<=0,'terminal must be boundary/sea');
  }
  for(const e of m.streamEdges){
    assert.equal(e.to,m.downstream[e.from]);
    assert.ok(e.distanceMeters>0);
    assert.ok(e.waterHeadMeters>e.receiverWaterHeadMeters);
  }
  assert.equal(m.summary.classes.minor+m.summary.classes.tributary+
    m.summary.classes.mainstem,m.summary.streamReaches);
  const same=buildRegionalHydrology(anchor,opts);
  assert.deepEqual(m.summary,same.summary);
  assert.deepEqual(m.streamEdges,same.streamEdges);
  console.log('Regional model:',JSON.stringify(m.summary));
});

test('HC05: closed synthetic region depressions create lake candidates but remain provisional',()=>{
  const m=buildRegionalHydrology(directionAt(0,0),{
    sizeMeters:8000,cellMeters:500,
    minStreamCells:3,minStreamCatchmentKm2:.3,
    tributaryCells:8,mainstemCells:25,
    lakeMinDepthMeters:10,
    heightAt:(d,x,z)=>100+Math.hypot(x,z)*.015
  });
  assert.ok(m.summary.lakeCandidateCells>0);
  assert.equal(m.summary.globalBoundaryConstraints,false);
  assert.equal(m.summary.actualWaterMeshes,false);
  assert.match(m.summary.caveat,/boundary|patch/i);
});

test('HC06: regional model accepts exact physical geography, bounds costs and rejects invalid settings',()=>{
  const anchor=chooseSpawn().direction;
  const regional=buildRegionalHydrology(anchor,{
    sizeMeters:8000,cellMeters:500
  });
  const summary=summarizeRegionalHydrology(regional);
  assert.equal(summary.seed,206414);
  assert.equal(summary.gridPoints,17*17);
  assert.equal(summary.cellMeters,500);
  assert.ok(summary.landNodes>=0);
  assert.ok(summary.regionId.startsWith('REG:206414:'));
  assert.throws(()=>buildRegionalHydrology(anchor,{sizeMeters:8000,cellMeters:0}));
  assert.throws(()=>buildRegionalHydrology(anchor,{sizeMeters:8000,cellMeters:700}));
  assert.throws(()=>buildRegionalHydrology(anchor,{sizeMeters:8000,cellMeters:20}));
  assert.throws(()=>buildRegionalHydrology(anchor,{sizeMeters:8000,cellMeters:500,minStreamCells:1}));
  assert.throws(()=>buildRegionalHydrology([0,0,0]));
});
