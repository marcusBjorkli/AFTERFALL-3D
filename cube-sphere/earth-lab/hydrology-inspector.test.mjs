import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {
  INSPECTION_REV,GUIDE_WIDTH_METERS,
  buildHydrologyInspectionGeometry,panInspection,zoomInspection
} from './hydrology-inspector.mjs';
import {chooseSpawn} from './earth-model.mjs';

const global=buildCalibratedEarthHydrology(32);
const coupled=buildCoupledRegionalHydrology(global,{
  anchorDirection:chooseSpawn().direction,regionSizeMeters:8000,
  cellMeters:500,minStreamLandCells:10,minStreamCatchmentKm2:2.5,
  tributaryCells:28,mainstemCells:95
});
test('HI01: all 4 regional boundaries and upstream river classes get visible triangle strips',()=>{
  const guide=buildHydrologyInspectionGeometry(coupled);
  assert.equal(guide.revision,INSPECTION_REV);
  assert.equal(guide.stats.totalRiverReaches,coupled.riverEdges.length);
  assert.equal(guide.stats.classes.minor+guide.stats.classes.tributary+
    guide.stats.classes.mainstem,coupled.riverEdges.length);
  assert.ok(guide.stats.drapedSegments>coupled.riverEdges.length);
  assert.ok(guide.stats.arrows>0&&guide.stats.arrows<=200);
  assert.equal(guide.stats.boundaryTriangles,guide.boundaries.length/9);
  assert.ok(guide.stats.boundaryTriangles>=500);
  assert.equal(guide.stats.physicalWaterMeshes,false);
  for(const [kind,group] of Object.entries(guide.groups)){
    assert.equal(group.edges,coupled.riverEdges.filter(e=>e.riverClass===kind).length);
    assert.equal(group.fill.length,group.outline.length);
    assert.equal(group.fill.length%9,0);
    assert.ok(group.fill.every(Number.isFinite));
    assert.ok(group.outline.every(Number.isFinite));
  }
  assert.equal(guide.arrows.length/9,guide.stats.arrows);
  assert.ok(guide.boundaries.every(Number.isFinite));
  assert.ok(GUIDE_WIDTH_METERS.mainstem>GUIDE_WIDTH_METERS.tributary);
  assert.ok(GUIDE_WIDTH_METERS.tributary>GUIDE_WIDTH_METERS.minor);
});

test('HI02: guide generation is deterministic and validates bounded sampling',()=>{
  const a=buildHydrologyInspectionGeometry(coupled,{sampleStepMeters:200,arrowEvery:8});
  const b=buildHydrologyInspectionGeometry(coupled,{sampleStepMeters:200,arrowEvery:8});
  assert.deepEqual(a.stats,b.stats);
  assert.deepEqual(a.arrows,b.arrows);
  assert.deepEqual(a.boundaries,b.boundaries);
  assert.throws(()=>buildHydrologyInspectionGeometry(null));
  assert.throws(()=>buildHydrologyInspectionGeometry(coupled,{sampleStepMeters:0}));
  assert.throws(()=>buildHydrologyInspectionGeometry(coupled,{sampleStepMeters:10}));
  assert.throws(()=>buildHydrologyInspectionGeometry(coupled,{arrowEvery:0}));
  assert.throws(()=>buildHydrologyInspectionGeometry(coupled,{elevationOffsetMeters:-1}));
});

test('HI03: inspection camera can pan in cardinal directions independently of player and clamps region',()=>{
  const p={x:0,z:0},altitude=1600,dt=1;
  const forward=panInspection(p,0,0,1,altitude,dt);
  const right=panInspection(p,0,1,0,altitude,dt);
  const back=panInspection(p,0,0,-1,altitude,dt);
  assert.equal(forward.x,0);assert.ok(forward.z>0);
  assert.equal(right.z,0);assert.ok(right.x>0);
  assert.ok(back.z<0);
  assert.deepEqual(p,{x:0,z:0});
  assert.deepEqual(panInspection(p,0,0,0,altitude,dt),p);
  const rotated=panInspection(p,Math.PI/2,0,1,altitude,dt);
  assert.ok(rotated.x>0);assert.ok(Math.abs(rotated.z)<1e-10);
  const clamped=panInspection({x:6900,z:6900},0,1,1,altitude,1000);
  assert.deepEqual(clamped,{x:6900,z:6900});
  const slow=panInspection(p,0,0,1,altitude,dt);
  const fast=panInspection(p,0,0,1,altitude,dt,{fast:true});
  assert.ok(fast.z>slow.z);
  assert.throws(()=>panInspection(p,NaN,0,1,altitude,dt));
  assert.throws(()=>panInspection(p,0,0,1,0,dt));
});

test('HI04: camera zoom has stable physical bounds and round-trip behavior',()=>{
  assert.equal(zoomInspection(1600,0),1600);
  assert.equal(zoomInspection(1600,-100),180);
  assert.equal(zoomInspection(1600,100),6800);
  assert.ok(zoomInspection(1600,-1)<1600);
  assert.ok(zoomInspection(1600,1)>1600);
  const x=zoomInspection(1600,1);
  assert.ok(Math.abs(zoomInspection(x,-1)-1600)<1e-8);
  assert.throws(()=>zoomInspection(NaN,1));
  assert.throws(()=>zoomInspection(100,-Infinity));
});
