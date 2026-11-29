/* P1.5.4A: actual WebGL, FPS physical mountain skyline at user photos.
 * Screenshots are locally generated for visual acceptance, not synthesized
 * mountains or screenshot edits. The reporter is deterministic and reusable.
 */
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const PORT=Number(process.env.EARTHLAB_TEST_PORT||38748);
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader',
  '--enable-webgl','--disable-gpu-sandbox']});
 const page=await browser.newPage({viewport:{width:1240,height:675},deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
 const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
 await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
  r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
 try{
  await page.goto('http://127.0.0.1:'+PORT+'/cube-sphere/earth-lab/index.html',
   {waitUntil:'domcontentloaded',timeout:35000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.getMoveDiagnostics()?.bootReady,
   null,{timeout:180000,polling:1100});
  await page.locator('#enter').click();
  // Embedded Windows ADM hides large HUD; emulate exact full-width player view.
  await page.addStyleTag({content:'#hud,#start{display:none!important}'});
  const refs=[[48.034,-18.254],[-.867,7.031],[49.595,56.613]];
  const outcomes=[];
  for(let i=0;i<refs.length;i++){
   const [lat,lon]=refs[i];
   const trip=await page.evaluate(({lat,lon})=>{
    const a=window.AFTERFALL_EARTH_LAB;
    const r=Math.PI/180*lat,p=Math.PI/180*lon;
    const d=[Math.cos(r)*Math.cos(p),Math.sin(r),Math.cos(r)*Math.sin(p)];
    a.chooseGlobeTravelPoint(d);
    return a.travelToSelectedGlobePoint();
   },{lat,lon});
   assert.equal(trip.success,true,JSON.stringify(trip));
   await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.getGlobeTravelState?.().state==='arrived',
    null,{timeout:180000,polling:1200});
   // P1.5.4A.1 automatic solar noon now follows the globe destination.
   // Do not set the time manually: validate the real arrival lighting.
   await page.waitForTimeout(4500);
   const s=await page.evaluate(()=>{
    const a=window.AFTERFALL_EARTH_LAB;
    return {streaming:a.getStreaming(),
     perspective:a.runTerrainPerspectiveAudit(),
     camera:a.getFirstPersonCamera(),
     sun:a.getSolarLighting(),
     ground:a.probeGround(0,0)};
   });
   assert.equal(s.camera.verticalDegrees,55);
   assert.equal(s.sun.localDaylightOnTravel,true);
   assert.ok(s.sun.localSolarAltitudeDeg>28,
     'Travel must arrive in local daylight: '+JSON.stringify(s.sun));
   assert.ok(s.sun.localAmbientIntensity>.90,
     'Do not render near-black terrain under global 90E noon lighting');
   assert.equal(s.perspective.realGeometryOnly,true);
   assert.ok(s.perspective.global.risingSkylineViewpointFraction>.9);
   assert.equal(s.perspective.global.actualWaterErosion,false);
   assert.ok(s.streaming.viewRadiusMeters>=64000);
   assert.ok(s.streaming.active>=10,'No streamed terrain');
   assert.ok(s.ground.ground,'No physical mesh collision after travel');
   assert.ok(Math.abs(s.ground.ground.y-s.ground.analytic)<3,
      'Shared analytical/mesh ground mismatch');
   const out='diagnostic-output/p154a1-daylight-site-'+(i+1)+'.jpg';
   await page.screenshot({path:out,type:'jpeg',quality:80});
   outcomes.push({site:i+1,lat,lon,
    sampledHeight:s.perspective.player.centerHeightMeters,
    risingBearingFraction:s.perspective.player.bearingFractionWithOver1DegreeSilhouette,
    streamingRadiusKm:s.streaming.viewRadiusMeters/1000,
    nearCollisionTile:s.ground.ground.size,
    localSunAltitudeDeg:s.sun.localSolarAltitudeDeg,
    localAmbientIntensity:s.sun.localAmbientIntensity,
    loadedTiles:s.streaming.active,pending:s.streaming.pending,
    screenshot:out});
  }
  assert.deepEqual(errors,[]);
  console.log('P1.5.4A WEBGL VISUAL PERSPECTIVE PASS',JSON.stringify(outcomes));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
