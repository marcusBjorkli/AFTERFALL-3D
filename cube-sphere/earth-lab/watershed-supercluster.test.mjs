import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {chooseSpawn} from './earth-model.mjs';
import {buildWatershedSupercluster,analyzeWatershedSupercluster,
  WATERSHED_SUPERCLUSTER_REV} from './watershed-supercluster.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {buildHydrologyAnalysisMap} from './hydrology-analysis-map.mjs';

const global=buildCalibratedEarthHydrology(32);
const anchorDirection=chooseSpawn().direction;
const actual=buildWatershedSupercluster(global,{anchorDirection});
const {model,connectivity}=actual;
console.log('I4 connected watershed diagnostic:',JSON.stringify(connectivity.summary));
const valley=buildWatershedSupercluster(global,{
  anchorDirection,
  heightAt:(_,x,z)=>185-.011*z+.000002*(x-1100*Math.sin(z/3800))**2
});
console.log('I4 synthetic valley connectivity:',JSON.stringify(valley.connectivity.summary));
test('WC01: 4 physical 16km clusters share ONE 32km grid and exact 16km seams',()=>{
  const c=connectivity,s=c.summary;
  assert.equal(c.revision,WATERSHED_SUPERCLUSTER_REV);
  assert.equal(s.parentSpanKm,32);
  assert.equal(s.clusterCount,4);
  assert.equal(s.regionCount,16);
  assert.equal(s.sharedGridNodes,129*129);
  assert.equal(s.adjacentClustersMatched,true);
  assert.equal(s.interiorClusterBoundaryTerminals,0);
  assert.equal(s.fullRegionBoundaryTerminals,0);
  assert.equal(c.seams.length,4);
  assert.equal(c.uniqueSeamVertices,2*129-1);
  assert.equal(c.globalCatchmentResolution,'continental graph only');
  assert.equal(s.externalIncomingRunoffKnown,false);
  assert.equal(s.globalDischargeKnown,false);
  assert.equal(s.physicalWaterMeshes,false);
  assert.equal(model.summary.catchmentMassRelativeError,0);
  for(const cluster of c.clusters)assert.ok(Math.abs(cluster.areaKm2-256)<1e-9);
  assert.equal(s.conservingClusterAreaKm2,1024);
  assert.equal(s.relativeAreaError,0);
});
test('WC02: every interior receiver and selected stream crosses cluster edges only through unified parent IDs',()=>{
  const c=connectivity,s=c.summary;
  assert.ok(s.crossClusterRunoffLinks>0);
  assert.equal(c.transfers.length,s.crossClusterRunoffLinks);
  assert.equal(c.selectedTransfers.length,s.crossClusterSelectedReaches);
  const selectedNodes=new Set(model.riverEdges.map(r=>r.from));
  for(const x of c.transfers){
    assert.equal(model.downstream[x.fromNode],x.toNode);
    assert.ok(model.nodes[x.fromNode].neighbors.includes(x.toNode));
    assert.equal(x.selectedRiver,selectedNodes.has(x.fromNode));
    assert.ok(model.spill[x.fromNode]>model.spill[x.toNode]);
    assert.ok(x.contributingAreaKm2>=0);
    assert.notEqual(x.fromCluster,x.toCluster);
  }
  for(const cl of c.clusters){
    assert.equal(cl.incomingEdges,c.transfers.filter(x=>x.toCluster===cl.index).length);
    assert.equal(cl.outgoingEdges,c.transfers.filter(x=>x.fromCluster===cl.index).length);
  }
});
test('WC03: synthetic interior valley carries upstream selected river across 16km cluster seams',()=>{
  const c=valley.connectivity,s=c.summary;
  assert.ok(s.crossClusterRunoffLinks>0);
  assert.ok(s.crossClusterSelectedReaches>0,
    'Valley must transfer an actual eligible stream across a cluster seam');
  assert.ok(s.selectedReaches>150);
  assert.equal(s.relativeAreaError,0);
  assert.equal(s.fullRegionBoundaryTerminals,0);
  assert.ok(c.selectedTransfers.some(x=>x.contributingAreaKm2>=4));
  for(const edge of valley.model.riverEdges){
    assert.equal(edge.to,valley.model.downstream[edge.from]);
    assert.ok(edge.waterHeadMeters>edge.receiverWaterHeadMeters);
  }
});
test('WC04: 16km I3 patch is an exact terrain subset, but its open edge is not an outlet in I4',()=>{
  const previous=buildCoupledRegionalHydrology(global,{
    anchorDirection,regionsPerSide:2,regionSizeMeters:8000,cellMeters:250,
    minStreamLandCells:64,minStreamCatchmentKm2:4,tributaryCells:256,
    mainstemCells:640,outletPolicy:'open-boundary',routingMode:'steepest-filled'
  });
  // The previous 16km raster represents the parent 32km central 16km subset.
  const side=129,offset=32;
  for(const node of previous.nodes){
    const parentId=(node.row+offset)*side+node.col+offset;
    const parent=model.nodes[parentId];
    assert.ok(Math.abs(node.elevation-parent.elevation)<1e-8);
    assert.ok(Math.abs(node.local.x-parent.local.x)<1e-9);
    assert.ok(Math.abs(node.local.z-parent.local.z)<1e-9);
  }
  const oldBoundaryTerminals=previous.terminalIds.length;
  const regionInnerTerminals=model.terminalIds.filter(id=>
    Math.abs(model.nodes[id].local.x)<16000&&
    Math.abs(model.nodes[id].local.z)<16000);
  assert.equal(regionInnerTerminals.length,0);
  assert.equal(oldBoundaryTerminals,256);
  const map=buildHydrologyAnalysisMap(model);
  assert.equal(map.summary.spanMeters,32000);
  assert.equal(map.summary.gridNodes,129*129);
  assert.ok(model.summary.rawStreamCandidates>previous.riverEdges.length);
  assert.equal(map.summary.mappedReaches,model.riverEdges.length);
  // P1 local topographic relief replaces the former globally smooth
  // lowland assumption. Any mapped channel still must follow the SAME
  // mass-conserving DAG, not a visually invented disconnected line.
  assert.ok(model.summary.mappedRiverReaches>0,
    'Detailed lowland relief should expose candidate convergent valleys');
  assert.equal(model.summary.mappedRiverReaches,model.riverEdges.length);
  for(const edge of model.riverEdges)
    assert.equal(model.downstream[edge.from],edge.to);
});
test('WC05: invalid and disconnected models cannot pass boundary verification',()=>{
  assert.throws(()=>analyzeWatershedSupercluster(null));
  assert.throws(()=>analyzeWatershedSupercluster({summary:{regionsPerSide:2,outletPolicy:'open-boundary'}}));
  const copy=buildWatershedSupercluster(global,{anchorDirection});
  assert.deepEqual(copy.connectivity.summary,connectivity.summary);
  assert.deepEqual(copy.connectivity.transfers,connectivity.transfers);
});
