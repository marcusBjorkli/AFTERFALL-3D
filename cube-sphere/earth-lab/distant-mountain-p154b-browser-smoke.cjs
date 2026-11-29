'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const PORT=Number(process.env.EARTHLAB_TEST_PORT||38748);
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
 await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
  r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
 try{
  await page.goto('http://127.0.0.1:'+PORT+'/cube-sphere/earth-lab/index.html',
   {waitUntil:'domcontentloaded',timeout:35000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.getMoveDiagnostics()?.bootReady,
   null,{timeout:180000});
  await page.locator('#enter').click();
  const result=await page.evaluate(async()=>{
   const a=window.AFTERFALL_EARTH_LAB;
   const m=await import('./mountain-generator.mjs');
   const earth=await import('./earth-model.mjs');
   const frame=earth.createTangentFrame(m.EVEREST_CLASS_SUMMIT.direction);
   const dest=earth.directionFromTangent(frame,185000,0);
   a.chooseGlobeTravelPoint(dest);
   return a.travelToSelectedGlobePoint();
  });
  assert.equal(result.success,true,JSON.stringify(result));
  await page.waitForFunction(()=>
   window.AFTERFALL_EARTH_LAB?.getGlobeTravelState()?.state==='arrived',
   null,{timeout:90000,polling:800});
  await page.waitForFunction(()=>{
   const r=window.AFTERFALL_EARTH_LAB?.getDistantMountainLOD?.();
   return r&&r.activeMeshes>0;
  },null,{timeout:90000,polling:1000});
  const result2=await page.evaluate(()=>({
   lod:window.AFTERFALL_EARTH_LAB.getDistantMountainLOD(),
   fov:window.AFTERFALL_EARTH_LAB.getFirstPersonCamera(),
   streaming:window.AFTERFALL_EARTH_LAB.getStreaming()
  }));
  assert.equal(result2.lod.preservesOriginalPhysicalSummitHeight,true);
  assert.ok(result2.lod.farCameraMeters>=400000);
  assert.ok(result2.lod.activeMeshes>0);
  assert.equal(result2.fov.verticalDegrees,55);
  assert.deepEqual(errors,[]);
  console.log('P1.5.4B PHYSICAL DISTANT MOUNTAIN LOD WEBGL PASS',JSON.stringify(result2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
