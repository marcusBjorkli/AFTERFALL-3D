/* P1.2 isolated WebGL smoke. Run with EARTHLAB_TEST_PORT pointing to this worktree's local server. */
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const port=Number(process.env.EARTHLAB_TEST_PORT||8765);
(async()=>{
 const errors=[];
 const browser=await chromium.launch({headless:true,args:[
   '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox'
 ]});
 try {
   const page=await browser.newPage({viewport:{width:1100,height:760}});
   page.on('pageerror',err=>errors.push(err.message));
   const three=path.resolve(process.cwd(),'node_modules/three/build/three.module.js');
   assert.ok(fs.existsSync(three));
   await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
     route=>route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(three)}));
   await page.goto('http://127.0.0.1:'+port+'/cube-sphere/earth-lab/index.html',
     {waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>typeof window.AFTERFALL_EARTH_LAB==='object',{timeout:90000});
   await page.waitForFunction(()=>document.querySelector('#enter').disabled===false,{timeout:90000});
   await page.click('#enter');
   await page.click('#toggleGlobe');
   await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getGlobeReliefPreview().sampledGlobeVertices>1000,{timeout:15000});
   const before=await page.evaluate(()=>{
     const a=window.AFTERFALL_EARTH_LAB;
     return {profile:a.runAudit(),mountains:a.getMountainStructure(),
       globe:a.getGlobeReliefPreview(),travel:a.getGlobeTravelState()};
   });
   assert.equal(before.profile.profile.planet.radiusMeters,6371000);
   assert.equal(before.mountains.heightReferenceMeters,8848.86);
   assert.equal(before.mountains.maximumPhysicalElevationMeters,9000);
   assert.equal(before.mountains.highestSummit.id,'M0-APEX');
   assert.ok(before.globe.sampledGlobeVertices>1000);
   assert.ok(before.globe.radialReliefDisplayed>0);
   const globeFocus=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.focusHighestSummitOnGlobe());
   assert.equal(globeFocus.success,true);
   assert.ok(Math.abs(globeFocus.summitElevationMeters-8848.86)<150);
   assert.equal(globeFocus.markerPhysical,true);
   const output=path.resolve(process.cwd(),'diagnostic-output');
   fs.mkdirSync(output,{recursive:true});
   await page.waitForTimeout(500);
   await page.screenshot({path:path.join(output,'mountain-p12-globe.png')});
   const result=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToNextMountainView());
   assert.equal(result.success,true,JSON.stringify(result));
   await page.waitForFunction(()=>{
     const s=window.AFTERFALL_EARTH_LAB.getMountainViewStatus();
     return s.state==='arrived'||s.state==='error';
   },null,{timeout:90000});
   const after=await page.evaluate(()=>({
     mountain:window.AFTERFALL_EARTH_LAB.getMountainViewStatus(),
     travel:window.AFTERFALL_EARTH_LAB.getGlobeTravelState(),
     ground:window.AFTERFALL_EARTH_LAB.probeGround(0,0)
   }));
   assert.equal(after.mountain.state,'arrived');
   assert.ok(after.ground.ground!==null);
   const close=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToHighestSummitView());
   assert.equal(close.success,true,JSON.stringify(close));
   assert.ok(close.distanceFromSummitMeters<18100);
   await page.waitForFunction(()=>{
     const s=window.AFTERFALL_EARTH_LAB.getMountainViewStatus();
     return s.state==='arrived'||s.state==='error';
   },null,{timeout:90000});
   await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getStreaming().pending===0,
     null,{timeout:90000});
   await page.waitForTimeout(600);
   await page.screenshot({path:path.join(output,'mountain-p12-firstperson.png')});
   const closeResult=await page.evaluate(()=>({
     mountain:window.AFTERFALL_EARTH_LAB.getMountainViewStatus(),
     ground:window.AFTERFALL_EARTH_LAB.probeGround(0,0),
     player:window.AFTERFALL_EARTH_LAB.getPlayer()
   }));
   assert.equal(closeResult.mountain.state,'arrived');
   assert.ok(closeResult.ground.ground!==null);
   assert.ok(Math.abs(closeResult.ground.ground.y-closeResult.ground.analytic)<3,
     'Physical collision and analytic height differ');
   assert.deepEqual(errors,[]);
   console.log('P1.2 browser mountain smoke PASS',JSON.stringify({
     maxGlobeRadius:before.globe.maximumDisplayRadius,
     physicalElevationLimit:before.mountains.maximumPhysicalElevationMeters,
     mountain:after.mountain.massifId,
     distanceMeters:after.mountain.distanceFromMassifMeters,
     summitMeters:globeFocus.summitElevationMeters,
     viewDistanceMeters:closeResult.mountain.distanceFromSummitMeters,
     nearSlope:closeResult.mountain.viewpointSlope,
     screenshots:['mountain-p12-globe.png','mountain-p12-firstperson.png']
   }));
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
