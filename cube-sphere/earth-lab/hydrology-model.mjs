/* AFTERFALL A.3.9.1.3.4.3 – global drainage foundation.
 * Deterministic Cube-Sphere catchment graph, not local 3D water geometry.
 * Rivers are coarse-network centerlines; waterfalls and lakes require
 * a later regional terrain/hydrology reconciliation before gameplay use.
 */
import {
  R,EARTH_SEED,faceDirection,terrainSample,greatCircleMeters
} from './earth-model.mjs';

export const DRAINAGE_REV='A.3.9.1.3.4.3-hydro-foundation-1';
const FACES=['+X','-X','+Y','-Y','+Z','-Z'];
const TAU=Math.PI*2;
const EPS=0.0001;  // stable strictly rising spill height in priority flood
const SQUARE_AREA=4*Math.PI*R*R;
const dirs=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
const sq=(a)=>a*a;

class MinHeap {
  constructor(){this.h=[]}
  push(key,id){
    const a=this.h,p={key,id};let i=a.length;a.push(p);
    while(i){const j=(i-1)>>1;if(a[j].key<key || (a[j].key===key&&a[j].id<=id))break;a[i]=a[j];i=j}
    a[i]=p;
  }
  pop(){
    const a=this.h,top=a[0],last=a.pop();
    if(a.length){let i=0;while(true){const l=i*2+1,r=l+1;if(l>=a.length)break;
      let j=l;if(r<a.length&&(a[r].key<a[l].key || (a[r].key===a[l].key&&a[r].id<a[l].id)))j=r;
      if(last.key<a[j].key || (last.key===a[j].key&&last.id<=a[j].id))break;
      a[i]=a[j];i=j}
      a[i]=last;
    }return top
  }
  get size(){return this.h.length}
}

/** Unique canonical IDs on cube edges and corners; 8-neighbor face adjacency. */
export function buildHydrologyGraph(divisions=32,heightAt=dir=>terrainSample(dir).heightMeters){
  if(!Number.isInteger(divisions)||divisions<2||divisions>128)throw RangeError('divisions must be 2..128');
  if(typeof heightAt!=='function')throw TypeError('heightAt must be a function');
  const n=divisions,step=2/n,nodes=[],ids=new Map(),faces=new Map();
  const cube=(face,i,j)=>{
    const a=2*i-n,b=2*j-n;
    switch(face){
      case '+X':return [n,b,-a];case '-X':return [-n,b,a];
      case '+Y':return [a,n,-b];case '-Y':return [a,-n,b];
      case '+Z':return [a,b,n];default:return [-a,b,-n];
    }
  };
  for(const face of FACES){
    const tiles=new Uint32Array((n+1)*(n+1));faces.set(face,tiles);
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const q=cube(face,i,j),key=q.join(',');
      let id=ids.get(key);
      if(id===undefined){
        id=nodes.length;ids.set(key,id);
        const direction=faceDirection(face,2*i/n-1,2*j/n-1);
        const elevation=heightAt(direction);
        if(!Number.isFinite(elevation))throw RangeError('Nonfinite terrain elevation');
        nodes.push({id,direction,elevation,aliases:0,areaM2:0,neighbors:[],faceCoordinates:[]});
      }
      tiles[j*(n+1)+i]=id;
      const p=nodes[id];p.aliases++;
      p.faceCoordinates.push({face,i,j});
      // Quadrature: each face's boundary vertices contribute half a cell;
      // aliases sum contributions without double counting the shared seam.
      const u=2*i/n-1,v=2*j/n-1,border=(i===0||i===n?.5:1)*(j===0||j===n?.5:1);
      p.areaM2+=R*R*step*step*border/Math.pow(1+u*u+v*v,1.5);
    }
  }
  const adj=nodes.map(()=>new Set());
  for(const tiles of faces.values())for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const a=tiles[j*(n+1)+i];
    for(const [di,dj] of dirs){
      const x=i+di,z=j+dj;if(x<0||x>n||z<0||z>n)continue;
      const b=tiles[z*(n+1)+x];if(a!==b){adj[a].add(b);adj[b].add(a)}
    }
  }
  for(const p of nodes){p.neighbors=Array.from(adj[p.id]).sort((a,b)=>a-b)}
  return {divisions:n,nodes,nodeCount:nodes.length,nominalCellMeters:R*Math.PI/(2*n),totalAreaM2:nodes.reduce((s,p)=>s+p.areaM2,0)};
}

/** Priority-flood ensures every land cell drains to an ocean outlet.
 * Lake candidate = depression requiring fill to spill level; no local shoreline yet.
 */
export function routeDrainage(graph,{riverMinAreaKm2=28000,lakeMinDepthMeters=30}={}){
  const {nodes}=graph,n=nodes.length;
  if(!Number.isFinite(riverMinAreaKm2)||riverMinAreaKm2<=0||!Number.isFinite(lakeMinDepthMeters)||lakeMinDepthMeters<0)throw RangeError('Invalid drainage parameters');
  const heap=new MinHeap(),visited=new Uint8Array(n),downstream=new Int32Array(n).fill(-1);
  const spill=new Float64Array(n).fill(Infinity),order=[];
  let oceanCount=0;
  for(const p of nodes){
    if(p.elevation<=0){spill[p.id]=0;heap.push(0,p.id);visited[p.id]=1;oceanCount++}
  }
  if(!oceanCount)throw new Error('Drainage requires at least one ocean outlet');
  while(heap.size){
    const {id}=heap.pop(),p=nodes[id];order.push(id);
    for(const j of p.neighbors){
      if(visited[j])continue;visited[j]=1;
      spill[j]=Math.max(nodes[j].elevation,spill[id]+EPS);
      downstream[j]=id;
      heap.push(spill[j],j);
    }
  }
  if(order.length!==n)throw new Error('Cube-Sphere drainage graph is disconnected');
  // Q: upstream contributing surface area (uniform runoff proxy, not discharge).
  const upstreamAreaM2=new Float64Array(nodes.map(p=>p.areaM2));
  for(let i=n-1;i>=0;i--){
    const j=order[i],p=downstream[j];
    if(p>=0)upstreamAreaM2[p]+=upstreamAreaM2[j];
  }
  const riverLimitM2=riverMinAreaKm2*1e6;
  const rivers=[],lakes=[],steepReaches=[];
  let inland=0,flooded=0,minArea=Infinity,maxDrop=0;
  for(const p of nodes){
    const i=p.id,from=p.elevation,receiver=downstream[i];
    if(from>0)inland++;
    const depth=spill[i]-from;
    if(from>0&&depth>lakeMinDepthMeters){
      flooded++;lakes.push({node:i,position:p.direction,elevationMeters:from,spillMeters:spill[i],depthMeters:depth});
    }
    if(from<=0||receiver<0||upstreamAreaM2[i]<riverLimitM2)continue;
    const next=nodes[receiver],distanceM=greatCircleMeters(p.direction,next.direction);
    // Overflow from lakes: use hydraulic head, not an artificially rising
    // spill-height step, and retain a continuous downstream receiver graph.
    const dropM=Math.max(0,from-next.elevation);
    const slope=dropM/Math.max(1,distanceM);
    maxDrop=Math.max(dropM,maxDrop);
    minArea=Math.min(minArea,upstreamAreaM2[i]);
    const e={from:i,to:receiver,fromDirection:p.direction,toDirection:next.direction,
      distanceMeters:distanceM,contributingAreaKm2:upstreamAreaM2[i]/1e6,
      dropMeters:dropM,slope};
    rivers.push(e);
    if(slope>0.015)steepReaches.push(e); // coarse candidate; NOT actual waterfalls
  }
  const origins=Array.from(new Set(rivers.map(e=>e.from))),ends=new Set(rivers.map(e=>e.to));
  const sources=origins.filter(i=>!ends.has(i));
  const areaError=(graph.totalAreaM2-SQUARE_AREA)/SQUARE_AREA;
  return {
    revision:DRAINAGE_REV,seed:EARTH_SEED,divisions:graph.divisions,nodes:n,
    oceanOutlets:oceanCount,inlandNodes:inland,reachCount:rivers.length,
    riverSources:sources.length,riverMinAreaKm2,lakeMinDepthMeters,
    totalAreaM2:graph.totalAreaM2,areaRelativeError:areaError,
    lakes,riverEdges:rivers,steepReachCandidates:steepReaches,
    stats:{floodedCells:flooded,steepReachCandidates:steepReaches.length,maxDropMeters:maxDrop,
      minReachAreaKm2:Number.isFinite(minArea)?minArea/1e6:0},
    downstream,spill,upstreamAreaM2,visitOrder:order
  };
}

export function drainageSummary(model){
  return {revision:model.revision,seed:model.seed,divisions:model.divisions,nodes:model.nodes,
    inlandNodes:model.inlandNodes,oceanOutlets:model.oceanOutlets,
    reaches:model.reachCount,lakeCandidates:model.lakes.length,
    steepCandidates:model.steepReachCandidates.length,
    areaErrorPct:model.areaRelativeError*100,nominalCellKm:R*Math.PI/(2*model.divisions)/1000};
}
export function buildEarthHydrology(divisions=32,settings={}){
  const graph=buildHydrologyGraph(divisions);
  return {graph,drainage:routeDrainage(graph,settings)};
}
