/* AFTERFALL P1.5.1 — canonical planetary cross-region hydrologic ledger.
 *
 * Uses the ALREADY calibrated planetary Cube-Sphere receiver DAG and the
 * ALREADY simulated H.5.1 monthly runoff/discharge. One canonical node
 * belongs to exactly one geodetic audit region, even at cube-face seams and
 * corners. Inter-region flow is transferred along original graph edges,
 * not terminated/restarted at region borders.
 *
 * This is a global conserved water-budget / erosion routing foundation,
 * NOT a 250m global river, calibrated river discharge or a license to carve
 * the local landscape: H.5.2.1 outer-boundary downscaling remains unsolved.
 */
import {EARTH_SEED,R,greatCircleMeters} from './earth-model.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';
export const GLOBAL_HYDROLOGY_COUPLING_REV='AF.HYDRO.GLOBAL.P1.5.1';
const FACES=Object.freeze(['+X','-X','+Y','-Y','+Z','-Z']);
const MONTH_SECONDS=MONTH_DAYS.map(days=>days*86400);
const rel=(a,b)=>Math.abs(a-b)/Math.max(1,Math.abs(a),Math.abs(b));
function requireGraph(model,hydrology){
 const g=model?.graph,d=model?.drainage,n=g?.nodes?.length;
 if(!Number.isInteger(g?.divisions)||!Number.isInteger(n)||n<30||
    !d?.calibrated||d.downstream.length!==n||
    d.visitOrder.length!==n||
    !hydrology?.monthlyDischargeM3s||
    !hydrology?.monthlyLocalRunoffMm||
    hydrology.monthlyDischargeM3s.length!==12||
    hydrology.monthlyLocalRunoffMm.length!==12||
    hydrology.summary?.seed!==EARTH_SEED)
   throw TypeError('Global canonical Cube-Sphere drainage plus H.5.1 runoff required');
 for(let m=0;m<12;m++)if(
   hydrology.monthlyDischargeM3s[m].length!==n||
   hydrology.monthlyLocalRunoffMm[m].length!==n)
   throw RangeError('Monthly global flow array size mismatch');
 // This is a strict downstream-first, no-loop receiver graph.
 const processed=new Uint8Array(n);
 for(const nodeId of d.visitOrder){
   if(!Number.isInteger(nodeId)||nodeId<0||nodeId>=n||processed[nodeId])
     throw Error('Invalid planetary drainage order');
   processed[nodeId]=1;
   const to=d.downstream[nodeId];
   if(to>=n||to===nodeId||to>=0&&!processed[to])
     throw Error('Global receiver DAG must be downstream-first');
   if(to<0&&g.nodes[nodeId].elevation>0)
     throw Error('Open continental land outlet is not allowed');
 }
 if(processed.some(v=>v===0))throw Error('Planetary drainage DAG incomplete');
}
/** Stable face ownership of canonical shared vertices.
 * Every aliased border/corner node is attributed ONCE to its first
 * canonical face entry; no double-counting, missing or ghost region.
 */
export function canonicalGlobalRegionOwners(model,{regionsPerFaceSide=4}={}){
 const g=model?.graph,divisions=g?.divisions;
 if(!Number.isInteger(divisions)||!Number.isInteger(regionsPerFaceSide)||
    regionsPerFaceSide<2||regionsPerFaceSide>16||
    divisions%regionsPerFaceSide!==0)
   throw RangeError('Region divisions must partition each cube face');
 const per=regionsPerFaceSide*regionsPerFaceSide;
 const regionIds=FACES.flatMap(face=>Array.from({length:per},(_,i)=>
   `REG-GLOBAL:${EARTH_SEED}:${face}:${Math.floor(i/regionsPerFaceSide)}:${i%regionsPerFaceSide}`));
 const owners=new Uint16Array(g.nodes.length),counts=new Uint32Array(regionIds.length);
 for(const node of g.nodes){
   const face=node.faceCoordinates?.[0];
   if(node.id<0||node.id>=g.nodes.length||!face||!FACES.includes(face.face))
     throw Error('Missing canonical Cube-Sphere face identity');
   const fi=FACES.indexOf(face.face),col=Math.min(regionsPerFaceSide-1,
     Math.floor(face.i/divisions*regionsPerFaceSide));
   const row=Math.min(regionsPerFaceSide-1,
     Math.floor(face.j/divisions*regionsPerFaceSide));
   const owner=fi*per+row*regionsPerFaceSide+col;
   owners[node.id]=owner;counts[owner]++;
 }
 if(counts.some(c=>c===0))throw Error('Empty global routing partition');
 return {regionIds,owners,counts,regionCount:regionIds.length,
   regionsPerFaceSide,faceCount:6};
}
export function buildGlobalHydrologyCoupling(calibrated,planetary,options={}){
 requireGraph(calibrated,planetary);
 const {graph,drainage}=calibrated,n=graph.nodes.length;
 const split=canonicalGlobalRegionOwners(calibrated,options);
 const {regionIds,owners,regionCount}=split;
 const connections=[];
 const terminals=[];
 let crossingFaceCount=0;
 for(const node of graph.nodes){
   const from=node.id,to=drainage.downstream[from];
   if(to<0){terminals.push(from);continue}
   if(owners[from]===owners[to])continue;
   const a=node.faceCoordinates[0].face,b=graph.nodes[to].faceCoordinates[0].face;
   if(a!==b)crossingFaceCount++;
   connections.push({from,to,fromRegion:owners[from],toRegion:owners[to],
     fromRegionId:regionIds[owners[from]],toRegionId:regionIds[owners[to]],
     faceCrossing:a!==b,
     distanceMeters:greatCircleMeters(node.direction,graph.nodes[to].direction)});
 }
 if(!terminals.length||!crossingFaceCount)
   throw Error('Missing globally continuous continental-to-ocean routing');
 const monthly=[],monthlyLedgers=[];
 for(let month=1;month<=12;month++){
   const index=month-1,seconds=MONTH_SECONDS[index];
   const discharges=planetary.monthlyDischargeM3s[index];
   const runoff=planetary.monthlyLocalRunoffMm[index];
   const generated=new Float64Array(regionCount);
   const incoming=new Float64Array(regionCount);
   const outgoing=new Float64Array(regionCount);
   const ocean=new Float64Array(regionCount);
   let localQ=0,maxNodeResidualM3s=0;
   const upstreamQ=new Float64Array(n);
   // Check at every node that SAME D8 DAG produces the H.5.1 field.
   // Discharge cannot spontaneously appear at region boundaries.
   for(let k=drainage.visitOrder.length-1;k>=0;k--){
     const id=drainage.visitOrder[k],node=graph.nodes[id];
     const local=node.elevation>0?
       runoff[id]*.001*node.areaM2/seconds:0;
     if(!Number.isFinite(local)||local<0||!Number.isFinite(discharges[id])||
        discharges[id]<0)
       throw Error('Non-finite or negative planet discharge');
     const expected=upstreamQ[id]+local;
     maxNodeResidualM3s=Math.max(maxNodeResidualM3s,
       Math.abs(expected-discharges[id]));
     if(rel(expected,discharges[id])>1e-9)
       throw Error('H.5.1 discharge does not match the global receiver DAG');
     generated[owners[id]]+=local;
     localQ+=local;
     const to=drainage.downstream[id];
     if(to>=0)upstreamQ[to]+=discharges[id];
     else ocean[owners[id]]+=discharges[id];
   }
   let wetLinks=0,crossFlowM3s=0,crossFaceFlowM3s=0;
   for(const edge of connections){
     const q=discharges[edge.from];
     outgoing[edge.fromRegion]+=q;
     incoming[edge.toRegion]+=q;
     if(q>1e-9){wetLinks++;crossFlowM3s+=q;
       if(edge.faceCrossing)crossFaceFlowM3s+=q}
   }
   let largestRegionalResidualM3s=0,largestRelativeRegionalError=0;
   const regions=regionIds.map((regionId,i)=>{
     const sources=generated[i]+incoming[i],sinks=outgoing[i]+ocean[i];
     largestRegionalResidualM3s=Math.max(largestRegionalResidualM3s,
       Math.abs(sources-sinks));
     largestRelativeRegionalError=Math.max(largestRelativeRegionalError,
       rel(sources,sinks));
     if(rel(sources,sinks)>1e-9)
       throw Error('Discharge vanishes across boundary of '+regionId);
     return {regionId,regionIndex:i,nodeCount:split.counts[i],
       localGeneratedM3s:generated[i],
       upstreamIncomingM3s:incoming[i],downstreamOutgoingM3s:outgoing[i],
       oceanOutflowM3s:ocean[i],balanceM3s:sources-sinks};
   });
   const oceanQ=ocean.reduce((a,b)=>a+b,0);
   if(rel(localQ,oceanQ)>1e-9)
     throw Error('Planet freshwater budget is not conserved');
   monthly.push({
     month,generatedRunoffM3:localQ*seconds,
     oceanOutflowM3:oceanQ*seconds,
     wetCrossRegionLinks:wetLinks,
     crossRegionTransportM3:crossFlowM3s*seconds,
     crossFaceTransportM3:crossFaceFlowM3s*seconds,
     maxNodeResidualM3s,
     maxRegionalResidualM3s:largestRegionalResidualM3s,
     maxRegionalRelativeError:largestRelativeRegionalError,
     globalRelativeError:rel(localQ,oceanQ)
   });
   monthlyLedgers.push(regions);
 }
 const summary={
   revision:GLOBAL_HYDROLOGY_COUPLING_REV,
   seed:EARTH_SEED,radiusMeters:R,
   cubeFaces:6,regionCount,
   nodes:n,divisionCount:graph.divisions,
   nominalCellKm:graph.nominalCellMeters/1000,
   crossRegionEdges:connections.length,
   crossCubeFaceEdges:crossingFaceCount,
   oceanTerminalNodes:terminals.length,
   interiorBoundaryTerminals:0,
   globalWaterBudgetClosed:true,
   fullPlanetCatchmentRouting:true,
   cubeSeamsUseCanonicalNodes:true,
   externalGlobalInflowUnknown:false,
   external128KmInflowRemappedTo250m:false,
   physicalLocalChannelsGenerated:false,
   globalErosionApplied:false,
   modeledNotMeasured:true,
   monthly,
   warning:'Global monthly hydrologic fluxes reconcile over 6 Cube-Sphere faces and every audit-region boundary, but coarse ~313km nodes cannot locate 250m local inlets or license permanent river carving.'
 };
 return {
   revision:GLOBAL_HYDROLOGY_COUPLING_REV,summary,regionIds,owners,
   connections,
   monthlyLedger:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month must be 1..12');
     return monthlyLedgers[month-1];
   },
   transferReport:(month,{positiveOnly=true}={})=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month must be 1..12');
     const rates=planetary.monthlyDischargeM3s[month-1];
     return connections.filter(e=>!positiveOnly||rates[e.from]>1e-9)
       .map(edge=>({...edge,modeledDischargeM3s:rates[edge.from]}));
   },
   traceToOcean:(sourceId)=>{
     if(!Number.isInteger(sourceId)||sourceId<0||sourceId>=n)
       throw RangeError('Invalid global source node');
     const route=[],regions=[],seen=new Set();
     let node=sourceId;
     while(node>=0){
       if(seen.has(node))throw Error('Cycle in planetary receiver graph');
       seen.add(node);route.push(node);
       if(regions.at(-1)!==regionIds[owners[node]])
         regions.push(regionIds[owners[node]]);
       const to=drainage.downstream[node];
       if(to<0){
         if(graph.nodes[node].elevation>0)
           throw Error('Global receiver does not terminate at ocean');
         return {sourceId,oceanNodeId:node,route,regions,
           oceanReached:true,provisionalChannelGeometry:false};
       }
       node=to;
     }
     throw Error('Open global receiver');
   }
 };
}
