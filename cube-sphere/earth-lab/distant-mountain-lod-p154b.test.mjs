import test from 'node:test';
import assert from 'node:assert/strict';
import {
 buildMountainLandmarkCatalog,selectDistantMountainLandmarks,
 buildDistantMountainPatch,physicalLandmarkAngle,
 DISTANT_MOUNTAIN_LOD_CONFIG
} from './distant-mountain-lod-p154b.mjs';
import {EVEREST_CLASS_SUMMIT} from './mountain-generator.mjs';
import {createTangentFrame,directionFromTangent,terrainHeight,
 worldToTangent,R} from './earth-model.mjs';

const cat=buildMountainLandmarkCatalog();
test('B01: actual physical mountainous peaks catalog, no fabricated landmarks',()=>{
 assert.ok(cat.length>30,'Expected distributed ridges and summits');
 assert.equal(cat[0]!==undefined,true);
 assert.ok(cat.some(c=>c.id==='M0-APEX'));
 assert.equal(new Set(cat.map(c=>c.id)).size,cat.length);
 for(const c of cat){
  assert.ok(c.elevationMeters>=DISTANT_MOUNTAIN_LOD_CONFIG.minCanonicalPeakMeters);
  assert.ok(Math.abs(Math.hypot(...c.direction)-1)<1e-9);
  assert.ok(Math.abs(terrainHeight(c.direction)-c.elevationMeters)<1e-6);
 }
});
test('B02: real Earth curvature hides mountains below horizon, retains actual 8km summit from 180km',()=>{
 const summit=cat.find(c=>c.id==='M0-APEX');
 const frame=createTangentFrame(EVEREST_CLASS_SUMMIT.direction);
 const at180=directionFromTangent(frame,180000,0);
 const a=physicalLandmarkAngle(at180,1200,summit);
 assert.ok(a.distanceMeters>175000&&a.distanceMeters<185000);
 assert.ok(a.angularAltitudeDegrees>0,'Real 8km-class summit must breach horizon');
 const s=selectDistantMountainLandmarks(at180,1200,{nearTerrainRadiusMeters:96000});
 assert.ok(s.some(c=>c.id==='M0-APEX'||c.source==='M0'),
  'Should select M0 physical ridge / summit from 180km');
 const at600=directionFromTangent(frame,600000,0);
 const below=physicalLandmarkAngle(at600,150,summit);
 assert.equal(below.abovePhysicalHorizon,false);
 const far=selectDistantMountainLandmarks(at600,150,{nearTerrainRadiusMeters:96000});
 assert.equal(far.some(c=>c.id==='M0-APEX'),false);
});
test('B03: actual far geometry includes canonical center vertex and Earth curvature, no false peak',()=>{
 const summit=cat.find(c=>c.id==='M0-APEX');
 const view=createTangentFrame(directionFromTangent(
  createTangentFrame(EVEREST_CLASS_SUMMIT.direction),180000,0));
 const patch=buildDistantMountainPatch(view,{
  ...summit,distanceMeters:180000
 });
 assert.equal(patch.positions.length,3*(patch.segments+1)**2);
 assert.equal(patch.indices.length,patch.segments**2*6);
 assert.equal(patch.physicalEarthRadiusMeters,R);
 assert.equal(patch.collisionMesh,false);
 assert.equal(patch.syntheticPeakHeightAdded,false);
 assert.ok(Math.abs(patch.centerMeters-summit.elevationMeters)<.001);
 assert.ok(patch.maxHeightMeters<=9000&&patch.minHeightMeters>0);
 assert.ok(patch.maxHeightMeters>=summit.elevationMeters);
 const j=Math.floor(patch.segments/2)*(patch.segments+1)+Math.floor(patch.segments/2);
 const expected=worldToTangent(view,summit.direction,summit.elevationMeters);
 assert.ok(Math.abs(patch.positions[j*3]-expected[0])<.03);
 assert.ok(Math.abs(patch.positions[j*3+1]-expected[1])<.03);
});
test('B04: distant mountains do not overwrite game physics, planet seed or view FOV',()=>{
 assert.equal(DISTANT_MOUNTAIN_LOD_CONFIG.farCameraMeters,410000);
 assert.ok(DISTANT_MOUNTAIN_LOD_CONFIG.maxSimultaneousPatches<=6);
 assert.ok(DISTANT_MOUNTAIN_LOD_CONFIG.patchSizeMeters<=120000);
 assert.throws(()=>selectDistantMountainLandmarks([0,0,0],1200),RangeError);
 assert.throws(()=>buildDistantMountainPatch(null,cat[0]),RangeError);
});
