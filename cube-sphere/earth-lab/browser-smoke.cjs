/* Isolated Earth-lab WebGL smoke test.
 * Run using: node cube-sphere/earth-lab/browser-smoke.cjs
 * Requires local HTTP server at 127.0.0.1:8765, playwright and three@0.169.0.
 */
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1100,height:760}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
  const moduleFile=path.resolve(process.cwd(),'node_modules/three/build/three.module.js');
  assert.ok(fs.existsSync(moduleFile),'Expected three from npm install');
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',async route=>{
    await route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(moduleFile)});
  });
  await page.goto('http://127.0.0.1:8765/cube-sphere/earth-lab/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>typeof window.AFTERFALL_EARTH_LAB==='object',{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#enter').disabled===false,{timeout:90000});
  const initial=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.runAudit());
  assert.equal(initial.profile.planet.radiusMeters,6371000);
  assert.equal(initial.profile.seed,206414);
  assert.equal(initial.collisionReady,true);
  assert.ok(initial.activeTiles>0);
  await page.locator('#enter').click();
  fs.mkdirSync('diagnostic-output',{recursive:true});
  await page.screenshot({path:'diagnostic-output/earth-surface.png'});
  await page.locator('#audit').click();
  const report=await page.locator('#report').textContent();
  assert.match(report,/collisionFromMesh/);
  await page.locator('#toggleGlobe').click();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#toggleGlobe').textContent(),'Tilbake til spiller');
  await page.screenshot({path:'diagnostic-output/earth-globe.png'});
  await page.locator('#toggleGlobe').click();
  assert.equal(await page.locator('#toggleGlobe').textContent(),'Globus');
  const groundProbes=await page.evaluate(()=>[[-.1,0],[0,0],[.1,0],[0,-.1],[0,.1],[1,1]].map(p=>window.AFTERFALL_EARTH_LAB.probeGround(...p)));
  console.log('Ground probes:',JSON.stringify(groundProbes));
  const movement=[];
  for(const key of ['w','s','a','d']){
    const before=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
    await page.keyboard.down(key);
    await page.waitForTimeout(450);
    await page.keyboard.up(key);
    const after=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
    const stats=await page.evaluate(()=>({streaming:window.AFTERFALL_EARTH_LAB.getStreaming(),move:window.AFTERFALL_EARTH_LAB.getMoveDiagnostics(),text:document.querySelector('#metrics').textContent}));
    movement.push({key,meters:Math.hypot(after.x-before.x,after.z-before.z),before,after,stats});
  }
  console.log('Movement diagnostics:',JSON.stringify(movement.map(x=>({
    key:x.key,meters:x.meters,move:x.stats.move,streaming:x.stats.streaming
  }))));
  for(const direction of movement){
    assert.ok(direction.meters>.15,'WASD '+direction.key+' blocked on a loaded chunk: '+JSON.stringify(direction.stats.move));
    assert.ok(Number.isFinite(direction.after.x)&&Number.isFinite(direction.after.z),'Player position non-finite after '+direction.key);
  }
  await page.locator('#hydro').click();
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getHydrologySummary()?.reaches>0,{timeout:15000});
  const hydrology=await page.evaluate(()=>({
    summary:window.AFTERFALL_EARTH_LAB.getHydrologySummary(),
    lakes:window.AFTERFALL_EARTH_LAB.getHydrologyBasins(),
    rivers:window.AFTERFALL_EARTH_LAB.getRiverChainSummaries()
  }));
  assert.ok(hydrology.summary.reaches>0 && hydrology.rivers.length>0);
  assert.equal(hydrology.summary.lakeBasins,hydrology.lakes.length);
  assert.equal(hydrology.summary.riverChains,hydrology.rivers.length);
  await page.screenshot({path:'diagnostic-output/earth-hydrology.png'});
  await page.locator('#hydro').click();
  const snapshot=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getStreaming());
  assert.ok(snapshot.active>0 && snapshot.fps>0);
  assert.ok(!errors.length,errors.join('\n'));
  console.log(JSON.stringify({passed:true,profile:initial.profile.planet.id,active:initial.activeTiles,streaming:snapshot},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
