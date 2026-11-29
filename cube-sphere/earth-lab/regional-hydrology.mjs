/* AFTERFALL A.3.9.1.3.4.3.2 — local diagnostic drainage refinement.
 *
 * A bounded geographic tangent patch is sampled at 250–1000 m instead of
 * the continental graph's ~313 km. D8 priority-flood paths preserve runoff
 * connectivity and do not depend on viewer zoom or renderer LOD.
 *
 * Boundaries are TEMPORARY open outlets, not the global watershed's outlets.
 * Therefore river/shoreline locations must not yet be used by building or
 * water mesh systems. Future integration requires constrained boundary flux
 * from the validated higher-level catchment graph and region IDs.
 */
import {
  EARTH_SEED,faceCoords,directionFromTangent,createTangentFrame,
  terrainHeight,terrainSample
} from './earth-model.mjs';

export const REGIONAL_REV='A.3.9.1.3.4.3.2-regional-preview';
const DELTA=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
const EPS=1e-4;

class Heap {
  constructor(){this.data=[]}
  push(level,id){
    const a=this.data;let i=a.length;a.push(null);
    while(i){const parent=(i-1)>>1,p=a[parent];
      if(p.level<level||(p.level===level&&p.id<=id))break;
      a[i]=p;i=parent}
    a[i]={level,id};
  }
  pop(){
    const a=this.data,top=a[0],last=a.pop();
    if(a.length){
      let i=0;
      while(true){
        const l=i*2+1;if(l>=a.length)break;
        const r=l+1,j=r<a.length&&
          (a[r].level<a[l].level||(a[r].level===a[l].level&&a[r].id<a[l].id))?r:l;
        const p=a[j];
        if(last.level<p.level||(last.level===p.level&&last.id<=p.id))break;
        a[i]=p;i=j;
      }
      a[i]=last;
    }
    return top;
  }
  get size(){return this.data.length}
}
function checkPositive(value,label){
  if(!Number.isFinite(value)||value<=0)throw RangeError('Invalid '+label);
  return value;
}
function norm(a){
  if(!Array.isArray(a)||a.length!==3||a.some(n=>!Number.isFinite(n)))
    throw RangeError('Invalid geographic anchor');
  const n=Math.hypot(...a);
  if(n<1e-12)throw RangeError('Zero geographic anchor');
  return a.map(v=>v/n);
}
function idForRegion(direction,sizeMeters,cellMeters){
  const face=faceCoords(direction);
  // This is a diagnostic patch ID, not yet an authoritative global tile ID.
  const u=Math.round(face.u*1e7),v=Math.round(face.v*1e7);
  return `REG:${EARTH_SEED}:${face.face}:${u}:${v}:${sizeMeters}:${cellMeters}`;
}

/** The optional heightAt(dir,x,z) enables known-height topological tests.
 * All generated surface points still share the same radial direction mapping.
 */
export function buildRegionalHydrology(anchorDirection,{
  sizeMeters=16000,
  cellMeters=500,
  minStreamCells=12,
  minStreamCatchmentKm2=2,
  tributaryCells=40,
  mainstemCells=120,
  lakeMinDepthMeters=2,
  heightAt=(direction)=>terrainHeight(direction)
}={}){
  const anchor=norm(anchorDirection);
  checkPositive(sizeMeters,'sizeMeters');
  checkPositive(cellMeters,'cellMeters');
  checkPositive(minStreamCatchmentKm2,'minStreamCatchmentKm2');
  if(!Number.isFinite(lakeMinDepthMeters)||lakeMinDepthMeters<0)
    throw RangeError('lakeMinDepthMeters must be nonnegative');
  if(!Number.isInteger(minStreamCells)||minStreamCells<2)
    throw RangeError('minStreamCells must be integer >=2');
  if(!Number.isInteger(tributaryCells)||tributaryCells<=minStreamCells||
     !Number.isInteger(mainstemCells)||mainstemCells<=tributaryCells)
    throw RangeError('Stream tiers must increase');
  if(typeof heightAt!=='function')throw TypeError('heightAt must be a function');
  const steps=sizeMeters/cellMeters,rounded=Math.round(steps);
  if(!Number.isInteger(rounded)||rounded!==steps||rounded<4||rounded>128)
    throw RangeError('sizeMeters / cellMeters must be an integer in [4,128]');
  const stride=rounded+1,n=stride*stride,half=sizeMeters/2;
  const frame=createTangentFrame(anchor);
  const elevation=new Float64Array(n),spill=new Float64Array(n).fill(Infinity);
  const downstream=new Int32Array(n).fill(-1),landCells=new Uint32Array(n);
  const landAreaM2=new Float64Array(n),directions=new Array(n),local=new Array(n);
  const border=new Uint8Array(n),visited=new Uint8Array(n),order=[],heap=new Heap();
  let land=0,ocean=0;
  for(let row=0;row<stride;row++)for(let col=0;col<stride;col++){
    const id=row*stride+col,x=col*cellMeters-half,z=row*cellMeters-half;
    const d=directionFromTangent(frame,x,z),h=heightAt(d,x,z);
    if(!Number.isFinite(h))throw RangeError('Non-finite regional elevation');
    elevation[id]=h;directions[id]=d;local[id]={x,z};
    const edge=col===0||col===rounded||row===0||row===rounded;
    border[id]=edge?1:0;
    if(h>0){land++;landCells[id]=1;landAreaM2[id]=cellMeters*cellMeters}
    else ocean++;
    // Every boundary is a temporary open sink; sea-level nodes are real
    // local outlets. Priority flood creates an acyclic receiver DAG.
    if(edge||h<=0){
      visited[id]=1;
      spill[id]=h<=0?0:h;
      heap.push(spill[id],id);
    }
  }
  while(heap.size){
    const {id}=heap.pop();order.push(id);
    const row=Math.floor(id/stride),col=id%stride;
    for(const [dx,dz] of DELTA){
      const x=col+dx,z=row+dz;
      if(x<0||z<0||x>=stride||z>=stride)continue;
      const neighbor=z*stride+x;
      if(visited[neighbor])continue;
      visited[neighbor]=1;
      spill[neighbor]=Math.max(elevation[neighbor],spill[id]+EPS);
      downstream[neighbor]=id;
      heap.push(spill[neighbor],neighbor);
    }
  }
  if(order.length!==n)throw Error('Disconnected local drainage region');

  // Upstream land runoff accumulation, with no invented rainfall intensity.
  for(let k=order.length-1;k>=0;k--){
    const id=order[k],down=downstream[id];
    if(down>=0){landCells[down]+=landCells[id];landAreaM2[down]+=landAreaM2[id]}
  }

  const minAreaM2=minStreamCatchmentKm2*1e6;
  const classes={minor:0,tributary:0,mainstem:0},selected=[];
  let lakeCandidateCount=0,openBoundaryOutlets=0,oceanOutlets=0;
  for(let id=0;id<n;id++){
    if(border[id]&&elevation[id]>0)openBoundaryOutlets++;
    if(elevation[id]<=0&&downstream[id]===-1)oceanOutlets++;
    if(elevation[id]>0&&spill[id]-elevation[id]>lakeMinDepthMeters)
      lakeCandidateCount++;
    const down=downstream[id];
    if(elevation[id]<=0||down<0||landCells[id]<minStreamCells||
      landAreaM2[id]<minAreaM2)continue;
    const riverClass=landCells[id]>=mainstemCells?'mainstem':
      landCells[id]>=tributaryCells?'tributary':'minor';
    const from=local[id],to=local[down];
    const distanceMeters=Math.hypot(from.x-to.x,from.z-to.z);
    if(distanceMeters<1e-6)continue;
    const dropMeters=Math.max(0,spill[id]-spill[down]);
    classes[riverClass]++;
    selected.push({
      from:id,to:down,fromLocal:from,toLocal:to,
      fromDirection:directions[id],toDirection:directions[down],
      bedMeters:elevation[id],receiverBedMeters:elevation[down],
      waterHeadMeters:spill[id],receiverWaterHeadMeters:spill[down],
      distanceMeters,dropMeters,slope:dropMeters/distanceMeters,
      upstreamLandCells:landCells[id],
      contributingAreaKm2:landAreaM2[id]/1e6,
      riverClass
    });
  }
  const edgeFrom=new Set(selected.map(e=>e.from)),edgeTo=new Set(selected.map(e=>e.to));
  const sources=selected.filter(e=>!edgeTo.has(e.from));
  const outlets=selected.filter(e=>!edgeFrom.has(e.to));
  const regionId=idForRegion(anchor,sizeMeters,cellMeters);
  const summary={
    revision:REGIONAL_REV,seed:EARTH_SEED,regionId,
    sizeMeters,cellMeters,gridPoints:n,landNodes:land,oceanNodes:ocean,
    totalDrainedLinks:order.filter(id=>downstream[id]>=0).length,
    streamReaches:selected.length,streamSources:sources.length,
    streamOutlets:outlets.length,
    openBoundaryOutlets,oceanOutlets,lakeCandidateCells:lakeCandidateCount,
    classes,globalBoundaryConstraints:false,
    actualWaterMeshes:false,
    caveat:'Unconstrained open patch edges; regional flow and centers not yet final'
  };
  return {summary,anchorDirection:anchor,frame,gridWidth:stride,
    elevation,spill,downstream,visitOrder:order,
    landCells,landAreaM2,local,directions,border,
    streamEdges:selected,sources,outlets};
}

export function summarizeRegionalHydrology(model){
  if(!model?.summary)throw TypeError('Regional model required');
  return model.summary;
}
