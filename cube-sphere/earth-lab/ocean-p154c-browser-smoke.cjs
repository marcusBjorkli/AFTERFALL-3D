'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const PORT=Number(process.env.EARTHLAB_TEST_PORT||38748);
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errs.push(e.text())});
 const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
 await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
  r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
 try{
  await page.goto('http://127.0.0.1:'+PORT+'/cube-sphere/earth-lab/index.html',
   {waitUntil:'domcontentloaded',timeout:35000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.getMoveDiagnostics()?.bootReady,
   null,{timeout:120000});
  await page.locator('#enter').click();
  const result=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToCoast());
  assert.equal(result.success,true,JSON.stringify(result));
  assert.ok(result.elevationMeters>0);
  assert.ok(result.distanceToCoastMeters<5000);
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.getGlobeTravelState()?.state==='arrived',
   null,{timeout:95000});
  await page.waitForFunction(()=>{
   const a=window.AFTERFALL_EARTH_LAB?.getOceanRendering?.();
   return a&&a.activeMeshes>0&&a.surfaceTriangles>0;
  },null,{timeout:120000,polling:600});
  await page.waitForTimeout(2200);
  const measured=await page.evaluate(()=>{
   const a=window.AFTERFALL_EARTH_LAB;
   return {ocean:a.getOceanRendering(),travel:a.getCoastalTravelStatus(),
    camera:a.getFirstPersonCamera(),ground:a.probeGround(0,0),
    mountain:a.getDistantMountainLOD()};
  });
  assert.equal(measured.ocean.revision,'AF.OCEAN.P1.5.4C.GLOBAL');
  assert.equal(measured.ocean.waterLevelMeters,0);
  assert.equal(measured.ocean.freshwaterRiverMeshes,false);
  assert.equal(measured.ocean.physicalOceanSurfaceMeshes,true);
  assert.equal(measured.travel.coastalLandGeographicallyVerified,true);
  assert.ok(measured.ocean.survey.oceanWithinVisibleHorizon);
  assert.equal(measured.camera.verticalDegrees,55);
  assert.ok(measured.ground.ground?.size===64);
  assert.deepEqual(errs,[]);
  await page.addStyleTag({content:'#hud,#start{display:none!important}'});
  await page.screenshot({path:'diagnostic-output/p154c-real-coastal-ocean.jpg',
   type:'jpeg',quality:82});
  console.log('P1.5.4C REAL COASTAL SEA WEBGL PASS',JSON.stringify({
   coastHeight:measured.travel.elevationMeters,
   coastMeters:measured.travel.distanceToCoastMeters,
   oceanTiles:measured.ocean.activeMeshes,
   oceanTriangles:measured.ocean.surfaceTriangles,
   physicalSeaLevel:measured.ocean.waterLevelMeters,
   mountainLODBuilt:measured.mountain.built,
   pendingOcean:measured.ocean.pendingTiles}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
