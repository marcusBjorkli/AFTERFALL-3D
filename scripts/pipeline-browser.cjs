const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1250,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push('PAGE '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('CONSOLE '+m.text())});
  const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
    r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
  await page.goto('http://127.0.0.1:38747/cube-sphere/earth-lab/index.html',
    {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB&&
    document.getElementById('enter')?.disabled===false,{timeout:90000});
  await page.locator('#enter').click();
  await page.locator('#pipelineAudit').click();
  const audit=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPipelineAudit());
  assert.equal(audit.revision,'AF.WORLD.PIPELINE.P1.1');
  assert.equal(audit.stageOrder.length,6);
  assert.ok(audit.terrain.elevationRangeMeters>4);
  assert.equal(audit.erosion.incisionImplemented,false);
  assert.equal(audit.vegetation.implemented,false);
  const probe=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.probeGround(0,0));
  assert.ok(probe.ground);
  assert.ok(Math.abs(probe.ground.y-probe.analytic)<1.5);
  await page.locator('#toggleGlobe').click();
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getGlobeReliefPreview()
    .sampledGlobeVertices>10000,undefined,{timeout:30000});
  const relief=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getGlobeReliefPreview());
  assert.equal(relief.visualExaggeration,35);
  assert.equal(relief.physicalEarthRadiusMeters,6371000);
  assert.ok(relief.radialReliefDisplayed>.015,
    'Globe geometry should actually have visible relief: '+JSON.stringify(relief));
  // Globe selection is still geometric raycasting on the deformed sphere.
  const rect=await page.locator('canvas').first().boundingBox();
  await page.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2);
  const travel=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getGlobeTravelState());
  assert.ok(['selected','invalid'].includes(travel.state));
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'diagnostic-output/pipeline-globe-relief.png'});
  console.log('PIPELINE_BROWSER_PASS',JSON.stringify({
   localTerrain:audit.terrain,stages:audit.stages,
   globeRelief:relief,collision:probe.ground,selected:travel.selected?.reason
  }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
