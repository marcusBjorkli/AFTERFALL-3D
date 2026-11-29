import test from 'node:test';import assert from 'node:assert/strict';
import {FIRST_PERSON_CAMERA_REV,DEFAULT_VERTICAL_FOV_DEGREES,
 firstPersonVerticalFov,horizontalFieldOfViewDegrees,firstPersonCameraMetrics}
 from './first-person-camera.mjs';
test('FP01: natural monitor framing replaces 75-degree exaggerated vertical perspective',()=>{
 assert.equal(DEFAULT_VERTICAL_FOV_DEGREES,55);
 const a=firstPersonCameraMetrics();
 assert.equal(a.verticalDegrees,55);
 assert.equal(a.projection,'rectilinear');
 assert.equal(a.revision,FIRST_PERSON_CAMERA_REV);
 assert.ok(a.horizontalDegrees>85&&a.horizontalDegrees<87);
 assert.ok(a.horizontalDegrees<2*Math.atan(Math.tan(75*Math.PI/360)*16/9)*180/Math.PI);
});
test('FP02: aspect changes without hardcoded 16:9 or altering planet physics',()=>{
 const landscape=firstPersonCameraMetrics(55,21/9),portrait=firstPersonCameraMetrics(55,9/16);
 assert.equal(landscape.verticalDegrees,portrait.verticalDegrees);
 assert.ok(landscape.horizontalDegrees>portrait.horizontalDegrees);
 assert.ok(portrait.horizontalDegrees>0);
});
test('FP03: adjustable FOV has safe nonfisheye range',()=>{
 assert.equal(firstPersonVerticalFov(20),45);
 assert.equal(firstPersonVerticalFov(90),68);
 assert.equal(firstPersonVerticalFov(60),60);
 assert.throws(()=>firstPersonVerticalFov(NaN),RangeError);
 assert.throws(()=>horizontalFieldOfViewDegrees(55,0),RangeError);
});
