import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHydrologyGraph,routeDrainage,buildEarthHydrology,drainageSummary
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
