/* AFTERFALL H.5.2.1 — four adjacent 64 × 64 km catchments solved together.
 * A single 128 × 128 km, 1km receiver graph has canonical shared indices,
 * so no face-aligned artificial outlets can exist at internal region seams.
 * All cross-region fluxes are derived from the exact monthly parent DAG.
 * It is NOT yet a planet-spanning inflow network beyond the 128km perimeter.
 */
import {buildMultiscaleHydrology} from './multiscale-hydrology-h52.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';
import {climateSample} from './planet-climate-biomes.mjs';
import {chooseSpawn,createTangentFrame,directionFromTangent,terrainHeight}
  from './earth-model.mjs';

export const INTERREGIONAL_REV='A.3.9.1.3.4.3.H.5.2.1';
const SEC=86400;
const sum=a=>a.reduce((a,b)=>a+b,0);
const rel=(a,b)=>Math.abs(a-b)/Math.max(1,Math.abs(a),Math.abs(b));
function owner(node,mid){
  return (node.col<mid?0:1)+(node.row<mid?0:2);
}
export function buildInterregionalHydrology(globalModel,settings={}){
  if(settings.parentSpanMeters!==undefined&&settings.parentSpanMeters!==128000)
    throw RangeError('H.5.2.1 uses a single shared 128km parent');
  if(settings.parentCellMeters!==undefined&&settings.parentCellMeters!==1000)
    throw RangeError('H.5.2.1 requires 1000m regional receiver grid');
  const anchorDirection=settings.anchorDirection??chooseSpawn().direction;
  // The full-resolution H.5 climate sampling (especially repeated 85km
  // rain-shadow rays at EVERY 250m node) can stall the browser for minutes.
  // For the 128km diagnostic parent, precompute an orographic field on 4km
  // anchors and bilinearly interpolate its factor. This retains large-scale
  // rain shadows without introducing sharp grid-aligned jumps.
  // In all cases the water volume is still closed exactly by the DAG.
  const frame=createTangentFrame(anchorDirection),grid=4000;
  const heightAt=settings.heightAt??((dir)=>terrainHeight(dir));
  const orography=new Map();
  function factor(ix,iz){
    const key=ix+':'+iz;
    if(orography.has(key))return orography.get(key);
    const x=ix*grid,z=iz*grid,
      dir=directionFromTangent(frame,x,z),
      height=heightAt(dir,x,z);
    const value=height>0?climateSample(dir,{
      dayOfYear:167,terrain:{heightMeters:height,land:true},
      orographic:true
    }).orographicFactor:1;
    orography.set(key,value);
    return value;
  }
  const coarseClimateAt=(node,month,midDay)=>{
    const x=node.local.x/grid,z=node.local.z/grid;
    const ix=Math.floor(x),iz=Math.floor(z),tx=x-ix,tz=z-iz;
    const a=factor(ix,iz),b=factor(ix+1,iz),
      c=factor(ix,iz+1),d=factor(ix+1,iz+1);
    const mountain=(a*(1-tx)+b*tx)*(1-tz)+(c*(1-tx)+d*tx)*tz;
    const w=climateSample(node.direction,{
      dayOfYear:midDay,
      terrain:{heightMeters:node.elevation,land:node.elevation>0},
      orographic:false
    });
    return {...w,monthlyPrecipitationMm:w.monthlyPrecipitationMm*mountain};
  };
  const useApproximateOrographicField=settings.climateAt==null;
  const nested=buildMultiscaleHydrology(globalModel,{
    ...settings,anchorDirection,
    climateAt:useApproximateOrographicField?coarseClimateAt:settings.climateAt,
    parentSpanMeters:128000,parentCellMeters:1000,
    childSpanMeters:32000,childCellMeters:250,
    externalParentGateFlows:settings.externalParentGateFlows??[]
  });
  const parent=nested.parent,climate=nested.parentClimate,
    n=parent.nodes.length,mid=64,clusters=4;
  if(n!==16641||parent.summary.internalSeamTerminals!==0)
    throw Error('H.5.2.1 must share all 64km seams without interior outlets');
  const transfers=[];
  const nodeOwners=new Uint8Array(n);
  for(const node of parent.nodes)nodeOwners[node.id]=owner(node,mid);
  for(const node of parent.nodes){
    const to=parent.downstream[node.id];
    if(to<0)continue;
    const a=nodeOwners[node.id],b=nodeOwners[to];
    if(a===b)continue;
    transfers.push({
      from:node.id,to,fromRegion:a,toRegion:b,
      fromLocal:node.local,toLocal:parent.nodes[to].local,
      fromElevationMeters:node.elevation,
      toElevationMeters:parent.nodes[to].elevation,
      // A receiver crossing a seam is never a new terminal.
      selectedRiver:parent.riverEdges.some(e=>e.from===node.id)
    });
  }
  // All 12 months use exactly the same directed graph and shared IDs.
  // Treat cross-seam flows as ledger entries, not a second water source.
  const months=[],monthlyTransfers=[];
  for(let m=0;m<12;m++){
    const seconds=MONTH_DAYS[m]*SEC;
    const local=Array(clusters).fill(0),incoming=Array(clusters).fill(0),
      outside=Array(clusters).fill(0),
      outgoing=Array(clusters).fill(0),terminal=Array(clusters).fill(0);
    for(const gate of nested.externalParentGateFlows){
      outside[nodeOwners[gate.id]]+=gate.monthlyM3s[m]*seconds;
    }
    const parentQ=nested.monthlyParentDischargeM3s[m];
    for(const node of parent.nodes){
      if(node.elevation>0){
        local[nodeOwners[node.id]]+=climate.localRunoffMm[m][node.id]*
          node.areaM2*.001;
      }
      if(parent.downstream[node.id]<0)
        terminal[nodeOwners[node.id]]+=parentQ[node.id]*seconds;
    }
    const routed=transfers.map(edge=>{
      const volumeM3=parentQ[edge.from]*seconds;
      outgoing[edge.fromRegion]+=volumeM3;
      incoming[edge.toRegion]+=volumeM3;
      return {
        from:edge.from,to:edge.to,
        fromRegion:edge.fromRegion,toRegion:edge.toRegion,
        fromLocal:edge.fromLocal,toLocal:edge.toLocal,
        modeledDischargeM3s:volumeM3/seconds,
        volumeM3,
        selectedRiver:edge.selectedRiver
      };
    });
    const budgets=Array.from({length:clusters},(_,id)=>({
      region:id,localRunoffM3:local[id],
      outerParentIncomingM3:outside[id],
      crossRegionIncomingM3:incoming[id],
      crossRegionOutgoingM3:outgoing[id],
      externalOutletM3:terminal[id],
      residualM3:local[id]+outside[id]+incoming[id]-outgoing[id]-terminal[id],
      relativeError:rel(local[id]+outside[id]+incoming[id],outgoing[id]+terminal[id])
    }));
    const totalSource=sum(local),totalOcean=sum(terminal);
    const maxClusterError=Math.max(...budgets.map(b=>b.relativeError));
    const outsideSupply=sum(outside);
    if(rel(totalSource+outsideSupply,totalOcean)>1e-10||maxClusterError>1e-10)
      throw Error('H.5.2.1 monthly cross-cluster volume ledger failed: '+(m+1)+
        ' / '+maxClusterError);
    months.push({
      month:m+1,localRunoffM3:totalSource,
      outerParentIncomingM3:outsideSupply,
      outerPerimeterOutflowM3:totalOcean,
      internalIncomingTransfersM3:sum(incoming),
      internalOutgoingTransfersM3:sum(outgoing),
      positiveSeamLinks:routed.filter(e=>e.volumeM3>1e-8).length,
      relativeGlobalError:rel(totalSource+outsideSupply,totalOcean),
      maxClusterBudgetError:maxClusterError,
      regions:budgets
    });
    monthlyTransfers.push(routed);
  }
  const seamKeys=new Set(transfers.map(e=>
    Math.min(e.from,e.to)+':'+Math.max(e.from,e.to)));
  const summary={
    revision:INTERREGIONAL_REV,
    parentSpanKm:128,regionalSideKm:64,
    sharedParentNodes:n,sharedChildNodes:nested.child.nodes.length,
    regionalGridMeters:1000,localChildGridMeters:250,
    climateUses4kmInterpolatedOrography:useApproximateOrographicField,
    orographicReferencePoints:orography.size,
    regionCount:clusters,
    crossRegionLinks:transfers.length,
    canonicalCrossRegionLinks:seamKeys.size,
    internalSeamTerminals:parent.summary.internalSeamTerminals,
    monthlyMaxRegionRelativeError:Math.max(...months.map(m=>m.maxClusterBudgetError)),
    monthlyMaxGlobalRelativeError:Math.max(...months.map(m=>m.relativeGlobalError)),
    annualChildInflowM3:nested.summary.annualParentToChildM3,
    annualParentOceanOrBoundaryOutflowM3:sum(months.map(m=>m.outerPerimeterOutflowM3)),
    enclosingParentBoundaryStillOpen:true,
    externalParentGateCount:nested.externalParentGateFlows.length,
    annualExternalParentInflowM3:sum(months.map(m=>m.outerParentIncomingM3)),
    parentHas256KmModeledDonors:nested.externalParentGateFlows.length>0,
    planetary313KmGraphIsAdvisory:true,
    noPhysicalRiverMeshes:true,
    caveat:nested.externalParentGateFlows.length?
      '128km inlets receive modeled outer-256km runoff with conservative monthly gates. Beyond 256km is still open and planetary 313km Q not injected.':
      'Four 64km regions and inner 32km child share one model. 128km boundary is open, so truly planet-wide upstream supply is not yet inferred.'
  };
  return {
    revision:INTERREGIONAL_REV,summary,nested,
    months,transfers,
    atMonth:month=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Month 1..12 required');
      return months[month-1];
    },
    seamFlows:month=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Month 1..12 required');
      return monthlyTransfers[month-1];
    }
  };
}
