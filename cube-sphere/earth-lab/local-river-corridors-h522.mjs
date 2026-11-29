/* AFTERFALL H.5.2.2 — topography-draped, flux-backed river inspection corridors.
 * This is not physical channel excavation or water mesh generation.
 * Each 250m selected node uses the exactly conserved H.5.2.1 monthly
 * discharge, with smooth (max 62.5m spacing) local display geometry.
 * Channel points are not authorized to alter terrain, lake levels or Q.
 */
import {createTangentFrame,directionFromTangent,terrainHeight} from './earth-model.mjs';

export const LOCAL_RIVER_REV='A.3.9.1.3.4.3.H.5.2.2';
const close=(a,b,t=1e-9)=>Math.abs(a-b)<=Math.max(1,Math.abs(a),Math.abs(b))*t;
const coords=node=>node?.local;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function outputPoint(n){return {x:n.local.x,z:n.local.z};}
function tangent(prev,a,b,next,factor=.22){
 const p0=prev??a,p3=next??b;
 const d0=distance(p0,b),d1=distance(a,p3);
 // Hermite tangents honor actual upstream/receiver location while avoiding
 // large excursions at sharp junctions or short longitudinal segments.
 const m0={x:(b.x-p0.x)*factor,z:(b.z-p0.z)*factor};
 const m1={x:(p3.x-a.x)*factor,z:(p3.z-a.z)*factor};
 const len=Math.max(1,distance(a,b));
 const cap=.62*len;
 for(const m of [m0,m1]){
   const l=Math.hypot(m.x,m.z);
   if(l>cap){m.x*=cap/l;m.z*=cap/l}
 }
 return [m0,m1];
}
function interpolate(a,b,m0,m1,t){
 const t2=t*t,t3=t2*t;
 return {
   x:(2*t3-3*t2+1)*a.x+(t3-2*t2+t)*m0.x+
     (-2*t3+3*t2)*b.x+(t3-t2)*m1.x,
   z:(2*t3-3*t2+1)*a.z+(t3-2*t2+t)*m0.z+
     (-2*t3+3*t2)*b.z+(t3-t2)*m1.z
 };
}
export function buildLocalRiverCorridors(hydrology,{
  month=6,minDischargeM3s=.06,maxEdges=2400,
  subdivision=4,heightAt=terrainHeight,
  includeCoordinates=true
}={}){
 if(!hydrology?.nested?.child?.nodes||!hydrology?.nested?.monthlyDischargeM3s)
   throw TypeError('H.5.2.1 nested hydrology required');
 if(!Number.isInteger(month)||month<1||month>12)throw RangeError('Month must be 1–12');
 if(!Number.isFinite(minDischargeM3s)||minDischargeM3s<0)throw RangeError('Invalid minimum discharge');
 if(!Number.isInteger(maxEdges)||maxEdges<1||maxEdges>12000)throw RangeError('Invalid edge budget');
 if(!Number.isInteger(subdivision)||subdivision<2||subdivision>16)
   throw RangeError('Invalid corridor sampling');
 if(typeof heightAt!=='function')throw TypeError('Terrain query must be a function');
 const child=hydrology.nested.child;
 const flow=hydrology.nested.monthlyDischargeM3s[month-1];
 const nodes=child.nodes;
 if(flow.length!==nodes.length)throw Error('Discharge graph length mismatch');
 const originalSeam=child.summary.internalSeamTerminals;
 if(originalSeam!==0)throw Error('Local receiver graph contains artificial internal outlets');
 const sourceById=new Map();
 for(const n of nodes){
   const to=child.downstream[n.id];
   if(to<0||n.elevation<=0||nodes[to].elevation<=0)continue;
   if(!(flow[n.id]>=minDischargeM3s&&flow[n.id]>0))continue;
   sourceById.set(n.id,{id:n.id,to,q:flow[n.id]});
 }
 const all=[...sourceById.values()].sort((a,b)=>b.q-a.q||a.id-b.id);
 const chosen=all.slice(0,maxEdges);
 // If the budget is exceeded, preserve priority by flux. Clearly mark
 // this as a display subset, never a clipped drainage solver.
 const chosenIds=new Set(chosen.map(e=>e.id));
 const upstream=new Map();
 for(const edge of chosen){
   const existing=upstream.get(edge.to);
   if(!existing||edge.q>existing.q)upstream.set(edge.to,edge);
 }
 const cell=hydrology.nested.summary.childCellMeters;
 const frame=createTangentFrame(hydrology.nested.summary.anchorDirection);
 const regionSide=16000; // 4 x 16 km internal cluster ownership
 const owner=p=>(p.x<0?0:1)+(p.z<0?0:2);
 const corridors=[],terminalCounts=new Set();
 let totalKm=0,seamCrossings=0,maxSampleSpacing=0,
   increasingReceiverViolations=0,invalidSamples=0;
 for(const edge of chosen){
   const a=coords(nodes[edge.id]),b=coords(nodes[edge.to]);
   const prior=upstream.get(edge.id),nextId=child.downstream[edge.to];
   const upstreamNode=prior?coords(nodes[prior.id]):null;
   const downstreamNode=nextId>=0?coords(nodes[nextId]):null;
   const [m0,m1]=tangent(upstreamNode,a,b,downstreamNode);
   const samples=[];
   for(let i=0;i<=subdivision;i++){
     // Clamping to local segment bounds with 125m margin prevents a curve
     // from wandering far outside the 250m receiver corridor.
     const t=i/subdivision;
     let p=i===0?{...a}:i===subdivision?{...b}:interpolate(a,b,m0,m1,t);
     if(i>0&&i<subdivision){
       const margin=cell*.15;
       p.x=Math.max(Math.min(a.x,b.x)-margin,Math.min(Math.max(a.x,b.x)+margin,p.x));
       p.z=Math.max(Math.min(a.z,b.z)-margin,Math.min(Math.max(a.z,b.z)+margin,p.z));
     }
     const dir=directionFromTangent(frame,p.x,p.z);
     const h=heightAt(dir,p.x,p.z);
     if(!Number.isFinite(h)){invalidSamples++;throw Error('Non-finite sampled terrain on receiver');}
     samples.push({x:p.x,z:p.z,terrainY:h});
     if(i>0){
       const part=distance(samples[i-1],p);
       totalKm+=part/1000;
       maxSampleSpacing=Math.max(maxSampleSpacing,part);
     }
   }
   if(flow[edge.to]+1e-10<edge.q)increasingReceiverViolations++;
   if(owner(a)!==owner(b))seamCrossings++;
   corridors.push({
     from:edge.id,to:edge.to,
     dischargeM3s:edge.q,
     receiverDischargeM3s:flow[edge.to],
     lengthMeters:distance(a,b),
     category:edge.q>=5?'main':edge.q>=.5?'tributary':'headwater',
     seamCrossing:owner(a)!==owner(b),
     samples:includeCoordinates?samples:undefined
   });
   terminalCounts.add(edge.to);
 }
 const s={
   revision:LOCAL_RIVER_REV,
   seed:hydrology.nested.summary.seed,
   parentSpanKm:hydrology.summary.parentSpanKm,
   childSpanKm:hydrology.nested.summary.childSpanKm,
   localGridMeters:cell,
   refinedSamplingMeters:cell/subdivision,
   selectedMonth:month,
   minDischargeM3s,
   candidateRiverEdges:all.length,
   renderedRiverEdges:corridors.length,
   maxEdges,displayClipped:all.length>chosen.length,
   seamCrossings,
   drapedKilometers:totalKm,
   maxActualSegmentMeters:maxSampleSpacing,
   internalSeamTerminals:originalSeam,
   dischargeMonotonicityViolations:increasingReceiverViolations,
   terrainSamplingErrors:invalidSamples,
   conservativeDischargeSource:true,
   physicalWaterMeshes:false,
   terrainExcavation:false,
   knownExternalInflowBeyond128Km:false,
   note:'Topographic visualization corridors only; exact 250m receiver flux is preserved, no hydraulic water surface or natural erosion solved.'
 };
 if(increasingReceiverViolations>0)throw Error('Receiver discharge unexpectedly decreased');
 return {
   revision:LOCAL_RIVER_REV,summary:s,
   corridors,
   anchorDirection:hydrology.nested.summary.anchorDirection,
   selection:{month,minDischargeM3s,maxEdges}
 };
}
