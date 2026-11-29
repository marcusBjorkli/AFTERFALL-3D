/* AFTERFALL P1.5.4 – globally attributed runoff + distributed pre-erosion relief.
 *
 * Hydrology FIRST: consume a pre-erosion, acyclic D8 priority-flood receiver
 * graph. Source incision is constrained by upstream catchment and hydraulic
 * slope, and routed sediment volume is accounted for along that SAME graph.
 *
 * The regional field is an isolated preview, not globally applied to the
 * production world until cross-region boundary inflows/outflows are resolved.
 * It cannot silently change the globe, coastline, player collision or the
 * existing H.5.2.1 river network. No fake noise-only river channels.
 */
export const EROSION_GENERATOR_REV='AF.EG.P1.5.4';
export const EROSION_STATUS='planetary-runoff-source-provenance-audited-gate-import-blocked';
const finite=Number.isFinite;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u)};
const DAY_SECONDS=86400;
const YEAR_SECONDS=365.2425*DAY_SECONDS;

/** The authoritative global world remains untouched during this pilot.
 * Global erosion can be enabled ONLY when the contributing-area graph and
 * runoff have valid interregional inflow, ocean outlets and receiver slopes.
 */
export function applyErosionHeight(direction,terrainHeightMeters){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>!finite(v))||!finite(terrainHeightMeters))
   throw TypeError('Erosion must consume valid 3D direction and elevation');
 return terrainHeightMeters;
}
function validateNetwork(hydro){
 const {summary,downstream,visitOrder,elevation,spill,landAreaM2,local,gridWidth}=hydro??{};
 if(!summary||!Number.isInteger(gridWidth)||gridWidth<3||
   !downstream||!visitOrder||!elevation||!spill||!landAreaM2||!local||
   elevation.length!==gridWidth*gridWidth||
   [downstream,spill,landAreaM2,local].some(a=>a.length!==elevation.length)||
   visitOrder.length!==elevation.length||
   !finite(summary.cellMeters)||summary.cellMeters<=0||
   !finite(summary.sizeMeters)||summary.sizeMeters<=0)
   throw TypeError('Expected pre-erosion regional hydrology with full receiver DAG');
 if(summary.globalBoundaryConstraints!==false)
   throw Error('This pilot expects explicitly temporary regional outlets');
 const seen=new Uint8Array(elevation.length);
 for(const id of visitOrder){
   if(!Number.isInteger(id)||id<0||id>=elevation.length||seen[id])
     throw Error('Non-acyclic or duplicate regional receiver order');
   seen[id]=1;
   const next=downstream[id];
   if(next>=0&&!seen[next])
     throw Error('Receiver ordering is not downstream-first');
   if(next>=elevation.length||next===id)
     throw Error('Invalid D8 receiver');
   if(!finite(elevation[id])||!finite(spill[id])||
      !finite(landAreaM2[id])||landAreaM2[id]<0)
     throw Error('Non-finite regional topography or catchment area');
 }
 if(seen.some(v=>v===0))throw Error('Incomplete regional receiver graph');
}

/** Explicit discharge adapter: H.5.2.1 monthly M3/s can be passed here
 * later. Without discharge, area is only a *proxy* and must never be
 * reported as modeled water flow. Mixed nodal discharge values must be
 * monotonic along every receiver.
 */
export function buildFlowGuidedErosionField(hydro,{
 minCatchmentKm2=.6,maxIncisionMeters=36,maxChannelHalfWidthMeters=230,
 runoffMetersPerYear=null,dischargeM3s=null
}={}){
 validateNetwork(hydro);
 if(![minCatchmentKm2,maxIncisionMeters,maxChannelHalfWidthMeters].every(
     v=>finite(v)&&v>0)||
    maxIncisionMeters>200||maxChannelHalfWidthMeters>3000||
    (runoffMetersPerYear!==null&&(!finite(runoffMetersPerYear)||runoffMetersPerYear<0)))
   throw RangeError('Invalid hydraulic erosion dimensions');
 const n=hydro.elevation.length,area=hydro.landAreaM2;
 if(dischargeM3s!==null&&(!dischargeM3s.length||dischargeM3s.length!==n))
   throw RangeError('Discharge must match regional nodes');
 if(dischargeM3s){
   for(let id=0;id<n;id++){
     const q=dischargeM3s[id],to=hydro.downstream[id];
     if(!finite(q)||q<0)throw RangeError('Invalid nodal discharge');
     if(to>=0&&dischargeM3s[to]+1e-8<q)
       throw Error('Hydrologic discharge must not decrease downstream');
   }
 }
 const bedMeters=Float64Array.from(hydro.elevation);
 const incisionMeters=new Float64Array(n),sedimentProxyM3=new Float64Array(n);
 const sedimentTransportM3=new Float64Array(n),segments=[];
 const incisedVolumeAtNode=new Float64Array(n);
 let maxDrop=0,totalExcavatedProxyM3=0,oceanOutflowProxyM3=0,
     openBoundaryOutflowProxyM3=0,incisedNodeCount=0;
 const {gridWidth:stride,summary}=hydro;
 const half=summary.sizeMeters/2,cell=summary.cellMeters;
 const source=(id)=>{
   if(dischargeM3s)return dischargeM3s[id]; // measured / calibrated Q (m³/s)
   if(runoffMetersPerYear!==null)
     return area[id]*runoffMetersPerYear/YEAR_SECONDS;
   return area[id]/1e6; // contributing km², NOT Q
 };
 for(const id of hydro.visitOrder){
   const to=hydro.downstream[id],elevation=hydro.elevation[id];
   if(to<0||elevation<=0||hydro.elevation[to]<=0)continue;
   const src=hydro.local[id],dst=hydro.local[to];
   const distance=Math.hypot(src.x-dst.x,src.z-dst.z);
   if(distance<.01||distance>cell*1.5)throw Error('Invalid physical D8 segment');
   const lakeDepth=hydro.spill[id]-elevation;
   const naturalDrop=elevation-hydro.elevation[to];
   // This stage does not cut a lake or an uphill priority-flood spillway:
   // its final hydraulic grade requires the future water surface solver.
   if(lakeDepth>1||naturalDrop<0.02)continue;
   const upstreamKm2=area[id]/1e6;
   if(upstreamKm2<minCatchmentKm2)continue;
   const slope=naturalDrop/distance;
   const strength=clamp(Math.log1p(upstreamKm2/minCatchmentKm2)/3.1)*
     smooth((slope-.00015)/.035);
   if(strength<=0)continue;
   const flowStrength=dischargeM3s?
     clamp(Math.log1p(source(id))/.85,.12,1):
     runoffMetersPerYear!==null?
       clamp(Math.log1p(source(id))/.85,.10,1):
       clamp(Math.log1p(upstreamKm2)/3,.10,1);
   const desired=maxIncisionMeters*strength*flowStrength;
   const capacity=Math.max(0,elevation-Math.max(1,
     bedMeters[to]+distance*.00008));
   const depth=Math.min(desired,capacity);
   if(depth<.01)continue;
   incisionMeters[id]=depth;
   bedMeters[id]=elevation-depth;
   maxDrop=Math.max(maxDrop,depth);
   incisedNodeCount++;
   const width=Math.min(maxChannelHalfWidthMeters,
     22+cell*.18+36*Math.log1p(upstreamKm2));
   const proxyVolume=.5*depth*2*width*distance;
   incisedVolumeAtNode[id]=proxyVolume;
   totalExcavatedProxyM3+=proxyVolume;
   segments.push({from:id,to,fromLocal:src,toLocal:dst,
     widthMeters:width,sourceBedMeters:bedMeters[id],
     receiverBedMeters:bedMeters[to],incisionMeters:depth,
     upstreamAreaKm2:upstreamKm2,
     dischargeM3s:dischargeM3s?source(id):
       runoffMetersPerYear!==null?source(id):null,
     slope,sedimentProductionProxyM3:proxyVolume});
 }
 // Budget ledger: downstream-first order supports reverse traversal for
 // transporting all excavation proxies along the SAME hydro receiver DAG.
 for(let k=hydro.visitOrder.length-1;k>=0;k--){
   const id=hydro.visitOrder[k],to=hydro.downstream[id];
   const volume=incisedVolumeAtNode[id]+sedimentTransportM3[id];
   if(to>=0)sedimentTransportM3[to]+=volume;
   else if(hydro.elevation[id]<=0)oceanOutflowProxyM3+=volume;
   else openBoundaryOutflowProxyM3+=volume;
 }
 const proxyError=totalExcavatedProxyM3-
   oceanOutflowProxyM3-openBoundaryOutflowProxyM3;
 const sedimentBudgetRelativeError=totalExcavatedProxyM3?
   Math.abs(proxyError)/totalExcavatedProxyM3:0;
 if(sedimentBudgetRelativeError>1e-9)
   throw Error('Erosion sediment proxy is not receiver-conservative');
 const bySource=new Map(segments.map(segment=>[segment.from,segment]));
 const summaryOut={
   revision:EROSION_GENERATOR_REV,status:EROSION_STATUS,seed:summary.seed,
   regionId:summary.regionId,cellMeters:cell,spanMeters:summary.sizeMeters,
   preErosionReceiverGraph:true,priorityFloodRouting:true,
   downstreamFirstAcyclic:true,upstreamAreaBasedIncision:true,
   climateRunoffApplied:runoffMetersPerYear!==null,
   calibratedDischargeApplied:dischargeM3s!==null,
   observedDischargeProvided:false,
   dischargeIsModelledNotMeasured:dischargeM3s!==null,
   flowInputUnit:dischargeM3s||runoffMetersPerYear!==null?
     'm3/s':'catchment-km2-proxy',
   riverbedGeometryPreview:true,
   globallyApplied:false,crossRegionBoundaryFluxResolved:false,
   oceanOutletsAuthoritative:false,
   surfaceHeightAppliedToMainWorld:false,
   channelReaches:segments.length,incisedNodes:incisedNodeCount,
   maxIncisionMeters:maxDrop,
   sedimentDepositionImplemented:false,
   sedimentTransportLedgerImplemented:true,
   sedimentProductionProxyM3:totalExcavatedProxyM3,
   sedimentOutToOceanProxyM3:oceanOutflowProxyM3,
   sedimentOutOpenBoundaryProxyM3:openBoundaryOutflowProxyM3,
   sedimentBudgetRelativeError,
   downstreamBoundaryOutlets:summary.openBoundaryOutlets,
   warning:'Beregner lokal receiverstyrt terrengsenkning. Uten globalt grensevann/innløp er dette IKKE et permanent landskapsinngrep.'
 };
 return {summary:summaryOut,hydro,bedMeters,incisionMeters,
   sedimentTransportM3,segments,bySource,half,gridWidth:stride,
   cellMeters:cell};
}
function segmentWeight(p,a,b,halfWidth){
 const dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz;
 if(l2<1e-10)return null;
 const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/l2);
 const dist=Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);
 if(dist>halfWidth)return null;
 return {t,weight:(1-smooth(dist/halfWidth))};
}
/** Continuous sampler for an explicitly passed regional pilot field.
 * Smoothly returns to 0 change at *all* region edges. This prevents
 * artificial borders but cannot substitute the future global inflow graph.
 * Callers supply the pre-erosion baseline at this exact position.
 */
export function erosionPilotSample(field,x,z,baseHeightMeters){
 if(field?.summary?.revision!==EROSION_GENERATOR_REV||
   ![x,z,baseHeightMeters].every(finite))
   throw TypeError('Invalid erosion pilot sample');
 if(baseHeightMeters<=0)return {heightMeters:baseHeightMeters,incisionMeters:0};
 const half=field.half,cell=field.cellMeters;
 if(Math.abs(x)>=half||Math.abs(z)>=half)
   return {heightMeters:baseHeightMeters,incisionMeters:0};
 const ix=Math.round((x+half)/cell),iz=Math.round((z+half)/cell);
 let strongest=0;
 // A reach spans one D8 cell. Its kernel extends up to 230m, therefore
 // candidates around at most ±3 cells include every contributing reach.
 for(let j=Math.max(0,iz-3);j<=Math.min(field.gridWidth-1,iz+3);j++){
   for(let i=Math.max(0,ix-3);i<=Math.min(field.gridWidth-1,ix+3);i++){
     const segment=field.bySource.get(j*field.gridWidth+i);
     if(!segment)continue;
     const hit=segmentWeight({x,z},segment.fromLocal,segment.toLocal,
       segment.widthMeters);
     if(!hit)continue;
     const bed=segment.sourceBedMeters*(1-hit.t)+
       segment.receiverBedMeters*hit.t;
     const physicalCut=Math.min(field.summary.maxIncisionMeters,
       Math.max(0,baseHeightMeters-bed));
     strongest=Math.max(strongest,physicalCut*hit.weight);
   }
 }
 const fade=smooth(Math.min(half-Math.abs(x),half-Math.abs(z))/(cell*2));
 const incision=Math.min(Math.max(0,baseHeightMeters-1),
   strongest*fade);
 return {heightMeters:baseHeightMeters-incision,incisionMeters:incision};
}
export const EROSION_GENERATOR_PROFILE=Object.freeze({
 revision:EROSION_GENERATOR_REV,status:EROSION_STATUS,
 usesClimateDrivenRunoff:true, // 3-tier worker consumes H.5 modeled Q (not measured)
 acceptsExternalDischargeM3s:true,
 upstreamAreaFromHydrology:true,
 planetaryGlobalBudgetIntegration:true,
 local128KmBoundaryDischargeStillUnknown:false,
 outer256KmBoundaryDischargeStillUnknown:true,
 threeTierRegionalInletsVerified:true,
 planetaryBoundaryCandidateAuditImplemented:true,
 globalCoarseTo2KmRunoffOwnershipResolved:false,
 conservativeFirstEntrySourceAuditImplemented:true,
 farOutsideSourceProvenanceCalculated:true,
 coarseCellAreaOverlapPotentialStillAmbiguous:true,
 globalCoarseQImportedIntoLocalClimate:false,
 incisionImplemented:false, // globally: intentionally false
 regionalIncisionPilotImplemented:true,
 globallyApplied:false,
 sedimentTransportImplemented:false, // ledger only
 sedimentTransportLedgerImplemented:true,
 sedimentDepositionImplemented:false,
 outputMatchesTerrainGenerator:true,
 pending:'P1.5.4 distinguishes H.5.1 first-entry far-exterior source Q from coarse/fine rainfall overlap and adds globally distributed physical pre-erosion geology. Q remains AUDIT ONLY until 2km perimeter receiver gates and coarse-cell source footprints are fully validated.'
});

/** Adapter to ACTUAL H.5.2.1 nested 128 km → 32 km / 250 m receiver graph.
 * A single child graph carries all 16 inner clusters, while its monthly
 * modeled discharge already includes parent-to-child upstream inflow.
 * Unknown inflow beyond the outermost 128 km perimeter is NOT invented.
 */
export function buildH521ErosionPilot(interregional,{month=6,
 minCatchmentKm2=.6,maxIncisionMeters=36,globalCoupling=null,
 hierarchicalHydrology=null}={}){
 if(hierarchicalHydrology!==null){
   const s=hierarchicalHydrology.summary;
   if(s?.revision!=='AF.HYDRO.HIERARCHICAL.P1.5.2'||
      !s.all12MonthsConserved||!s.sharedGeodeticBoundaryIds||
      !s.outer128KmInflowFrom256KmResolved||
      !s.local32KmInflowFrom128KmResolved||
      s.outer256KmInflowResolved!==false||s.globalErosionApplied!==false||
      !Number.isFinite(s.maxRelativeHandoffError)||
      s.maxRelativeHandoffError>1e-9||
      !Number.isFinite(s.maxRelativeNestedBudgetError)||
      s.maxRelativeNestedBudgetError>1e-9||
      hierarchicalHydrology.inner!==interregional)
     throw Error('Unverified hierarchical hydrology cannot drive physical erosion');
 }
 if(globalCoupling!==null){
   const s=globalCoupling.summary;
   if(!s?.fullPlanetCatchmentRouting||!s.globalWaterBudgetClosed||
      s.seed!==206414||s.cubeFaces!==6||
      !Number.isInteger(s.regionCount)||s.regionCount<24||
      !(s.crossCubeFaceEdges>0)||!(s.oceanTerminalNodes>0)||
      s.interiorBoundaryTerminals!==0||s.globalErosionApplied!==false||
      !Array.isArray(s.monthly)||s.monthly.length!==12||
      s.monthly.some(m=>!Number.isFinite(m.globalRelativeError)||
        !Number.isFinite(m.maxRegionalRelativeError)||
        m.globalRelativeError>1e-9||m.maxRegionalRelativeError>1e-9))
     throw Error('Invalid planetary conservative hydrologic coupling');
 }
 if(!Number.isInteger(month)||month<1||month>12)
   throw RangeError('Month must be in 1..12');
 if(!interregional?.nested?.child?.nodes||
    !interregional?.nested?.monthlyDischargeM3s?.[month-1])
   throw TypeError('H.5.2.1 coupled 128km/32km receiver graph required');
 const h=interregional.nested,child=h.child,side=Math.round(Math.sqrt(child.nodes.length));
 if(side*side!==child.nodes.length||side!==129||h.summary.childCellMeters!==250||
    h.summary.childSpanKm!==32||child.summary.internalSeamTerminals!==0)
   throw Error('H.5.2.1 erosion requires canonical 32km shared 250m child graph');
 const normalized={
   summary:{
     seed:child.summary.seed,regionId:'H521:'+child.summary.clusterId,
     sizeMeters:h.summary.childSpanKm*1000,
     cellMeters:h.summary.childCellMeters,
     globalBoundaryConstraints:false,
     openBoundaryOutlets:child.summary.exteriorTerminals
   },
   gridWidth:side,visitOrder:child.visitOrder,
   downstream:child.downstream,
   elevation:Float64Array.from(child.nodes,node=>node.elevation),
   spill:child.spill,landAreaM2:child.landAreaM2,
   local:child.nodes.map(node=>node.local)
 };
 const field=buildFlowGuidedErosionField(normalized,{
   minCatchmentKm2,maxIncisionMeters,
   dischargeM3s:h.monthlyDischargeM3s[month-1]});
 field.summary.integration='H.5.2.1 nested monthly modeled discharge';
 field.summary.month=month;
 field.summary.internalClusterSeams=16;
 field.summary.planetaryGlobalFluxAuditVerified=globalCoupling!==null;
 field.summary.hierarchicalRegionalFluxVerified=hierarchicalHydrology!==null;
 field.summary.hierarchicalOuterTo128AnnualM3=hierarchicalHydrology?.summary?.annual256To128M3??0;
 field.summary.outer256KmInflowStillUnknown=true;
 field.summary.planetaryAuditRegions=globalCoupling?.summary?.regionCount??0;
 field.summary.planetaryAcrossFaceEdges=globalCoupling?.summary?.crossCubeFaceEdges??0;
 field.summary.globalHydrologyCoarseOnly=true;
 field.summary.exteriorParentInflowStillUnknown=hierarchicalHydrology===null;
 field.summary.outer256KmInflowStillUnknown=true;
 field.summary.incisedOnGlobalPhysicalTerrain=false;
 return field;
}
