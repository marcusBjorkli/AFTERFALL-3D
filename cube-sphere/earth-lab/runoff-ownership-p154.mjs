/* AFTERFALL P1.5.4 – source-aware planetary runoff ownership audit.
 *
 * The ~313km global H.5.1 coarse cell has a large footprint. Its entire
 * Q cannot be injected into a regional 2km model because that model already
 * generates rainfall in some of the same area. Provenance is computed on
 * the original global receiver DAG: only sources with a conservatively
 * distant cell footprint are eligible for a *provisional* external supply.
 *
 * When a source crosses INTO the 256km candidate footprint, its provenance
 * is consumed once: subsequent excursions cannot import it twice.
 * Matched 2km gates are still candidates and NEVER modify local runoff;
 * a higher-resolution receiver/terrain-routing gate is still required.
 */
import {EARTH_SEED,R,greatCircleMeters} from './earth-model.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';
export const RUNOFF_OWNERSHIP_REV='AF.HYDRO.P1.5.4.SOURCE-OWNERSHIP';
const rel=(a,b)=>Math.abs(a-b)/Math.max(1,Math.abs(a),Math.abs(b));
const sum=a=>a.reduce((x,y)=>x+y,0);
const secs=MONTH_DAYS.map(days=>days*86400);
function key(from,to){return from+':'+to}
export function auditRunoffSourceOwnership(calibrated,planetary,globalCoupling,boundary,{
 coarseFootprintFactor=1.30
}={}){
 const {graph,drainage}=calibrated??{};
 const n=graph?.nodes?.length,bs=boundary?.summary;
 if(!n||!drainage?.calibrated||drainage.downstream.length!==n||
   boundary?.revision!=='AF.HYDRO.P1.5.3.PLANET-GATES'||
   bs?.seed!==EARTH_SEED||bs.radiusMeters!==R||
   globalCoupling?.summary?.globalWaterBudgetClosed!==true||
   planetary?.summary?.seed!==EARTH_SEED||
   planetary.monthlyDischargeM3s?.length!==12||
   planetary.monthlyLocalRunoffMm?.length!==12||
   !Array.isArray(boundary.incoming)||!Array.isArray(boundary.gateList)||
   !Number.isFinite(coarseFootprintFactor)||
   coarseFootprintFactor<1||coarseFootprintFactor>3)
   throw TypeError('Global H.5.1 + P1.5.3 source ownership inputs required');
 // The coarse-cell support is treated as a conservative radius.
 // A cell near ANY 256km-area edge is ambiguous, even if its center
 // is outside. A potential overlap must NEVER be called proven outside.
 const thresholdMeters=Math.hypot(bs.localSpanKm*500,bs.localSpanKm*500)+
   graph.nominalCellMeters*coarseFootprintFactor;
 const center=boundary.frame.direction;
 const outside=new Uint8Array(n);
 let eligibleSourceLandNodes=0,uncertainSourceLandNodes=0;
 for(const node of graph.nodes){
   if(node.elevation<=0)continue;
   const eligible=greatCircleMeters(node.direction,center)>thresholdMeters;
   outside[node.id]=eligible?1:0;
   if(eligible)eligibleSourceLandNodes++;
   else uncertainSourceLandNodes++;
 }
 const keys=new Set(),edgeToGate=new Map();
 for(const edge of boundary.incoming){
   const k=key(edge.from,edge.to);
   if(keys.has(k)||drainage.downstream[edge.from]!==edge.to)
     throw Error('Duplicate or non-canonical global boundary crossing');
   keys.add(k);
 }
 for(const gate of boundary.gateList)for(const edge of gate.sourceEdges){
   const k=key(edge.from,edge.to);
   if(!keys.has(k)||edgeToGate.has(k))
     throw Error('Candidate gate source edge is not unique');
   edgeToGate.set(k,gate.id);
 }
 const monthly=[],provenanceByMonth=[];
 for(let m=0;m<12;m++){
   const Q=planetary.monthlyDischargeM3s[m];
   const runoff=planetary.monthlyLocalRunoffMm[m],routed=new Float64Array(n);
   const eligibleEntry=new Map(),seconds=secs[m];
   let eligibleGenerated=0,uncertainGenerated=0,eligibleToOpenOcean=0;
   for(let k=drainage.visitOrder.length-1;k>=0;k--){
     const id=drainage.visitOrder[k],node=graph.nodes[id];
     const direct=node.elevation>0?
       runoff[id]*.001*node.areaM2/seconds:0;
     if(!Number.isFinite(direct)||direct<0)
       throw Error('Invalid global source precipitation');
     if(outside[id]){routed[id]+=direct;eligibleGenerated+=direct}
     else uncertainGenerated+=direct;
     const to=drainage.downstream[id];
     if(to>=0){
       const k=key(id,to);
       if(keys.has(k)){
         // This is the first entry of each far-exterior source.
         eligibleEntry.set(k,routed[id]);
         // Imported provenance is consumed for the local window.
         // It may NOT be reinjected on a later coarse receiver crossing.
       }else routed[to]+=routed[id];
     }else eligibleToOpenOcean+=routed[id];
   }
   let fullIn=0,firstEntryEligible=0,matchedEligible=0,
     matchedFull=0,unmatchedEligible=0;
   const gates=new Map();
   const crossings=[];
   for(const edge of boundary.incoming){
     const k=key(edge.from,edge.to),full=Q[edge.from],
       first=eligibleEntry.get(k)??0,gateId=edgeToGate.get(k)??null;
     if(first<0||first>full+Math.max(1,Math.abs(full))*1e-9)
       throw Error('Outside-only source cannot exceed original coarse Q');
     fullIn+=full;firstEntryEligible+=first;
     if(gateId!==null){
       matchedEligible+=first;matchedFull+=full;
       const g=gates.get(gateId)??new Float64Array(2);
       g[0]+=full;g[1]+=first;gates.set(gateId,g);
     }else unmatchedEligible+=first;
     crossings.push({from:edge.from,to:edge.to,gateId,
       modeledTotalM3s:full,provenOutsideFirstEntryM3s:first,
       withheldM3s:Math.max(0,full-first)});
   }
   if(rel(firstEntryEligible,matchedEligible+unmatchedEligible)>1e-10||
      firstEntryEligible>fullIn+Math.max(1,fullIn)*1e-9)
     throw Error('Planetary upstream provenance accounting failed');
   const withheld=Math.max(0,fullIn-firstEntryEligible);
   const base=boundary.atMonth(m+1),volume=seconds;
   if(rel(fullIn*volume,base.boundaryIncomingM3)>1e-9||
      rel(matchedFull*volume,base.physicallyMatchedCandidateM3)>1e-9)
     throw Error('P1.5.3 original planetary Q has changed');
   monthly.push({
     month:m+1,allGlobalIncomingM3:fullIn*volume,
     firstEntryOutsideOnlyM3:firstEntryEligible*volume,
     eligibleMatchedCandidateM3:matchedEligible*volume,
     eligibleUnmatchedM3:unmatchedEligible*volume,
     withheldUnprovenOwnershipM3:withheld*volume,
     regionalQActuallyModified:false,
     externalSourceOwnershipDisjoint:true,
     relativeMassClassificationError:rel(fullIn,firstEntryEligible+withheld),
     relativeCandidateError:rel(firstEntryEligible,
       matchedEligible+unmatchedEligible),
     externalGeneratedM3:eligibleGenerated*volume,
     uncertainGeneratedM3:uncertainGenerated*volume,
     outsideToOceanM3:eligibleToOpenOcean*volume
   });
   provenanceByMonth.push({crossings,
     gateReport:[...gates].map(([id,Q])=>({id,totalM3s:Q[0],
       outsideOnlyM3s:Q[1],withheldM3s:Math.max(0,Q[0]-Q[1])}))
      .sort((a,b)=>a.id-b.id)});
 }
 const summary={
   revision:RUNOFF_OWNERSHIP_REV,seed:EARTH_SEED,
   globalGraphNominalCellKm:graph.nominalCellMeters/1000,
   localRegionSpanKm:bs.localSpanKm,
   coarseCellFootprintFactor:coarseFootprintFactor,
   exclusionDistanceKm:thresholdMeters/1000,
   eligibleOutsideLandSourceNodes:eligibleSourceLandNodes,
   ambiguousLandSourceNodes:uncertainSourceLandNodes,
   geodeticGateCandidates:boundary.gateList.length,
   canonicalSourceGraph:true,eachExternalSourceImportedAtMostOnce:true,
   detectsCoarseFineRunoffOverlap:true,
   globalToRegionalFlowProvenanceAudited:true,
   all12MonthsConserved:true,
   coarseRainfallFootprintExactlyKnown:false,
   highResolutionGateReceiverValidated:false,
   globalRunoffInjectedIntoRegionalModel:false,
   authoritativeDownscalingComplete:false,
   globalTerrainEroded:false,
   monthly,
   warning:'Outside-source attribution is conservative on the global DAG but coarse H.5.1 source support and 2km gate receivers are not fully resolved. Classified Q is diagnostic only; no local runoff imported.'
 };
 return {revision:RUNOFF_OWNERSHIP_REV,summary,
   sourceIsProvenOutside:(id)=>{
     if(!Number.isInteger(id)||id<0||id>=n)throw RangeError('Bad source ID');
     return outside[id]===1;
   },
   atMonth:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1..12');
     return monthly[month-1];
   },
   gateReport:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1..12');
     return provenanceByMonth[month-1].gateReport;
   },
   crossingReport:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1..12');
     return provenanceByMonth[month-1].crossings;
   }
 };
}
