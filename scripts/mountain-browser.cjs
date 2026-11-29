const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox'
 ]});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push('page: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
  const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
    r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
  await page.goto('http://127.0.0.1:38748/cube-sphere/earth-lab/index.html',
    {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB&&
    document.getElementById('enter')?.disabled===false,{timeout:90000});
  await page.locator('#enter').click();
  const diag=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getMountainStructure());
  assert.equal(diag.mainMassifs,6);
  assert.equal(diag.sideChains,17);
  assert.ok(diag.massifs.every(m=>m.sideChains.length>=2));
  await page.locator('#toggleGlobe').click();
  const globe=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getGlobeReliefPreview());
  assert.ok(globe.radialReliefDisplayed>.01);
  await page.locator('#mountainNext').click();
  const selected=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getMountainViewStatus());
  assert.equal(selected.massifId,'M0');
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getMountainViewStatus()
     .state==='arrived',undefined,{timeout:45000});
  const first=await page.evaluate(()=>({
    p:window.AFTERFALL_EARTH_LAB.getPlayer(),
    ground:window.AFTERFALL_EARTH_LAB.probeGround(0,0),
    m:window.AFTERFALL_EARTH_LAB.getMountainViewStatus(),
    info:document.querySelector('#mountainInfo').textContent
  }));
  assert.ok(first.ground.ground,'No live mountain collision mesh');
  assert.ok(Math.abs(first.ground.ground.y-first.ground.analytic)<2.5);
  assert.equal(first.m.sideChains,3);
  assert.match(first.info,/sidekjeder/);
  await page.screenshot({path:'diagnostic-output/mountain-p11-view.png'});
  await page.locator('#mountainNext').click();
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getMountainViewStatus()
     .state==='arrived',undefined,{timeout:45000});
  const next=await page.evaluate(()=>({
    p:window.AFTERFALL_EARTH_LAB.getPlayer(),
    ground:window.AFTERFALL_EARTH_LAB.probeGround(0,0),
    m:window.AFTERFALL_EARTH_LAB.getMountainViewStatus()
  }));
  assert.equal(next.m.massifId,'M1');
  assert.ok(next.ground.ground,'No live mountain collision after second travel');
  const cosine=first.p.direction.reduce((sum,n,i)=>sum+n*next.p.direction[i],0);
  assert.ok(cosine<.99,'Mountain travel did not change Earth location');
  assert.deepEqual(errors,[],'WebGL errors occurred');
  console.log('MOUNTAIN_BROWSER_PASS',JSON.stringify({
    massifs:diag.mainMassifs,sideChains:diag.sideChains,globeRelief:globe.radialReliefDisplayed,
    viewpoints:[first.m,next.m],cosine,errors
  }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
