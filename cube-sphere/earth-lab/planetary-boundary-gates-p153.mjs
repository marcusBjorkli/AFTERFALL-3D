/* AFTERFALL P1.5.3 – planetary H.5.1 → 256km perimeter flow gates.
 *
 * Physically meaningful, conservative transfer DIAGNOSTIC:
 *  - intersect EXACT coarse receiver great-circle arcs with a 256km
 *    geodesic/gonomonic local perimeter (not invented vector rivers).
 *  - audit 12-month inflow/local coarse runoff/outflow/ocean terminal Q.
 *  - geodetically associate inbound water with land perimeter 2km nodes.
 *  - if a matching 2km land node does not exist, retain the Q as
 *    UNRESOLVED instead of inventing a river.
 *
 * The ~313km coarse climate cell footprint overlaps many 2km DEM cells;
 * its runoff CANNOT safely be added to finely resampled local climate.
 * Gate candidates are a DIAGNOSTIC only until source ownership is
 * reconciled. No global permanent erosion or water meshes are enabled.
 */
import {
 EARTH_SEED,R,createTangentFrame,directionFromTangent,
 preErosionTerrainHeight
} from './earth-model.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';

export const PLANETARY_BOUNDARY_GATES_REV='AF.HYDRO.P1.5.3.PLANET-GATES';
const DOT=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const abs=Math.abs;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sum=a=>a.reduce((x,y)=>x+y,0);
const relative=(a,b)=>abs(a-b)/Math.max(1,abs(a),abs(b));
const near=(a,b,tol=1e-8)=>abs(a-b)<=tol*Math.max(1,abs(a),abs(b));
const MIN_FRONT_DOT=0.1;
const OCEAN_EPS=0;

function project(frame,dir){
 const front=DOT(frame.direction,dir);
 if(front<=MIN_FRONT_DOT)return null;
 return {
   x:R*DOT(frame.east,dir)/front,
   z:R*DOT(frame.north,dir)/front
 };
}
function inSquare(p,half){
 return p&&abs(p.x)<half-1e-7&&abs(p.z)<half-1e-7;
}
/* The gnomonic projection maps great circles to STRAIGHT segments.
 * Liang–Barsky clipping of their projected endpoints therefore finds
 * real great-circle patch crossings (not arbitrary linear lat/lon).
 */
function clipSegment(a,b,half){
 let lo=0,hi=1;
 const dx=b.x-a.x,dz=b.z-a.z;
 for(const [p,q] of [
   [-dx,a.x+half],[dx,half-a.x],
   [-dz,a.z+half],[dz,half-a.z]
 ]){
   if(abs(p)<1e-14){if(q<0)return null;continue}
   const t=q/p;
   if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
   if(lo>hi)return null;
 }
 if(hi-lo<1e-10)return null;
 const hit=t=>({x:clamp(a.x+t*dx,-half,half),
   z:clamp(a.z+t*dz,-half,half)});
 return {enter:hit(lo),exit:hit(hi),lo,hi};
}
function nearestLandGate(hit,half,cell,terrainAt,frame){
 // The exact crossing coordinate may lie between 2km grid vertices.
 // Only the nearest vertex and its immediate perimeter neighbors count;
 // never jump to an unrelated basin tens of kilometers away.
 const side=2*half/cell,count=side+1;
 if(!Number.isInteger(side)||side>128||side<8)
   throw RangeError('256km boundary must be an integer 2km grid');
 const distances=[
   {side:'west',delta:abs(hit.x+half)},
   {side:'east',delta:abs(hit.x-half)},
   {side:'south',delta:abs(hit.z+half)},
   {side:'north',delta:abs(hit.z-half)}
 ];
 distances.sort((a,b)=>a.delta-b.delta);
 const s=distances[0].side,vertical=s==='west'||s==='east';
 const v=vertical?hit.z:hit.x;
 const center=clamp(Math.round((v+half)/cell),0,side);
 const results=[];
 for(let step=-1;step<=1;step++){
   const pos=center+step;
   if(pos<0||pos>side)continue;
   const col=vertical?(s==='west'?0:side):pos;
   const row=vertical?pos:(s==='south'?0:side);
   const x=col*cell-half,z=row*cell-half;
   const meters=Math.hypot(x-hit.x,z-hit.z);
   if(meters>cell*1.6)continue;
   const dir=directionFromTangent(frame,x,z);
   const elevation=terrainAt(dir,x,z);
   if(!Number.isFinite(elevation))
     throw RangeError('Non-finite parent boundary terrain');
   if(elevation>OCEAN_EPS)
     results.push({id:row*count+col,row,col,x,z,
       direction:dir,elevationMeters:elevation,
       separationMeters:meters,side:s});
 }
 results.sort((a,b)=>a.separationMeters-b.separationMeters||a.id-b.id);
 return results[0]??null;
}
function checkInputs(calibrated,planetary,globalCoupling,anchorDirection,
 spanMeters,cellMeters,heightAt){
 const graph=calibrated?.graph,drainage=calibrated?.drainage,n=graph?.nodes?.length;
 if(!Number.isInteger(n)||!drainage?.calibrated||
   drainage.downstream?.length!==n||
   !planetary?.monthlyDischargeM3s||
   planetary.monthlyDischargeM3s.length!==12||
   !planetary?.monthlyLocalRunoffMm||
   planetary.monthlyLocalRunoffMm.length!==12||
   planetary.summary?.seed!==EARTH_SEED||
   globalCoupling?.summary?.seed!==EARTH_SEED||
   globalCoupling.summary.globalWaterBudgetClosed!==true||
   globalCoupling.summary.fullPlanetCatchmentRouting!==true||
   globalCoupling.summary.crossCubeFaceEdges<=0||
   globalCoupling.summary.globalErosionApplied!==false)
   throw TypeError('Calibrated H.5.1 Cube-Sphere water ledger required');
 if(!Array.isArray(anchorDirection)||anchorDirection.length!==3||
   anchorDirection.some(v=>!Number.isFinite(v))||
   Math.hypot(...anchorDirection)<1e-8)
   throw TypeError('Expected non-zero 3D geodetic anchor');
 if(spanMeters!==256000||cellMeters!==2000||
   typeof heightAt!=='function')
   throw RangeError('P1.5.3 evaluates canonical 256km / 2km outer perimeter');
 for(let i=0;i<12;i++)if(
   planetary.monthlyDischargeM3s[i].length!==n||
   planetary.monthlyLocalRunoffMm[i].length!==n)
   throw RangeError('Planet runoff/discharge length mismatch');
}
export function buildPlanetaryBoundaryGates(calibrated,planetary,globalCoupling,{
 anchorDirection,spanMeters=256000,cellMeters=2000,
 heightAt=preErosionTerrainHeight
}={}){
 checkInputs(calibrated,planetary,globalCoupling,anchorDirection,
   spanMeters,cellMeters,heightAt);
 const frame=createTangentFrame(anchorDirection),half=spanMeters/2;
 const {graph,drainage}=calibrated;
 const positions=graph.nodes.map(n=>project(frame,n.direction));
 const inside=positions.map(p=>Boolean(inSquare(p,half)));
 const crossIns=[],crossOut=[],candidates=new Map(),unresolved=[];
 const seenEdges=new Set();
 for(const node of graph.nodes){
   const to=drainage.downstream[node.id];
   if(to<0)continue;
   const a=positions[node.id],b=positions[to];
   if((!a||!b)&&(inside[node.id]||inside[to]))
     throw Error('H.5.1 graph crosses local window from behind planet');
   if(!a||!b)continue;
   const hit=clipSegment(a,b,half);
   if(!hit)continue;
   const key=node.id+':'+to;
   if(seenEdges.has(key))throw Error('Duplicate canonical coarse receiver edge');
   seenEdges.add(key);
   const base={from:node.id,to,
     fromFace:node.faceCoordinates[0].face,
     toFace:graph.nodes[to].faceCoordinates[0].face};
   if(!inside[node.id]){
     const geo=directionFromTangent(frame,hit.enter.x,hit.enter.z);
     const gate=nearestLandGate(hit.enter,half,cellMeters,heightAt,frame);
     const incoming={...base,kind:'enter',x:hit.enter.x,z:hit.enter.z,
       direction:geo,gateId:gate?.id??null,
       separationMeters:gate?.separationMeters??null,
       landMatch:Boolean(gate),
       sourceLand:node.elevation>0,
       receiverLand:graph.nodes[to].elevation>0};
     crossIns.push(incoming);
     if(gate&&node.elevation>0&&graph.nodes[to].elevation>0){
       let grouped=candidates.get(gate.id);
       if(!grouped){
         grouped={...gate,sourceEdges:[],monthlyM3s:new Float64Array(12)};
         candidates.set(gate.id,grouped);
       }
       grouped.sourceEdges.push({from:node.id,to});
     }else unresolved.push({...incoming,
       reason:!gate?'no-nearby-dry-land-node':'coarse-ocean-transition'});
   }
   if(!inside[to]){
     crossOut.push({...base,kind:'exit',
       x:hit.exit.x,z:hit.exit.z,
       direction:directionFromTangent(frame,hit.exit.x,hit.exit.z)});
   }
 }
 // Strict consistency check for the actual coarse flow DAG at each month.
 // The patch belongs to the coarse global model only through its receiver
 // node IDs; no runoff is synthesized or copied into any local model.
 const months=[];
 const seconds=MONTH_DAYS.map(days=>days*86400);
 for(let month=0;month<12;month++){
   const Q=planetary.monthlyDischargeM3s[month],rain=planetary.monthlyLocalRunoffMm[month];
   let local=0,internalOcean=0;
   for(const node of graph.nodes)if(inside[node.id]){
     if(node.elevation>0){
       const value=rain[node.id]*.001*node.areaM2/seconds[month];
       if(!Number.isFinite(value)||value<0)
         throw Error('Invalid local planet source');
       local+=value;
     }
     if(drainage.downstream[node.id]<0)internalOcean+=Q[node.id];
   }
   let incoming=0,outgoing=0,matched=0,unmatched=0;
   for(const e of crossIns){
     const rate=Q[e.from];
     if(!Number.isFinite(rate)||rate<0)
       throw Error('Invalid global inbound Q');
     incoming+=rate;
     if(e.gateId!==null&&e.sourceLand&&e.receiverLand)
       matched+=rate;
     else unmatched+=rate;
   }
   for(const e of crossOut)outgoing+=Q[e.from];
   const balance=local+incoming-outgoing-internalOcean;
   if(!near(local+incoming,outgoing+internalOcean,1e-8))
     throw Error('Global coarse boundary Q is not balanced: '+(month+1));
   for(const gate of candidates.values()){
     gate.monthlyM3s[month]=sum(gate.sourceEdges.map(e=>Q[e.from]));
   }
   const grouped=sum(Array.from(candidates.values(),g=>g.monthlyM3s[month]));
   if(!near(grouped,matched,1e-8)||
      !near(matched+unmatched,incoming,1e-8))
     throw Error('Coarse H.5.1 inlet gates duplicate or lose freshwater');
   months.push({month:month+1,
     localCoarseRunoffM3:local*seconds[month],
     boundaryIncomingM3:incoming*seconds[month],
     boundaryOutgoingM3:outgoing*seconds[month],
     internalOceanM3:internalOcean*seconds[month],
     physicallyMatchedCandidateM3:matched*seconds[month],
     unresolvedM3:unmatched*seconds[month],
     relativeCoarseWaterBudgetError:relative(local+incoming,outgoing+internalOcean),
     relativeMappedInflowError:relative(incoming,matched+unmatched),
     budgetResidualM3:balance*seconds[month]});
 }
 const gateList=[...candidates.values()].sort((a,b)=>a.id-b.id);
 const summary={
   revision:PLANETARY_BOUNDARY_GATES_REV,seed:EARTH_SEED,radiusMeters:R,
   localSpanKm:spanMeters/1000,localCellMeters:cellMeters,
   globalGuideCellKm:globalCoupling.summary.nominalCellKm,
   canonicalGlobalNodesInside:inside.filter(Boolean).length,
   canonicalGlobalIncomingEdges:crossIns.length,
   canonicalGlobalOutgoingEdges:crossOut.length,
   crossCubeFaceIncomingEdges:crossIns.filter(e=>e.fromFace!==e.toFace).length,
   matchedCandidateInletCount:gateList.length,
   unmatchedCoarseCrossingCount:unresolved.length,
   all12CoarseBudgetConserved:true,
   maxCoarseRelativeBudgetError:Math.max(...months.map(m=>m.relativeCoarseWaterBudgetError)),
   maxMappedInflowError:Math.max(...months.map(m=>m.relativeMappedInflowError)),
   globalCoarseQMappedToCandidateGates:gateList.length>0,
   globallyAuthoritative250mRiverLocations:false,
   runoffSourceOwnershipReconciled:false,
   importedIntoPhysical256kmModel:false,
   globalErosionApplied:false,
   monthly:months,
   warning:'Coarse 313km great-circle river guides intersect 256km boundaries and Q is budgeted, but coarse cell runoff overlaps subregional climate sources. Candidate 2km gates must NOT yet be injected into fine runoff: double-counting risk.'
 };
 return {revision:PLANETARY_BOUNDARY_GATES_REV,summary,frame,
   incoming:crossIns,outgoing:crossOut,unresolved,gateList,
   matchedGateReport:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1..12');
     return gateList.map(g=>({...g,monthlyM3s:undefined,
       modeledCoarseIncomingM3s:g.monthlyM3s[month-1]}));
   },
   atMonth:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1..12');
     return months[month-1];
   }
 };
}
