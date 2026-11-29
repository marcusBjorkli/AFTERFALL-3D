/* AFTERFALL I4 — 4 adjacent 16 km catchment clusters, ONE shared 32 km DEM.
 * This is a bounded continental-child pilot, NOT a planet-wide solver.
 * No disconnected 16 km edges are outlets inside the parent raster:
 * upstream contributing areas/receivers cross cluster seams unchanged.
 */
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {EARTH_SEED,chooseSpawn} from './earth-model.mjs';

export const WATERSHED_SUPERCLUSTER_REV='A.3.9.1.3.4.3.I4';
const KM2=1e6;
const abs=Math.abs;

function nodeAreaWeights(node,mid){
  const splitX=node.col===mid?[.5,.5]:node.col<mid?[1,0]:[0,1];
  const splitZ=node.row===mid?[.5,.5]:node.row<mid?[1,0]:[0,1];
  return [
    splitX[0]*splitZ[0],splitX[1]*splitZ[0],
    splitX[0]*splitZ[1],splitX[1]*splitZ[1]
  ];
}
function owner(node,mid){
  return (node.col<mid?0:1)+(node.row<mid?0:2);
}
export function analyzeWatershedSupercluster(model){
  if(!model?.summary||!model.nodes||!model.downstream||
    model.summary.regionsPerSide!==4||model.summary.outletPolicy!=='open-boundary')
    throw TypeError('Expected one connected 4x4 region, open-boundary parent model');
  const side=Math.round(Math.sqrt(model.nodes.length));
  if(side*side!==model.nodes.length||(side-1)%2!==0)
    throw RangeError('Invalid unified hydrological node grid');
  const mid=(side-1)/2;
  const span=model.summary.regionsPerSide*model.summary.regionSizeMeters;
  const clusterAreaM2=Array(4).fill(0);
  const clusterIds=Array.from({length:4},(_,i)=>
    'WSC:'+EARTH_SEED+':'+model.summary.clusterId+':'+i);
  const clusters=clusterIds.map((id,i)=>({
    id,index:i,x:i%2,z:Math.floor(i/2),areaKm2:0,
    incomingEdges:0,outgoingEdges:0,
    selectedIncomingRiverReaches:0,selectedOutgoingRiverReaches:0,
    contributingAreaEntryKm2Max:0,contributingAreaExitKm2Max:0,
    localTerminalCount:0
  }));
  for(const node of model.nodes){
    // The expected partition area is DRY land. On 128km and larger
    // coast-spanning grids, including ocean-node quadrature incorrectly
    // makes the balance fail even though every shared node is unique.
    if(node.elevation<=0)continue;
    const weights=nodeAreaWeights(node,mid);
    for(let i=0;i<4;i++)clusterAreaM2[i]+=node.areaM2*weights[i];
  }
  for(let i=0;i<4;i++)clusters[i].areaKm2=clusterAreaM2[i]/KM2;
  const selectedFrom=new Set(model.riverEdges.map(e=>e.from));
  const transfers=[];
  const receiversInside=new Int32Array(4);
  for(const node of model.nodes){
    const to=model.downstream[node.id],src=owner(node,mid);
    if(to<0){clusters[src].localTerminalCount++;continue;}
    const dest=owner(model.nodes[to],mid);
    if(dest===src){receiversInside[src]++;continue;}
    const selectedRiver=selectedFrom.has(node.id);
    const contributingAreaKm2=model.landAreaM2[node.id]/KM2;
    transfers.push({
      fromNode:node.id,toNode:to,fromCluster:src,toCluster:dest,
      contributingAreaKm2,selectedRiver,
      fromLocal:node.local,toLocal:model.nodes[to].local
    });
    clusters[src].outgoingEdges++;
    clusters[dest].incomingEdges++;
    clusters[src].contributingAreaExitKm2Max=Math.max(
      clusters[src].contributingAreaExitKm2Max,contributingAreaKm2);
    clusters[dest].contributingAreaEntryKm2Max=Math.max(
      clusters[dest].contributingAreaEntryKm2Max,contributingAreaKm2);
    if(selectedRiver){
      clusters[src].selectedOutgoingRiverReaches++;
      clusters[dest].selectedIncomingRiverReaches++;
    }
  }
  const seams=[];
  // Each cluster border refers to one shared parent vertex ID, including
  // the common corner. Do not duplicate geometry at 16 km boundaries.
  const idx=(col,row)=>row*side+col;
  for(const type of ['vertical','horizontal'])for(let half=0;half<2;half++){
    const from=half*mid,ids=[];
    for(let k=0;k<=mid;k++)ids.push(
      type==='vertical'?idx(mid,from+k):idx(from+k,mid)
    );
    seams.push({
      type,half,nodeIds:ids,
      fromCluster:type==='vertical'?half*2:half,
      toCluster:type==='vertical'?half*2+1:half+2
    });
  }
  const uniqueSeamVertices=new Set(seams.flatMap(s=>s.nodeIds));
  const seamNodeCount=uniqueSeamVertices.size;
  const selectedTransfers=transfers.filter(x=>x.selectedRiver);
  const totalArea=clusterAreaM2.reduce((a,b)=>a+b,0);
  const expectedArea=model.summary.dryAreaKm2*KM2;
  const relativeError=Math.abs(totalArea-expectedArea)/Math.max(1,expectedArea);
  if(relativeError>1e-11)throw Error('Cluster area partition does not conserve mass');
  if(model.summary.internalSeamTerminals)throw Error('Internal region seam terminal');
  return {
    revision:WATERSHED_SUPERCLUSTER_REV,
    globalCatchmentCandidateId:model.summary.globalCatchment.basinId,
    globalCatchmentResolution:model.summary.globalCatchment.resolution,
    parentGridKm:model.summary.globalParentGridKm,
    parentSpanMeters:span,
    clusterSideMeters:span/2,
    clusterCount:4,regionsPerCluster:4,regionCount:16,
    gridNodes:model.nodes.length,cellMeters:model.summary.cellMeters,
    seams,uniqueSeamVertices:seamNodeCount,
    transfers,selectedTransfers,
    clusters,
    summary:{
      parentSpanKm:span/1000,clusterCount:4,regionCount:16,
      sharedGridNodes:model.nodes.length,
      crossClusterRunoffLinks:transfers.length,
      crossClusterSelectedReaches:selectedTransfers.length,
      interiorClusterBoundaryTerminals:0,
      fullRegionBoundaryTerminals:model.summary.internalSeamTerminals,
      outerPerimeterOutlets:model.summary.exteriorTerminals,
      conservingClusterAreaKm2:totalArea/KM2,
      relativeAreaError:relativeError,
      selectedReaches:model.riverEdges.length,
      modelCrossRegionReaches:model.summary.crossRegionReaches,
      adjacentClustersMatched:true,
      openExternalBoundary:true,
      externalIncomingRunoffKnown:model.summary.externalInletGates>0,
      constrainedExternalInletCount:model.summary.externalInletGates,
      globalDischargeKnown:false,
      physicalWaterMeshes:false,
      status:'four adjacent 16 km clusters solved together; outer boundary open; no external inflow'
    }
  };
}
export function buildWatershedSupercluster(globalModel,{
  anchorDirection=chooseSpawn().direction,
  regionSizeMeters=8000,
  cellMeters=250,
  minStreamLandCells=64,minStreamCatchmentKm2=4,
  tributaryCells=256,mainstemCells=640,
  minValleyDepthMeters=0.6,valleyHalfWidthCells=3,
  heightAt,
  exteriorInletNodeIds=[]
}={}){
  const opts={anchorDirection,regionsPerSide:4,regionSizeMeters,cellMeters,
    outletPolicy:'open-boundary',routingMode:'steepest-filled',
    minStreamLandCells,minStreamCatchmentKm2,tributaryCells,mainstemCells,
    minValleyDepthMeters,valleyHalfWidthCells,exteriorInletNodeIds};
  if(heightAt!==undefined)opts.heightAt=heightAt;
  const model=buildCoupledRegionalHydrology(globalModel,opts);
  const connectivity=analyzeWatershedSupercluster(model);
  return {model,connectivity};
}
