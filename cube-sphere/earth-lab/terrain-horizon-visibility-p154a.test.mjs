import test from 'node:test';
import assert from 'node:assert/strict';
import {HORIZON_CONFIG,terrainVisibilitySettings}
 from './terrain-horizon-visibility-p154a.mjs';
import {selectTiles,chooseSpawn,tileMesh,meshGroundY,createTangentFrame,
 terrainHeight,directionFromTangent} from './earth-model.mjs';
import {cliffTileMetrics,refinedCliffSegments}
 from './cliff-surface-refinement.mjs';
test('HV01: first-person distant landscape is not clipped at 22–38km, Earth radius unaffected',()=>{
 const low=terrainVisibilitySettings(350),mount=terrainVisibilitySettings(2600);
 assert.ok(low.viewRadiusMeters>=68000);
 assert.ok(mount.viewRadiusMeters>=88000);
 assert.ok(mount.viewRadiusMeters<=96000);
 assert.ok(terrainVisibilitySettings(450,{touch:true}).viewRadiusMeters<=64000);
 assert.ok(low.fogDensity>mount.fogDensity);
 assert.equal(low.farPlaneMeters,120000);
 assert.equal(low.physicalRadiusUnchanged,true);
 assert.equal(low.firstPersonFieldOfViewUnchanged,true);
});
test('HV02: 96km streaming shell uses 16km coarse terrain and retains collision tiles',()=>{
 const tiles=selectTiles(0,0,96000);
 assert.ok(tiles.length>20&&tiles.length<1600,tiles.length);
 assert.ok(tiles.some(t=>t.size===16384&&t.distance>45000));
 assert.ok(tiles.some(t=>t.size===64&&t.distance<100));
 assert.ok(tiles.every(t=>t.distance<=96000+1e-6));
 assert.equal(new Set(tiles.map(t=>t.id)).size,tiles.length);
 const two=selectTiles(0,0,18000);
 assert.equal(two.some(t=>t.size===16384),false);
});
test('HV03: horizon tiles sample physical terrain and keep stable power-of-two LOD',()=>{
 const spawn=chooseSpawn(),frame=createTangentFrame(spawn.direction);
 const tile={x:49152,z:0,size:16384,id:'16384:49152:0',distance:48000};
 const heights=(x,z)=>terrainHeight(directionFromTangent(frame,x,z));
 const h=heights(tile.x+tile.size/2,tile.z+tile.size/2);
 const metric=cliffTileMetrics(tile,heights);
 const segments=refinedCliffSegments(tile,h,metric);
 assert.ok([16,32].includes(segments));
 const mesh=tileMesh(frame,tile,segments);
 assert.equal(mesh.vertices.length,3*(segments+1)**2);
 assert.ok(Number.isFinite(meshGroundY(mesh,tile.x+8192,8192)));
 assert.equal(HORIZON_CONFIG.distantTileSizeMeters,16384);
});
test('HV04: invalid streaming radii and altitude are rejected',()=>{
 assert.throws(()=>selectTiles(0,0,110000),RangeError);
 assert.throws(()=>terrainVisibilitySettings(Infinity),TypeError);
});
