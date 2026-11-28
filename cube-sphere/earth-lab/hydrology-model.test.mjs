import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHydrologyGraph,routeDrainage,buildEarthHydrology,drainageSummary,groupLakeBasins,buildRiverChains,buildHydraulicProfiles
} from './hydrology-model.mjs';
import {R,EARTH_SEED} from './earth-model.mjs';

test('H01: canonical Cube-Sphere graph has no duplicated seams, corners or disconnected cells',()=>{
  const n=12,graph=buildHydrologyGraph(n,d=>d[1]>0?100:-100);
  assert.equal(graph.nodeCount,6*n*n+2);
  const seams=graph.nodes.filter(p=>p.aliases>1),corners=graph.nodes.filter(p=>p.aliases===3);
  assert.equal(seams.length,12*(n-1)+8);
  assert.equal(corners.length,8);
  for(const p of graph.nodes){
    assert.ok(p.neighbors.length>=3&&p.neighbors.length<=16);
    for(const i of p.neighbors)assert.ok(graph.nodes[i].neighbors.includes(p.id),'asymmetric neighbor');
  }
  assert.ok(Math.abs(graph.totalAreaM2-4*Math.PI*R*R)/(4*Math.PI*R*R)<.02);
});

test('H02: priority flood routes synthetic depressions without loops, even across seams',()=>{
  // Hemisphere ocean, a deep inland depression and a rim forcing spill.
  const graph=buildHydrologyGraph(16,d=>{
    if(d[1]<-.15)return -200;
    const y=d[1],x=d[0];
    if(y>.32&&x>.2)return 20;
    if(y>.22&&x>.05)return 350;
    return 90+80*y;
  });
  const m=routeDrainage(graph,{riverMinAreaKm2:1000,lakeMinDepthMeters:10});
  assert.equal(m.visitOrder.length,graph.nodes.length);
  assert.ok(m.oceanOutlets>0);
  assert.ok(m.lakes.length>0,'expected synthetic closed depression lake');
  assert.ok(m.riverEdges.length>0);
  for(const p of graph.nodes){
    if(p.elevation<=0)continue;
    let cur=p.id,count=0;
    while(m.downstream[cur]>=0){cur=m.downstream[cur];count++;assert.ok(count<graph.nodes.length,'drainage cycle')}
    assert.ok(graph.nodes[cur].elevation<=0,'must exit into ocean');
    assert.ok(m.spill[p.id]>=p.elevation);
  }
  for(const edge of m.riverEdges){
    assert.ok(graph.nodes[edge.from].neighbors.includes(edge.to));
    assert.ok(m.upstreamAreaM2[edge.to]>=m.upstreamAreaM2[edge.from]);
    assert.ok(edge.distanceMeters>0);
    assert.ok(edge.contributingAreaKm2>0);
  }
});

test('H03: real seeded geography produces deterministic drainage and area-weighted rivers',()=>{
  const {graph,drainage}=buildEarthHydrology(16,{riverMinAreaKm2:10000});
  const b=routeDrainage(graph,{riverMinAreaKm2:10000});
  assert.equal(graph.nodeCount,6*16**2+2);
  assert.ok(drainage.reachCount>0,'no Earth-sized catchment reaches');
  assert.equal(drainage.reachCount,b.reachCount);
  assert.deepEqual(drainage.riverEdges.slice(0,10),b.riverEdges.slice(0,10));
  assert.equal(drainage.seed,EARTH_SEED);
  assert.ok(Math.abs(drainage.areaRelativeError)<.015);
  const d=drainageSummary(drainage);
  assert.equal(d.reaches,drainage.riverEdges.length);
  assert.ok(d.nominalCellKm>0);
});

test('H04: source-level failures on invalid input are visible',()=>{
  assert.throws(()=>buildHydrologyGraph(0));
  assert.throws(()=>buildHydrologyGraph(130));
  assert.throws(()=>buildHydrologyGraph(8,()=>NaN));
  assert.throws(()=>routeDrainage(buildHydrologyGraph(4,()=>1)),/ocean outlet/);
  const graph=buildHydrologyGraph(4,d=>d[1]>0?40:-40);
  assert.throws(()=>routeDrainage(graph,{riverMinAreaKm2:-1}));
});

test('H05: lake basins group contiguous spill-compatible flooded nodes once',()=>{
  const graph=buildHydrologyGraph(16,d=>{
    if(d[1]<-.15)return -200;
    if(d[1]>.32&&d[0]>.2)return 20;
    if(d[1]>.22&&d[0]>.05)return 350;
    return 90+80*d[1];
  });
  const m=routeDrainage(graph,{riverMinAreaKm2:1000,lakeMinDepthMeters:10});
  const groups=groupLakeBasins(graph,m);
  assert.ok(groups.length>0,'expected lake components');
  const seen=new Set();
  for(const g of groups){
    assert.equal(g.cells,g.cellIds.length);
    assert.ok(g.areaKm2>0&&g.maxDepthMeters>10);
    assert.ok(g.spillRangeMeters<=2*g.cells,'filled surface incompatible');
    assert.ok(g.centerDirection.every(Number.isFinite));
    if(g.outlet!==null){
      assert.ok(g.cellIds.includes(g.outlet.from));
      assert.ok(!g.cellIds.includes(g.outlet.to));
    }
    for(const id of g.cellIds){
      assert.ok(!seen.has(id),'lake candidate belongs to multiple basins');
      seen.add(id);
    }
  }
  assert.equal(seen.size,m.lakes.length,'all candidates assigned to exactly one basin');
  assert.deepEqual(groups,groupLakeBasins(graph,m),'lake basin IDs are stable');
});

test('H06: all river reaches belong to one continuous confluence-aware centerline',()=>{
  const {graph,drainage}=buildEarthHydrology(20,{riverMinAreaKm2:9000});
  const chains=buildRiverChains(graph,drainage);
  assert.equal(chains.length,drainage.riverChains.length);
  const reachIds=new Set();
  for(const chain of chains){
    assert.equal(chain.centerlineNodeIds.length,chain.reachFromIds.length+1);
    assert.ok(chain.lengthKm>0&&chain.maxContributingAreaKm2>0);
    for(let i=0;i<chain.reachFromIds.length;i++){
      const from=chain.reachFromIds[i];
      assert.ok(!reachIds.has(from),'duplicate river reach');
      reachIds.add(from);
      assert.equal(chain.centerlineNodeIds[i],from);
      assert.equal(drainage.downstream[from],chain.centerlineNodeIds[i+1]);
    }
  }
  assert.equal(reachIds.size,drainage.reachCount);
  const summary=drainageSummary(drainage);
  assert.equal(summary.lakeBasins,drainage.lakeBasins.length);
  assert.equal(summary.riverChains,chains.length);
});

test('H07: water basin tolerance parameters reject invalid inputs',()=>{
  const {graph,drainage}=buildEarthHydrology(8);
  assert.throws(()=>groupLakeBasins(graph,drainage,{levelToleranceMeters:-1}));
  assert.throws(()=>groupLakeBasins(graph,drainage,{levelToleranceMeters:Infinity}));
});

test('H08: hydraulic surface levels never rise along seeded lake-to-ocean river chains',()=>{
  const {graph,drainage}=buildEarthHydrology(20,{riverMinAreaKm2:9000});
  const profiles=buildHydraulicProfiles(graph,drainage);
  assert.equal(profiles.length,drainage.riverChains.length);
  assert.equal(profiles.length,drainage.hydraulicProfiles.length);
  for(const p of profiles){
    assert.ok(p.monotonic && p.regionalChannelValidated===false);
    assert.ok(p.points.length>=2);
    assert.ok(p.maximumImpliedDepthMeters>=0);
    for(let i=1;i<p.points.length;i++){
      assert.ok(p.points[i].distanceKm>p.points[i-1].distanceKm);
      assert.ok(p.points[i].waterLevelMeters<=p.points[i-1].waterLevelMeters+1e-8);
      assert.ok(p.points[i].minimumDepthMeters>=0);
    }
  }
  assert.deepEqual(profiles,buildHydraulicProfiles(graph,drainage));
  assert.equal(drainageSummary(drainage).hydraulicProfiles,profiles.length);
});
