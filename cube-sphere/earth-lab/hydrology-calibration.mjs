/* AFTERFALL A.3.9.1.3.4.3.2 — river-network calibration.
 * Separates a drainage receiver for every land node from displayable
 * watercourses. Global 32-division grid is ~313 km across, so these are
 * continental ROUTING GUIDES, not riverbed meshes or literal rainfall.
 */
import {EARTH_SEED,greatCircleMeters} from './earth-model.mjs';
import {
  buildHydrologyGraph,routeDrainage,groupLakeBasins,buildRiverChains,
  buildHydraulicProfiles
} from './hydrology-model.mjs';

export const CALIBRATION_REV='A.3.9.1.3.4.3.2';
const KM2=1000000;

function positiveFinite(value,label){
  if(!Number.isFinite(value)||value<=0)throw RangeError(label+' must be finite and positive');
  return value;
}

/** Land-only catchment accumulation prevents ocean contributions from being
 * interpreted as precipitation/runoff. Uses priority-flood topological order.
 */
export function accumulateLandCatchment(graph,drainage){
  if(!graph?.nodes||!drainage?.visitOrder||!drainage?.downstream)
    throw TypeError('Spherical graph and priority-flood drainage required');
  const nodes=graph.nodes,n=nodes.length;
  if(drainage.visitOrder.length!==n||drainage.downstream.length!==n)
    throw RangeError('Drainage node count mismatch');
  const landCells=new Uint32Array(n),landAreaM2=new Float64Array(n);
  for(let i=0;i<n;i++){
    if(nodes[i].elevation>0){landCells[i]=1;landAreaM2[i]=nodes[i].areaM2}
  }
  for(let k=n-1;k>=0;k--){
    const id=drainage.visitOrder[k],down=drainage.downstream[id];
    if(down>=0){landCells[down]+=landCells[id];landAreaM2[down]+=landAreaM2[id]}
  }
  return {landCells,landAreaM2};
}

/** Calibration tiers are relative to the available resolution. At 313 km
 * per cell even a "minor" segment is a MAJOR continental catchment.
 * Regional streams must be solved on a separate, finer local grid.
 */
export function calibrateHydrology(graph,drainage,{
  minUpstreamLandCells=8,
  minCatchmentKm2=28000,
  tributaryCells=20,
  mainstemCells=60
}={}){
  if(!Number.isInteger(minUpstreamLandCells)||minUpstreamLandCells<2)
    throw RangeError('minUpstreamLandCells must be integer >= 2');
  positiveFinite(minCatchmentKm2,'minCatchmentKm2');
  if(!Number.isInteger(tributaryCells)||tributaryCells<=minUpstreamLandCells)
    throw RangeError('tributaryCells must exceed minUpstreamLandCells');
  if(!Number.isInteger(mainstemCells)||mainstemCells<=tributaryCells)
    throw RangeError('mainstemCells must exceed tributaryCells');
  const {landCells,landAreaM2}=accumulateLandCatchment(graph,drainage);
  const accepted=[],counts={minor:0,tributary:0,mainstem:0};
  let drainedLandNodes=0,maximumLandCells=0;
  for(const node of graph.nodes){
    const i=node.id,down=drainage.downstream[i];
    if(node.elevation<=0||down<0)continue;
    drainedLandNodes++;
    maximumLandCells=Math.max(maximumLandCells,landCells[i]);
    const areaKm2=landAreaM2[i]/KM2;
    if(landCells[i]<minUpstreamLandCells||areaKm2<minCatchmentKm2)continue;
    const order=landCells[i]>=mainstemCells?'mainstem':
      landCells[i]>=tributaryCells?'tributary':'minor';
    counts[order]++;
    const receiver=graph.nodes[down];
    const distanceMeters=greatCircleMeters(node.direction,receiver.direction);
    const dropMeters=Math.max(0,drainage.spill[i]-drainage.spill[down]);
    accepted.push({
      from:i,to:down,
      fromDirection:node.direction,toDirection:receiver.direction,
      distanceMeters,contributingAreaKm2:areaKm2,
      upstreamLandCells:landCells[i],riverClass:order,
      dropMeters,slope:dropMeters/Math.max(1,distanceMeters)
    });
  }
  const acceptedIds=new Set(accepted.map(e=>e.from));
  const origins=accepted.filter(e=>!acceptedIds.has(drainage.downstream[e.from]));
  // Standard source count = no upstream incoming *visible* river edge.
  const downstreamIds=new Set(accepted.map(e=>e.to));
  const sourceCount=accepted.filter(e=>!downstreamIds.has(e.from)).length;
  const result={
    ...drainage,
    revision:CALIBRATION_REV,
    riverEdges:accepted,reachCount:accepted.length,riverSources:sourceCount,
    lakeBasins:drainage.lakeBasins??groupLakeBasins(graph,drainage),
    calibrated:true,
    calibration:{
      revision:CALIBRATION_REV,seed:EARTH_SEED,
      drainageLandNodes:drainedLandNodes,
      rawRiverReaches:drainage.riverEdges.length,
      selectedRiverReaches:accepted.length,
      hiddenDrainageLinks:Math.max(0,drainedLandNodes-accepted.length),
      minUpstreamLandCells,minCatchmentKm2,
      tributaryCells,mainstemCells,
      classes:counts,maximumLandCells,
      globalCellKm:graph.nominalCellMeters/1000,
      networkModel:'continent-scale guides, NOT local rivers or flow rates'
    },
    landCatchmentCells:landCells,landCatchmentAreaM2:landAreaM2
  };
  result.riverChains=buildRiverChains(graph,result);
  result.hydraulicProfiles=buildHydraulicProfiles(graph,result);
  return result;
}

export function buildCalibratedEarthHydrology(divisions=32,options={}){
  // P1.5: optional immutable pre-erosion terrain provider. This prevents
  // drainage/erosion feedback when the same graph later carves final relief.
  const graph=options.heightAt?buildHydrologyGraph(divisions,options.heightAt):
    buildHydrologyGraph(divisions);
  const raw=routeDrainage(graph,{
    riverMinAreaKm2:positiveFinite(options.minCatchmentKm2??28000,'minCatchmentKm2'),
    lakeMinDepthMeters:options.lakeMinDepthMeters??30
  });
  const drainage=calibrateHydrology(graph,raw,options);
  return {graph,drainage};
}

export function calibratedSummary(model){
  if(!model?.calibration)throw TypeError('Calibrated hydrology required');
  return {
    ...model.calibration,
    inlandNodes:model.inlandNodes,
    nodes:model.nodes,
    reaches:model.reachCount,
    riverChains:model.riverChains.length,
    riverSources:model.riverSources,
    lakeBasins:model.lakeBasins.length,
    hydraulicProfiles:model.hydraulicProfiles.length,
    steepCandidates:model.steepReachCandidates.length
  };
}
