/* AFTERFALL A.3.9.1.3.4.3.3 – multi-region hydrology coupling.
 *
 * Bounded prototype of ONE shared tangent-plane drainage domain split into
 * adjacent regions. Exact shared seam vertices and conservation are tested.
 * One low-resolution global Cube-Sphere receiver supplies a directional
 * boundary hint, NOT an authoritative local river course or discharge.
 *
 * This does not claim planet-wide flux continuity, river meshes, actual
 * lake water levels, terrain incision, or authoritative construction water.
 */
import {
  EARTH_SEED, chooseSpawn, createTangentFrame, faceCoords,
  directionFromTangent, terrainHeight, greatCircleMeters
} from './earth-model.mjs';
import {groupLakeBasins,buildRiverChains,buildHydraulicProfiles} from './hydrology-model.mjs';

export const COUPLING_REV='A.3.9.1.3.4.3.3';
const DELTA=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
const EPS=1e-4;
const M2_PER_KM2=1e6;

class MinHeap{
  constructor(){this.data=[]}
  push(level,id){
    const a=this.data;let i=a.length;a.push(null);
    while(i){
      const j=(i-1)>>1,p=a[j];
      if(p.level<level||(p.level===level&&p.id<=id))break;
      a[i]=p;i=j;
    }
    a[i]={level,id};
  }
  pop(){
    const a=this.data,first=a[0],last=a.pop();
    if(a.length){
      let i=0;
      while(true){
        const l=2*i+1,r=l+1;if(l>=a.length)break;
        let j=l;
        if(r<a.length&&(a[r].level<a[l].level||
          (a[r].level===a[l].level&&a[r].id<a[l].id)))j=r;
        const p=a[j];
        if(last.level<p.level||(last.level===p.level&&last.id<=p.id))break;
        a[i]=p;i=j;
      }
      a[i]=last;
    }
    return first;
  }
  get size(){return this.data.length}
}
function normalized(direction){
  if(!Array.isArray(direction)||direction.length!==3||
     direction.some(v=>!Number.isFinite(v)))throw RangeError('Invalid 3D anchor');
  const n=Math.hypot(...direction);
  if(n<1e-10)throw RangeError('Invalid zero anchor');
  return direction.map(v=>v/n);
}
function finitePositive(v,name){
  if(!Number.isFinite(v)||v<=0)throw RangeError('Invalid '+name);
  return v;
}
function validInt(v,name,min,max){
  if(!Number.isInteger(v)||v<min||v>max)throw RangeError('Invalid '+name);
  return v;
}

/** Follow the existing coarse Cube-Sphere receiver chain to its final
 * ocean outlet. This is a basin TOPOLOGY reference, not a physical flux.
 * A local region may be much smaller than a single global graph cell.
 */
export function traceGlobalCatchment(graph,drainage,sourceId){
  if(!graph?.nodes||!drainage?.downstream||!drainage?.riverEdges)
    throw TypeError('Global drainage graph required');
  if(!Number.isInteger(sourceId)||sourceId<0||sourceId>=graph.nodes.length)
    throw RangeError('Invalid global source');
  const visible=new Set(drainage.riverEdges.map(e=>e.from));
  const seen=new Set(),path=[];
  let id=sourceId,firstMappedRiverNode=null;
  while(id>=0){
    if(seen.has(id))throw Error('Cycle in global receiver graph');
    seen.add(id);path.push(id);
    if(firstMappedRiverNode===null&&visible.has(id))firstMappedRiverNode=id;
    if(path.length>graph.nodes.length)throw Error('Invalid global receiver chain');
    const next=drainage.downstream[id];
    if(next<0)break;
    if(next>=graph.nodes.length)throw RangeError('Global receiver out of range');
    id=next;
  }
  const outlet=graph.nodes[id];
  if(outlet.elevation>0)throw Error('Global receiver does not reach sea');
  return {
    basinId:'GCB:'+EARTH_SEED+':'+id,
    sourceNode:sourceId,oceanOutletNode:id,
    coarseRouteNodes:path.length,firstMappedRiverNode,
    resolution:'continental graph only'
  };
}

/** All adjacent regions use ONE shared parent tangent frame and world grid.
 * Therefore their overlapping seam vertices refer to identical node IDs,
 * elevations, and ECEF directions rather than similar floating values.
 */
export function buildCoupledRegionalHydrology(globalModel,{
  anchorDirection=chooseSpawn().direction,
  regionsPerSide=2,
  regionSizeMeters=8000,
  cellMeters=500,
  minStreamLandCells=10,
  minStreamCatchmentKm2=2.5,
  tributaryCells=28,
  mainstemCells=95,
  lakeMinDepthMeters=2,
  outletPolicy='global-guided',
  routingMode='priority-tree',
  minValleyDepthMeters=0,
  valleyHalfWidthCells=3,
  heightAt=(dir)=>terrainHeight(dir),
  exteriorInletNodeIds=[]
}={}){
  if(!globalModel?.graph?.nodes||!globalModel?.drainage?.downstream)
    throw TypeError('Calibrated global watershed graph is required');
  const {graph,drainage}=globalModel;
  if(!drainage.calibrated)throw TypeError('Expected calibrated global watershed');
  validInt(regionsPerSide,'regionsPerSide',2,4);
  finitePositive(regionSizeMeters,'regionSizeMeters');
  finitePositive(cellMeters,'cellMeters');
  finitePositive(minStreamCatchmentKm2,'minStreamCatchmentKm2');
  if(!Number.isFinite(lakeMinDepthMeters)||lakeMinDepthMeters<0)
    throw RangeError('Invalid lakeMinDepthMeters');
  validInt(minStreamLandCells,'minStreamLandCells',2,100000);
  validInt(tributaryCells,'tributaryCells',minStreamLandCells+1,100000);
  validInt(mainstemCells,'mainstemCells',tributaryCells+1,100000);
  if(!['global-guided','topography-first','open-boundary'].includes(outletPolicy))
    throw RangeError('Invalid outletPolicy');
  if(!['priority-tree','steepest-filled'].includes(routingMode))
    throw RangeError('Invalid routingMode');
  if(!Number.isFinite(minValleyDepthMeters)||minValleyDepthMeters<0||minValleyDepthMeters>100)
    throw RangeError('Invalid minValleyDepthMeters');
  validInt(valleyHalfWidthCells,'valleyHalfWidthCells',1,8);
  if(typeof heightAt!=='function')throw TypeError('heightAt must be a function');
  if(!Array.isArray(exteriorInletNodeIds)||exteriorInletNodeIds.length>512||
      exteriorInletNodeIds.some(id=>!Number.isInteger(id)))
    throw TypeError('Invalid exterior hydrological inlet IDs');
  const cellsPerRegion=regionSizeMeters/cellMeters;
  if(!Number.isInteger(cellsPerRegion)||cellsPerRegion<4||cellsPerRegion>64||
     cellsPerRegion*regionsPerSide>128)
    throw RangeError('Region cells must be an integer 4..64, full grid <=128');
  const anchor=normalized(anchorDirection),frame=createTangentFrame(anchor);
  const span=regionSizeMeters*regionsPerSide,half=span/2;
  const divisions=cellsPerRegion*regionsPerSide,side=divisions+1,count=side*side;
  const nodes=[],adjacency=[];
  const inletNodeSet=new Set(exteriorInletNodeIds);
  for(let row=0;row<side;row++)for(let col=0;col<side;col++){
    const id=row*side+col,x=col*cellMeters-half,z=row*cellMeters-half;
    const direction=directionFromTangent(frame,x,z);
    const elevation=heightAt(direction,x,z);
    if(!Number.isFinite(elevation))throw RangeError('Nonfinite coupled terrain elevation');
    const boundary=col===0||row===0||col===divisions||row===divisions;
    // The raster samples GRID VERTICES. Half/quarter quadrature weights
    // on the exterior avoid counting a 16×16 km cluster as 17×17 cells.
    const vertexWeight=(col===0||col===divisions?.5:1)*
      (row===0||row===divisions?.5:1);
    nodes.push({id,direction,elevation,areaM2:cellMeters**2*vertexWeight,
      local:{x,z},col,row,boundary,
      neighbors:[]});
  }
  for(const id of inletNodeSet)if(id<0||id>=count||!nodes[id].boundary||
      nodes[id].elevation<=0)
    throw RangeError('H.5.2 inlet must be a unique dry-land perimeter node');
  for(const n of nodes){
    for(const [dc,dr] of DELTA){
      const col=n.col+dc,row=n.row+dr;
      if(col<0||row<0||col>divisions||row>divisions)continue;
      n.neighbors.push(row*side+col);
    }
    n.neighbors.sort((a,b)=>a-b);
  }

  // Find nearby continental receiver; its direction is a *hint* for which
  // exterior cluster edge is open. 313 km samples cannot specify an 8 km river.
  let nearest=-1,best=-Infinity;
  for(const g of graph.nodes){
    const dot=anchor[0]*g.direction[0]+anchor[1]*g.direction[1]+anchor[2]*g.direction[2];
    if(dot>best){best=dot;nearest=g.id}
  }
  const globalCatchment=traceGlobalCatchment(graph,drainage,nearest);
  const next=drainage.downstream[nearest];
  const nextDirection=next>=0?graph.nodes[next].direction:null;
  const e=nextDirection?nextDirection.reduce((s,v,i)=>s+v*frame.east[i],0):0;
  const n=nextDirection?nextDirection.reduce((s,v,i)=>s+v*frame.north[i],0):0;
  // Fallback to minimum land-boundary elevation if nearest global node is ocean.
  const guided=nextDirection!==null&&Math.hypot(e,n)>1e-8;
  const preferredSide=guided?(Math.abs(e)>=Math.abs(n)?
    (e>=0?'east':'west'):(n>=0?'north':'south')):null;
  const sideCells={
    north:nodes.filter(p=>p.row===divisions),
    south:nodes.filter(p=>p.row===0),
    east:nodes.filter(p=>p.col===divisions),
    west:nodes.filter(p=>p.col===0)
  };
  function minElevation(list){return Math.min(...list.map(p=>p.elevation))}
  const localLowestBoundarySide=Object.keys(sideCells)
    .sort((a,b)=>minElevation(sideCells[a])-minElevation(sideCells[b])||a.localeCompare(b))[0];
  // A continental receiver sampled 313km away must not force an 8km patch
  // to drain uphill against its own topographic boundary. Preserve the
  // legacy guided policy for regression comparisons; I2 opts into local data.
  const outletSide=outletPolicy!=='global-guided'?
    localLowestBoundarySide:(preferredSide??localLowestBoundarySide);

  // At most three well-separated exterior ports on the preferred side.
  // All other edge cells, including the INTERNAL region seams, are routed
  // to these outlets rather than incorrectly ending their own river.
  const sorted=[...sideCells[outletSide]].sort((a,b)=>a.elevation-b.elevation||a.id-b.id);
  const ports=[];
  for(const p of sorted){
    if(ports.every(other=>Math.abs(p.col-other.col)+Math.abs(p.row-other.row)>=
      Math.max(2,Math.floor(divisions/6))))ports.push(p);
    if(ports.length>=3)break;
  }
  // I3: a local raster has no authoritative external river inlets. Treat
  // ALL of its exterior as an OPEN boundary, not a constructed three-port
  // river guide pinned to the right or bottom edge of the screenshot.
  // This exposes unconstrained runoff instead of inventing channels at corners.
  if(outletPolicy==='open-boundary'){
    ports.length=0;
    for(const node of nodes)if(node.boundary&&!inletNodeSet.has(node.id))ports.push(node);
  }
  if(!ports.length)throw Error('No external outlet port');
  const spill=new Float64Array(count).fill(Infinity),
    downstream=new Int32Array(count).fill(-1),
    visited=new Uint8Array(count),order=[],heap=new MinHeap();
  const seedIds=new Set(ports.map(p=>p.id));
  for(const node of nodes)if(node.elevation<=0)seedIds.add(node.id);
  for(const id of inletNodeSet)seedIds.delete(id);
  for(const id of [...seedIds].sort((a,b)=>a-b)){
    visited[id]=1;
    spill[id]=nodes[id].elevation<=0?0:nodes[id].elevation;
    heap.push(spill[id],id);
  }
  while(heap.size){
    const {id}=heap.pop();
    order.push(id);
    for(const child of nodes[id].neighbors){
      if(visited[child])continue;
      // A declared incoming gate must receive its downstream pointer from
      // the interior, not immediately flow sideways along an open edge.
      if(inletNodeSet.has(child)&&nodes[id].boundary)continue;
      visited[child]=1;
      spill[child]=Math.max(nodes[child].elevation,spill[id]+EPS);
      downstream[child]=id;
      heap.push(spill[child],child);
    }
  }
  if(order.length!==count)throw Error('Coupled regional graph disconnected');
  for(const id of inletNodeSet)if(downstream[id]<0||nodes[downstream[id]].boundary)
    throw Error('Inlet must feed the interior receiver graph');
  if(routingMode==='steepest-filled'){
    // Priority flood only computes the depression-filled spill surface.
    // Route each interior sample by maximum descending *slope* (distance
    // adjusted D8). The earlier priority-tree parent is an acyclic fallback
    // in synthetic flats and pits. Do not trace rivers along the boundaries.
    const priorityParent=downstream.slice();
    for(const v of nodes){
      if(seedIds.has(v.id))continue;
      let best=-1,bestSlope=-Infinity;
      for(const candidate of v.neighbors){
        if(inletNodeSet.has(v.id)&&nodes[candidate].boundary)continue;
        const drop=spill[v.id]-spill[candidate];
        if(drop<=0)continue; // strict potential => zero directed cycles
        const a=nodes[candidate];
        const distance=cellMeters*Math.hypot(v.col-a.col,v.row-a.row);
        const slope=drop/distance;
        if(slope>bestSlope+1e-12||
           (Math.abs(slope-bestSlope)<=1e-12&&(best<0||candidate<best))){
          best=candidate;bestSlope=slope;
        }
      }
      downstream[v.id]=best>=0?best:priorityParent[v.id];
      if(downstream[v.id]<0||spill[downstream[v.id]]>=spill[v.id])
        throw Error('Steepest receiver must descend filled topography');
    }
    // Accumulation must be topologically ordered after replacing the parents.
    order.sort((a,b)=>spill[a]-spill[b]||a-b);
  }
  const landCells=new Uint32Array(count),landAreaM2=new Float64Array(count);
  for(const v of nodes){
    if(v.elevation>0){landCells[v.id]=1;landAreaM2[v.id]=v.areaM2}
  }
  for(let k=order.length-1;k>=0;k--){
    const id=order[k],receiver=downstream[id];
    if(receiver>=0){landCells[receiver]+=landCells[id];landAreaM2[receiver]+=landAreaM2[id]}
  }
  const dryAreaM2=nodes.reduce((sum,p)=>sum+(p.elevation>0?p.areaM2:0),0);
  const terminalIds=order.filter(id=>downstream[id]<0);
  const terminalAreaM2=terminalIds.reduce((sum,id)=>sum+landAreaM2[id],0);
  const relativeMassError=dryAreaM2?Math.abs(dryAreaM2-terminalAreaM2)/dryAreaM2:0;
  if(relativeMassError>1e-11)throw Error('Coupled runoff conservation failure');

  const riverEdges=[],classes={minor:0,tributary:0,mainstem:0};
  let rawStreamCandidates=0,valleyRejectedCandidates=0;
  // Channel selection is deliberately separate from the mass-conserving
  // receiver tree. A line of large raster-contributing area alone does
  // not establish that a channel occupies a real convergent valley.
  function hasTransverseValley(v,receiver){
    if(minValleyDepthMeters===0)return true;
    const dr=receiver.row-v.row,dc=receiver.col-v.col;
    const leftCol=v.col-dr*valleyHalfWidthCells,
      leftRow=v.row+dc*valleyHalfWidthCells;
    const rightCol=v.col+dr*valleyHalfWidthCells,
      rightRow=v.row-dc*valleyHalfWidthCells;
    if([leftCol,leftRow,rightCol,rightRow].some(n=>n<0||n>divisions))return false;
    const left=nodes[leftRow*side+leftCol].elevation,
      right=nodes[rightRow*side+rightCol].elevation;
    return Math.min(left,right)-v.elevation>=minValleyDepthMeters;
  }
  const lakeCandidates=[];
  let maxLakeDepth=0;
  let crossRegionReaches=0,internalSeamTerminals=0;
  const ownership=(p)=>({
    x:Math.min(regionsPerSide-1,Math.floor(p.col/cellsPerRegion)),
    z:Math.min(regionsPerSide-1,Math.floor(p.row/cellsPerRegion))
  });
  const cube=faceCoords(anchor);
  const clusterId='RCG:'+EARTH_SEED+':'+cube.face+':'+
    Math.round(cube.u*1e8)+':'+Math.round(cube.v*1e8)+
    ':'+regionSizeMeters+':'+cellMeters+':'+regionsPerSide;
  const regionKey=({x,z})=>clusterId+':'+x+':'+z;
  for(const v of nodes){
    const id=v.id,receiver=downstream[id];
    if(receiver<0&&!v.boundary&&v.elevation>0)internalSeamTerminals++;
    const depth=Math.max(0,spill[id]-v.elevation);
    if(v.elevation>0&&depth>lakeMinDepthMeters){
      lakeCandidates.push({node:id,position:v.direction,elevationMeters:v.elevation,
        spillMeters:spill[id],depthMeters:depth});
      maxLakeDepth=Math.max(maxLakeDepth,depth);
    }
    if(v.elevation<=0||receiver<0||landCells[id]<minStreamLandCells||
       landAreaM2[id]<minStreamCatchmentKm2*M2_PER_KM2)continue;
    rawStreamCandidates++;
    const target=nodes[receiver];
    if(!hasTransverseValley(v,target)){valleyRejectedCandidates++;continue;}
    const distanceMeters=greatCircleMeters(v.direction,target.direction);
    const riverClass=landCells[id]>=mainstemCells?'mainstem':
      landCells[id]>=tributaryCells?'tributary':'minor';
    const fromRegion=regionKey(ownership(v)),toRegion=regionKey(ownership(target));
    const crosses=fromRegion!==toRegion;
    if(crosses)crossRegionReaches++;
    classes[riverClass]++;
    riverEdges.push({from:id,to:receiver,
      fromDirection:v.direction,toDirection:target.direction,
      fromLocal:v.local,toLocal:target.local,
      fromRegion,toRegion,crossesRegion:crosses,
      globalCatchmentCandidateId:globalCatchment.basinId,
      riverClass,upstreamLandCells:landCells[id],
      contributingAreaKm2:landAreaM2[id]/M2_PER_KM2,
      waterHeadMeters:spill[id],receiverWaterHeadMeters:spill[receiver],
      bedMeters:v.elevation,receiverBedMeters:target.elevation,
      dropMeters:Math.max(0,spill[id]-spill[receiver]),
      distanceMeters,slope:Math.max(0,spill[id]-spill[receiver])/distanceMeters});
  }

  const model={nodes:count,downstream,spill,visitOrder:order,
    riverEdges,reachCount:riverEdges.length,lakes:lakeCandidates};
  const waterGraph={nodes};
  const basins=groupLakeBasins(waterGraph,model);
  const riverChains=buildRiverChains(waterGraph,model);
  model.riverChains=riverChains;
  const hydraulicProfiles=buildHydraulicProfiles(waterGraph,model);
  const inletByBasin=new Map();
  for(const basin of basins){
    const members=new Set(basin.cellIds);
    const inlets=[];
    for(const v of nodes)if(!members.has(v.id)&&
       downstream[v.id]>=0&&members.has(downstream[v.id]))
      inlets.push({from:v.id,to:downstream[v.id],
        selectedRiver:riverEdges.some(e=>e.from===v.id)});
    inletByBasin.set(basin.id,inlets.sort((a,b)=>a.from-b.from));
  }
  const lakeBasins=basins.map(b=>({
    ...b,inlets:inletByBasin.get(b.id),
    validatedShoreline:false,validatedWaterLevel:false
  }));

  const patches=[];
  for(let rz=0;rz<regionsPerSide;rz++)for(let rx=0;rx<regionsPerSide;rx++){
    const left=rx*cellsPerRegion,bottom=rz*cellsPerRegion;
    const nodeIds=[];
    for(let row=bottom;row<=bottom+cellsPerRegion;row++)
      for(let col=left;col<=left+cellsPerRegion;col++)
        nodeIds.push(row*side+col);
    patches.push({
      id:regionKey({x:rx,z:rz}),x:rx,z:rz,
      globalCatchmentCandidateId:globalCatchment.basinId,
      cellCount:cellsPerRegion**2,nodeIds,
      leftBorder:nodeIds.filter(id=>nodes[id].col===left),
      rightBorder:nodeIds.filter(id=>nodes[id].col===left+cellsPerRegion),
      bottomBorder:nodeIds.filter(id=>nodes[id].row===bottom),
      topBorder:nodeIds.filter(id=>nodes[id].row===bottom+cellsPerRegion)
    });
  }

  const summary={
    revision:COUPLING_REV,seed:EARTH_SEED,
    clusterId,
    globalParentNode:nearest,globalParentReceiver:next,
    globalCatchment,
    globalParentGridKm:graph.nominalCellMeters/1000,
    globalOutletGuidance:preferredSide,
    localLowestBoundarySide,outletSide,outletPolicy,routingMode,
    openBoundaryOutlets:outletPolicy==='open-boundary',
    boundaryCondition:outletPolicy==='open-boundary'?
      'every exterior sample open; external inflows unknown':
      'three constrained outlets; external inflows unknown',
    globalGuidanceIsAdvisory:true,
    regionsPerSide,regions:patches.length,
    regionSizeMeters,cellMeters,sharedGridNodes:count,
    totalLandNodes:nodes.filter(v=>v.elevation>0).length,
    dryAreaKm2:dryAreaM2/M2_PER_KM2,
    mappedRiverReaches:riverEdges.length,
    rawStreamCandidates,valleyRejectedCandidates,
    minValleyDepthMeters,valleyHalfWidthCells,
    riverChains:riverChains.length,
    riverClasses:classes,
    crossRegionReaches,internalSeamTerminals,
    exteriorPorts:ports.length,
    externalInletGates:inletNodeSet.size,
    constrainedHydrologicalInlets:inletNodeSet.size>0,
    exteriorTerminals:terminalIds.filter(id=>nodes[id].boundary).length,
    oceanTerminals:terminalIds.filter(id=>nodes[id].elevation<=0).length,
    lakeBasins:lakeBasins.length,lakeCandidateCells:lakeCandidates.length,
    maxImpliedLakeDepthMeters:maxLakeDepth,
    catchmentMassRelativeError:relativeMassError,
    boundariesMatchedWithinCluster:true,
    adjacentClustersMatched:false,
    regionalRiverbedMeshes:false,
    globalFluxMagnitudesKnown:false,
    status:'pilot coupled cluster; global direction advisory; no authoritative water meshes'
  };
  return {summary,anchor,frame,nodes,patches,spill,downstream,
    visitOrder:order,riverEdges,riverChains,hydraulicProfiles,
    landCells,landAreaM2,terminalIds,
    ports:ports.map(p=>p.id),externalInletNodes:[...inletNodeSet].sort((a,b)=>a-b),lakeBasins};
}

export function summarizeCoupling(model){
  if(!model?.summary)throw TypeError('Coupled regional model required');
  return model.summary;
}
