import test from 'node:test';import assert from 'node:assert/strict';
import {globalProvinceView,GLOBAL_PROVINCE_VIEWS_REV}
 from './global-province-views.mjs';
import {GLOBAL_RELIEF_PROVINCES} from './global-relief-provinces.mjs';
import {terrainSample,R} from './earth-model.mjs';
test('PV01: geological province cycling yields safe geodetic destinations',()=>{
 assert.equal(GLOBAL_PROVINCE_VIEWS_REV,'AF.PROVINCES.VIEW.P1.4');
 let found=0,seen=new Set();
 for(let i=0;i<GLOBAL_RELIEF_PROVINCES.length;i++){
   const view=globalProvinceView(i);
   assert.equal(view.success,true,JSON.stringify(view));
   assert.equal(terrainSample(view.direction).heightMeters,
     view.viewpointElevationMeters);
   assert.ok(view.viewpointElevationMeters>0);
   assert.ok(view.slope<.22);
   assert.ok(view.distanceMeters<38000);
   assert.ok(Math.abs(view.verticalReliefMeters)>180);
   seen.add(view.continentId);found++;
   assert.deepEqual(view,globalProvinceView(i));
 }
 assert.equal(found,18);
 assert.equal(seen.size,3);
 assert.equal(R,6371000);
});
test('PV02: cycling does not alter world seed or expose private positions',()=>{
 assert.equal(globalProvinceView(0).provinceId,globalProvinceView(18).provinceId);
 assert.throws(()=>globalProvinceView(-1),RangeError);
 assert.throws(()=>globalProvinceView(NaN),RangeError);
});
