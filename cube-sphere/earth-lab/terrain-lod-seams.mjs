/* AFTERFALL P1.3.1 – watertight LOD boundary triangulation.
 * Adjacent tiles of unlike resolution share geodetically sampled boundary
 * positions. This eliminates dark skirts and their exposed vertical walls.
 * Extra vertices are stored AFTER the original collision grid: physics keeps
 * the same regular 64m chunk mesh and does not use these new triangles.
 */
export const TERRAIN_LOD_SEAMS_REV='AF.LOD.SEAMS.P1.3.1';
const EPS=1e-5;
const close=(a,b)=>Math.abs(a-b)<EPS;
const strictlyBetween=(x,lo,hi)=>x>lo+EPS&&x<hi-EPS;
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const bounds=t=>t&&[t.x,t.z,t.size].every(finite)&&t.size>0;
const uniqueSorted=xs=>xs.sort((a,b)=>a-b).filter((v,i,a)=>i===0||!close(v,a[i-1]));
const asStep=(tile,segments)=>tile.size/segments;
/** Power-of-two metre spacing: the coarser edge lattice is always a
 * subset of the finer neighbor's lattice, even across terrain categories.
 * Avoid 12/24 tessellation: thirds generate unmatched T-junctions.
 */
export function terrainLodSegments(tile,elevationMeters){
 if(!bounds(tile)||!finite(elevationMeters))throw TypeError('Invalid LOD segment input');
 if(tile.size>=2048)return elevationMeters>800?32:16;
 if(tile.size>=1024)return 16;
 return 8;
}

/** A plan lists world-local edge positions (meters from tile minimum).
 * Add only vertices that already exist on the finer neighboring tile.
 * Do not oversample unpaired edges: that creates a new T-junction.
 */
export function buildTerrainSeamPlan(tile,segments,tiles,segmentsForTile){
 if(!bounds(tile)||!Number.isInteger(segments)||segments<2||segments>128||
    !Array.isArray(tiles)||typeof segmentsForTile!=='function')
    throw new TypeError('Invalid LOD tile/seam plan parameters');
 const sides={left:[],right:[],bottom:[],top:[]};
 const step=asStep(tile,segments),otherSideAt={
   left:other=>close(other.x+other.size,tile.x),
   right:other=>close(other.x,tile.x+tile.size),
   bottom:other=>close(other.z+other.size,tile.z),
   top:other=>close(other.z,tile.z+tile.size)
 };
 for(const neighbor of tiles){
   if(!bounds(neighbor))throw TypeError('Invalid neighboring tile');
   if(neighbor.id===tile.id||(
     neighbor.x===tile.x&&neighbor.z===tile.z&&neighbor.size===tile.size))continue;
   const parts=segmentsForTile(neighbor);
   if(!Number.isInteger(parts)||parts<2||parts>128)
     throw RangeError('Invalid neighboring LOD segments');
   const neighborStep=asStep(neighbor,parts);
   if(neighborStep>=step-EPS)continue;
   for(const side of Object.keys(sides)){
     if(!otherSideAt[side](neighbor))continue;
     const vertical=side==='left'||side==='right';
     const base=vertical?tile.z:tile.x;
     const start=vertical?neighbor.z:neighbor.x;
     const a=Math.max(base,start),b=Math.min(base+tile.size,start+neighbor.size);
     if(b-a<EPS)continue;
     for(let i=0;i<=parts;i++){
       const t=start+neighborStep*i-base;
       if(strictlyBetween(t,0,tile.size)&&t>=a-base-EPS&&t<=b-base+EPS)
         sides[side].push(t);
     }
   }
 }
 for(const side of Object.keys(sides)){
   // Keep only edge cuts not already on this tile's regular vertex grid.
   sides[side]=uniqueSorted(sides[side]).filter(v=>!close(v/step,Math.round(v/step)));
 }
 const signature=Object.keys(sides).map(side=>
   side+':'+sides[side].map(n=>n.toFixed(6)).join(',')).join('|');
 return {tileId:tile.id??null,segments,sides,signature,
   additionalEdgeSamples:Object.values(sides).reduce((n,a)=>n+a.length,0)};
}

/** Subdivide cells touching unequal-LOD boundaries, without overlapping
 * corner triangles. The center is the midpoint of the original B–C
 * diagonal, so it lies EXACTLY on the original visual collision surface.
 * Only newly added edge vertices are sampled against the physical height.
 */
export function stitchTerrainTileBorders(base,plan,sampleLocalPosition){
 if(!base?.vertices||!base?.indices||!bounds(base.tile)||
    !Number.isInteger(base.segments)||base.segments!==plan?.segments||
    typeof sampleLocalPosition!=='function')
   throw TypeError('Invalid base tile, seam plan or sampler');
 const {tile,segments:n}=base,step=tile.size/n;
 const old=base.vertices,grid=(n+1)*(n+1);
 if(old.length!==grid*3||base.indices.length!==n*n*6)
   throw RangeError('LOD base tile must be a regular 3D grid');
 if(!plan.additionalEdgeSamples)return {...base,
   seamStatistics:{addedEdgeVertices:0,stitchedCells:0}};
 const vertices=Array.from(old),indices=[];
 let edgeVertices=0,stitchedCells=0;
 const xyz=k=>[vertices[3*k],vertices[3*k+1],vertices[3*k+2]];
 const add=(point)=>{
   if(!Array.isArray(point)||point.length!==3||point.some(v=>!finite(v)))
     throw TypeError('Seam sampler produced invalid terrain position');
   const k=vertices.length/3;vertices.push(...point);return k;
 };
 function addExtra(side,t){
   const x=(side==='left')?tile.x:
     (side==='right')?tile.x+tile.size:tile.x+t;
   const z=(side==='bottom')?tile.z:
     (side==='top')?tile.z+tile.size:tile.z+t;
   edgeVertices++;
   return add(sampleLocalPosition(x,z));
 }
 const cuts=(side,cell)=>plan.sides[side].filter(v=>
   strictlyBetween(v,cell*step,(cell+1)*step));
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const A=j*(n+1)+i,B=A+1,C=A+n+1,D=C+1;
   const left=i===0?cuts('left',j):[];
   const right=i===n-1?cuts('right',j):[];
   const bottom=j===0?cuts('bottom',i):[];
   const top=j===n-1?cuts('top',i):[];
   if(!left.length&&!right.length&&!bottom.length&&!top.length){
     indices.push(A,C,B,B,C,D);continue;
   }
   stitchedCells++;
   const pB=xyz(B),pC=xyz(C);
   const center=add(pB.map((v,k)=>(v+pC[k])*.5));
   // Walk clockwise in X/Z: left A→C, top C→D,
   // right D→B, bottom B→A. All triangles then face upward.
   const ring=[A,
     ...left.map(t=>addExtra('left',t)),C,
     ...top.map(t=>addExtra('top',t)),D,
     ...right.slice().reverse().map(t=>addExtra('right',t)),B,
     ...bottom.slice().reverse().map(t=>addExtra('bottom',t)),A];
   for(let k=0;k<ring.length-1;k++)indices.push(center,ring[k],ring[k+1]);
 }
 return {...base,
   vertices:Float64Array.from(vertices),
   indices:Uint32Array.from(indices),
   seamStatistics:{addedEdgeVertices:edgeVertices,stitchedCells}};
}
