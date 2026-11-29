import test from 'node:test';
import assert from 'node:assert/strict';
import {TERRAIN_LOD_SEAMS_REV,terrainLodSegments,
  buildTerrainSeamPlan,stitchTerrainTileBorders} from './terrain-lod-seams.mjs';
import {createTangentFrame,directionAt,tangentPosition,tileMesh,
  meshGroundY} from './earth-model.mjs';

const height=(x,z)=>300+120*Math.sin(x/31)+80*Math.sin(z/17)+.21*x*z/128;
const loc=(x,z)=>[x,height(x,z),z];
function synthetic(tile,segments){
 const vertices=[];
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
   vertices.push(...loc(tile.x+tile.size*i/segments,tile.z+tile.size*j/segments));
 }
 const indices=[];
 for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
   const a=j*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;
   indices.push(a,c,b,b,c,d);
 }
 return {tile,segments,vertices:Float64Array.from(vertices),
   indices:Uint32Array.from(indices)};
}
const coarse={id:'c',x:0,z:0,size:128};
const fine1={id:'f1',x:128,z:0,size:64};
const fine2={id:'f2',x:128,z:64,size:64};
const fineSegments=()=>8;
function rightBoundary(mesh,x){
 const out=[];
 for(let k=0;k<mesh.vertices.length/3;k++){
   if(Math.abs(mesh.vertices[k*3]-x)<1e-9)
     out.push({z:mesh.vertices[3*k+2],h:mesh.vertices[3*k+1]});
 }
 return out.sort((a,b)=>a.z-b.z);
}
test('LS01: pairwise neighboring power-of-two tile grids have shared lattice',()=>{
 assert.equal(TERRAIN_LOD_SEAMS_REV,'AF.LOD.SEAMS.P1.3.1');
 for(const size of [8192,4096,2048,1024,512,256,128,64]){
   for(const high of [0,1]){
     const c=terrainLodSegments({x:0,z:0,size},high?1200:100);
     const child=terrainLodSegments({x:size,z:0,size:size/2},high?100:1200);
     const coarseStep=size/c,fineStep=size/2/child;
     const ratio=Math.max(coarseStep,fineStep)/Math.min(coarseStep,fineStep);
     assert.ok(Number.isInteger(ratio)||Math.abs(ratio-Math.round(ratio))<1e-8,
       'Non-nested tile grids at '+size);
   }
 }
});
test('LS02: mixed LOD right boundary is stitched to both finer tiles',()=>{
 const leaves=[coarse,fine1,fine2],parts=t=>t===coarse?4:8;
 const plan=buildTerrainSeamPlan(coarse,4,leaves,parts);
 assert.equal(plan.additionalEdgeSamples,12);
 assert.equal(plan.sides.right.length,12);
 assert.deepEqual(Object.values(plan.sides).map(v=>v.length),[0,12,0,0]);
 const base=synthetic(coarse,4),mesh=stitchTerrainTileBorders(base,plan,loc);
 assert.equal(mesh.seamStatistics.addedEdgeVertices,12);
 assert.equal(mesh.seamStatistics.stitchedCells,4);
 assert.equal(mesh.indices.length/3,base.indices.length/3+20);
 assert.equal(mesh.vertices.slice(0,base.vertices.length).length,base.vertices.length);
 assert.deepEqual(Array.from(mesh.vertices.slice(0,base.vertices.length)),Array.from(base.vertices),
   'LOD stitching must not mutate the collision grid');
 const fine=[...rightBoundary(synthetic(fine1,8),128),
   ...rightBoundary(synthetic(fine2,8),128)];
 const coarseBorder=rightBoundary(mesh,128);
 for(const f of fine){
   const p=coarseBorder.find(c=>Math.abs(c.z-f.z)<1e-8);
   assert.ok(p,'Missing shared LOD boundary at '+f.z);
   assert.ok(Math.abs(p.h-f.h)<1e-9,'Mismatched seam vertex height at '+f.z);
 }
 assert.ok(mesh.seamStatistics.addedEdgeVertices>0);
});
test('LS03: stitched boundary cells have upward nonzero triangle winding',()=>{
 const parts=t=>t.id==='c'?4:8;
 const mesh=stitchTerrainTileBorders(synthetic(coarse,4),
   buildTerrainSeamPlan(coarse,4,[coarse,fine1,fine2],parts),loc);
 for(let k=0;k<mesh.indices.length;k+=3){
   const [a,b,c]=Array.from(mesh.indices.slice(k,k+3),i=>
     [mesh.vertices[3*i],mesh.vertices[3*i+2]]);
   const area=(b[0]-a[0])*(c[1]-a[1])-
     (b[1]-a[1])*(c[0]-a[0]);
   assert.ok(area<0,'Inverted or degenerate triangle at '+k+': '+area);
 }
});
test('LS04: same-resolution neighbors create no skirts or hidden geometry',()=>{
 const next={id:'same',x:128,z:0,size:128};
 const plan=buildTerrainSeamPlan(coarse,8,[coarse,next],()=>8);
 const base=synthetic(coarse,8),mesh=stitchTerrainTileBorders(base,plan,loc);
 assert.equal(plan.additionalEdgeSamples,0);
 assert.equal(mesh.seamStatistics.stitchedCells,0);
 assert.equal(mesh.indices.length,base.indices.length);
 assert.equal(mesh.vertices.length,base.vertices.length);
});
test('LS05: local seam can be regenerated when neighbor LOD changes',()=>{
 const same=buildTerrainSeamPlan(coarse,4,[coarse],()=>4);
 const mixed=buildTerrainSeamPlan(coarse,4,[coarse,fine1,fine2],
   t=>t.id==='c'?4:8);
 assert.notEqual(same.signature,mixed.signature);
 assert.equal(same.additionalEdgeSamples,0);
 assert.ok(mixed.additionalEdgeSamples>0);
});
test('LS06: real Cube-Sphere mountain mesh keeps the same collision sample',()=>{
 const frame=createTangentFrame(directionAt(28,17)),tile={id:'64m',size:64,x:-32,z:-32};
 const base=tileMesh(frame,tile,8);
 const plan=buildTerrainSeamPlan(tile,8,[tile],()=>8);
 const changed=stitchTerrainTileBorders(base,plan,(x,z)=>tangentPosition(frame,x,z));
 assert.equal(changed.seamStatistics.addedEdgeVertices,0);
 assert.ok(Math.abs(meshGroundY(changed,0,0)-meshGroundY(base,0,0))<1e-9);
});
test('LS07: corner refinement creates one manifold boundary ring, no inverted faces',()=>{
 const south={id:'south',x:0,z:-64,size:64};
 const west={id:'west',x:-64,z:0,size:64};
 const plan=buildTerrainSeamPlan(coarse,4,[coarse,south,west],t=>t.id==='c'?4:8);
 assert.ok(plan.sides.left.length>0&&plan.sides.bottom.length>0);
 const mesh=stitchTerrainTileBorders(synthetic(coarse,4),plan,loc);
 assert.ok(mesh.seamStatistics.stitchedCells>0);
 for(let k=0;k<mesh.indices.length;k+=3){
   const [a,b,c]=Array.from(mesh.indices.slice(k,k+3),i=>[mesh.vertices[3*i],mesh.vertices[3*i+2]]);
   const signed=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   assert.ok(signed<-1e-6,'Bad corner triangulation '+signed);
 }
});
