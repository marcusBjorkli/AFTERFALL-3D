/* P1.4.1: actual WebGL cliff geometry and rock colors; P1.4 preserved. */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const port=Number(process.env.EARTHLAB_TEST_PORT||38748);
(async()=>{
 const errors=[];
 const browser=await chromium.launch({headless:true,args:[
   '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox'
 ]});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:900}});
  page.on('pageerror',err=>errors.push(err.message));
  const three=path.resolve(process.cwd(),'node_modules/three/build/three.module.js');
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
    route=>route.fulfill({status:200,contentType:'application/javascript',
      body:fs.readFileSync(three)}));
  await page.goto('http://127.0.0.1:'+port+'/cube-sphere/earth-lab/index.html',
    {waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.runAudit()?.collisionReady===true,
    null,{timeout:90000});
  const initial=await page.evaluate(()=>{
    const a=window.AFTERFALL_EARTH_LAB;
    return {camera:a.getFirstPersonCamera(),global:a.getGlobalReliefDiagnostics(),
      pipeline:a.getPipelineAudit?.()};
  });
  assert.equal(initial.camera.verticalDegrees,55);
  assert.equal(initial.camera.projection,'rectilinear');
  assert.ok(initial.camera.horizontalDegrees>85&&initial.camera.horizontalDegrees<87);
  assert.equal(initial.global.provinces,18);
  assert.equal(initial.global.continents,3);
  assert.equal(initial.global.physicalCliffs,true);
  assert.equal(initial.global.hydraulicErosion,false);
  assert.equal(initial.global.glacialErosion,false);
  await page.waitForFunction(()=>!document.getElementById('enter').disabled,
    null,{timeout:90000});
  await page.click('#enter');
  await page.evaluate(()=>{
    const slider=document.querySelector('#firstPersonFov');
    slider.value='60';slider.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const adjustable=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getFirstPersonCamera());
  assert.equal(adjustable.verticalDegrees,60);
  await page.evaluate(()=>{
    const slider=document.querySelector('#firstPersonFov');
    slider.value='55';slider.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getFirstPersonCamera())).verticalDegrees,55);
  const travel=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToNextGlobalProvince());
  assert.equal(travel.success,true,JSON.stringify(travel));
  assert.equal(travel.provinceId,'C0-P2');
  await page.waitForFunction(()=>['arrived','error'].includes(
    window.AFTERFALL_EARTH_LAB.getMountainViewStatus().state),
    null,{timeout:90000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getStreaming().pending===0,
    null,{timeout:110000});
  const after=await page.evaluate(()=>{
    const a=window.AFTERFALL_EARTH_LAB;
    return {cliff:a.getCliffSurfaceStatus(),ground:a.probeGround(),mountain:a.getMountainViewStatus(),
      camera:a.getFirstPersonCamera(),player:a.getPlayer(),
      streaming:a.getStreaming(),seams:a.getTerrainSeamStatus(),
      profile:a.runAudit().profile};
  });
  assert.equal(after.cliff.revision,'AF.CLIFF.P1.4.1');
  assert.ok(after.cliff.refinedTiles>0,'Expected measured cliff terrain refinement');
  assert.ok(after.cliff.gradientNormalTiles>0,'Expected physical gradient normals');
  assert.equal(after.cliff.collisionChunkMeters,64);
  assert.equal(after.cliff.collisionChunkSegments,8);
  assert.equal(after.mountain.state,'arrived');
  assert.equal(after.mountain.provinceId,'C0-P2');
  assert.equal(after.camera.verticalDegrees,55);
  assert.ok(after.ground.ground!==null);
  assert.ok(Math.abs(after.ground.ground.y-after.ground.analytic)<3);
  assert.ok(after.mountain.viewpointElevationMeters>0);
  assert.ok(after.seams.stitchedCells>0);
  assert.equal(after.seams.skirtTriangles,0);
  assert.equal(after.profile.planet.radiusMeters,6371000);
  const out=path.resolve(process.cwd(),'diagnostic-output');
  fs.mkdirSync(out,{recursive:true});
  await page.addStyleTag({content:'#hud,#inspectionPanel{display:none!important}'});
  await page.screenshot({path:path.join(out,'mountain-p141-cliff-surface.png')});
  assert.deepEqual(errors,[]);
  console.log('P1.4.1 WebGL PASS',JSON.stringify({
    provinces:initial.global.provinces,continents:initial.global.continents,
    fovVertical:after.camera.verticalDegrees,fovHorizontal:after.camera.horizontalDegrees,
    provinceId:after.mountain.provinceId,
    elevationMeters:after.mountain.viewpointElevationMeters,
    distanceMeters:after.mountain.distanceFromRidgeMeters,
    activeTiles:after.streaming.active,seamCells:after.seams.stitchedCells,
    refinedTiles:after.cliff.refinedTiles,gradientNormalTiles:after.cliff.gradientNormalTiles,
    maxMeasuredGradient:after.cliff.maxMeasuredGradient,
    screenshot:'diagnostic-output/mountain-p141-cliff-surface.png'
  }));
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
