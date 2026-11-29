import test from 'node:test';
import assert from 'node:assert/strict';
import {directionAt,terrainSample,chooseSpawn} from './earth-model.mjs';
import {globeCoordinates,normalizeGlobeDirection,pickGlobeTravelDestination,
  clickVsDrag} from './globe-travel.mjs';
test('GT01: global unit directions resolve latitude/longitude without changing radius',()=>{
 const v=directionAt(65,30);
 const p=globeCoordinates(v);
 assert.ok(Math.abs(p.latitudeDegrees-65)<1e-10);
 assert.ok(Math.abs(p.longitudeDegrees-30)<1e-10);
 const n=normalizeGlobeDirection([3,4,0]);
 assert.ok(Math.abs(Math.hypot(...n)-1)<1e-10);
});
test('GT02: native procedural land is a valid destination with real altitude',()=>{
 const spawn=chooseSpawn();
 const p=pickGlobeTravelDestination(spawn.direction,terrainSample);
 assert.equal(p.valid,true);assert.equal(p.land,true);
 assert.ok(p.elevationMeters>0);
 assert.ok(Math.abs(Math.hypot(...p.direction)-1)<1e-10);
});
test('GT03: water cannot become a valid ground teleport',()=>{
 const ocean=[directionAt(0,0),directionAt(-80,180),directionAt(40,-140)]
   .find(d=>!terrainSample(d).land);
 assert.ok(ocean,'Ocean sampling must locate a non-land globe point');
 const p=pickGlobeTravelDestination(ocean,terrainSample);
 assert.equal(p.valid,false);assert.equal(p.land,false);
 assert.match(p.reason,/Havområde/);
});
test('GT04: click and drag remain separate; accidental rotation cannot fast travel',()=>{
 assert.equal(clickVsDrag([10,10],[15,10]),true);
 assert.equal(clickVsDrag([10,10],[30,10]),false);
 assert.equal(clickVsDrag([10,10],[10,10]),true);
});
test('GT05: unknown / malformed coordinates and elevations are rejected',()=>{
 assert.throws(()=>normalizeGlobeDirection([NaN,0,1]),TypeError);
 assert.throws(()=>normalizeGlobeDirection([0,0,0]),RangeError);
 assert.throws(()=>normalizeGlobeDirection([0,0]),TypeError);
 assert.throws(()=>pickGlobeTravelDestination([1,0,0],()=>({})),Error);
});
test('GT06: poles are directly navigable in coordinate conversion',()=>{
 assert.ok(Math.abs(globeCoordinates([0,1,0]).latitudeDegrees-90)<1e-8);
 assert.ok(Math.abs(globeCoordinates([0,-1,0]).latitudeDegrees+90)<1e-8);
});
