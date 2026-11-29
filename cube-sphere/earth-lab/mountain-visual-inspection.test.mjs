import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectHighestSummit,selectHighestSummitView,selectRuggedMountainVista,MOUNTAIN_VISUAL_REV}
  from './mountain-visual-inspection.mjs';
import {terrainSample,terrainHeight,faceCoords,faceDirection,R}
  from './earth-model.mjs';
import {MOUNTAIN_MASSIFS} from './mountain-generator.mjs';

test('MV01: inspect measured 8.8 km summit, never overwrite terrain height',()=>{
 const a=inspectHighestSummit(),b=inspectHighestSummit();
 assert.deepEqual(a,b);
 assert.equal(MOUNTAIN_VISUAL_REV,'AF.MV.P1.3');
 assert.equal(a.mainMassifId,'M0');
 assert.equal(a.referenceMeters,8848.86);
 assert.equal(a.physical,true);
 assert.ok(Math.abs(a.heightMeters-a.referenceMeters)<150,JSON.stringify(a));
 assert.ok(a.heightMeters<9000,'Unexpected clipped terrain plateau');
 assert.equal(a.heightMeters,terrainSample(a.direction).heightMeters);
 assert.equal(a.heightMeters,terrainHeight(a.direction));
 const f=faceCoords(a.direction),d=faceDirection(f.face,f.u,f.v);
 assert.ok(Math.abs(terrainHeight(d)-a.heightMeters)<1e-6);
});
test('MV02: first-person review uses valid geodetic land and actual terrain',()=>{
 const s=inspectHighestSummit(),a=selectHighestSummitView(),b=selectHighestSummitView();
 assert.equal(a.success,true,a.reason);
 assert.deepEqual(a,b);
 assert.ok(a.distanceToSummitMeters>=8500&&a.distanceToSummitMeters<18100);
 assert.ok(a.slope<=.25);
 assert.ok(a.viewpointElevationMeters>0);
 assert.ok(s.heightMeters-a.viewpointElevationMeters>350);
 assert.equal(a.viewpointElevationMeters,terrainSample(a.direction).heightMeters);
 assert.ok(Math.abs(a.pitch)<Math.PI/2);
 assert.ok(Math.abs(a.yaw)<=Math.PI);
 assert.equal(a.hasPhysicalTerrain,true);
 assert.equal(a.actualLineOfSightValidated,false);
 assert.equal(R,6371000);
 assert.equal(MOUNTAIN_MASSIFS.length,6);
});

test('MV03: mountain vista gives visible physical multi-kilometer relief',()=>{
 const a=selectRuggedMountainVista();
 assert.equal(a.success,true,a.reason);
 assert.ok(a.verticalReliefMeters>900,JSON.stringify(a));
 assert.ok(a.distanceToRidgeMeters<28500);
 assert.equal(a.lineOfSightLikely,true,'Vista should not be behind an intervening ridge');
 assert.ok(a.viewpointElevationMeters>700);
 assert.equal(terrainSample(a.direction).heightMeters,a.viewpointElevationMeters);
 assert.equal(terrainSample(a.targetDirection).heightMeters,a.targetElevationMeters);
 assert.equal(a.physicalTerrain,true);
 assert.deepEqual(a,selectRuggedMountainVista());
});
