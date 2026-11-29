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
  await page.waitForFunction(()=>typeof window.AFTERFALL_LOADING==='object',{timeout:10000});
  await page.waitForFunction(()=>typeof window.AFTERFALL_EARTH_LAB==='object',{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#enter').disabled===false,{timeout:90000});
  const loading=await page.evaluate(()=>({
    state:window.AFTERFALL_LOADING.state(),
    markedReady:document.querySelector('#start').classList.contains('is-ready'),
    animation:getComputedStyle(document.querySelector('#bootSpinner')).animationName,
    percent:document.querySelector('#bootPercent').textContent,
    visibleError:!document.querySelector('#bootError').hidden
  }));
  assert.equal(loading.state.status,'ready');
  assert.equal(loading.state.percent,100);
  assert.ok(loading.markedReady);
  assert.equal(loading.animation,'none');
  assert.match(loading.percent,/100/);
  assert.equal(loading.visibleError,false);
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
  const regional=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getRegionalHydrologySummary());
  assert.equal(regional.gridPoints,33*33);
  assert.equal(regional.cellMeters,500);
  assert.equal(regional.globalBoundaryConstraints,false);
  assert.equal(regional.actualWaterMeshes,false);
  assert.ok(regional.totalDrainedLinks>0);
  const coupled=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getCoupledHydrologySummary());
  assert.ok(coupled?.regions===4,'global-to-regional watershed pilot not generated');
  assert.equal(coupled.boundariesMatchedWithinCluster,true);
  assert.equal(coupled.internalSeamTerminals,0);
  assert.ok(coupled.catchmentMassRelativeError<1e-12);
  assert.equal(coupled.outletPolicy,'open-boundary');
  assert.equal(coupled.routingMode,'steepest-filled');
  assert.equal(coupled.exteriorTerminals,256);
  assert.equal(coupled.mappedRiverReaches,0,
    'Low-relief actual terrain must not invent channels at raster corners');
  assert.equal(coupled.crossRegionReaches,0);
  assert.equal(coupled.regionalRiverbedMeshes,false);
  await page.locator('#coupled').click();
  assert.equal(await page.locator('#coupled').textContent(),'Skjul regionalt nett');
  await page.screenshot({path:'diagnostic-output/earth-coupled-regions.png'});
  await page.locator('#coupled').click();
  assert.equal(await page.locator('#coupled').textContent(),'Koblede regioner');

  // I3 removes false edge rivers; the zero-river baseline is intentional.
  // Map must show sheet runoff, contours and region seams without changing physics.
  const playerBeforeInspect=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
  await page.locator('#inspect').click();
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB
    .getInspectionDiagnostics().renderedFrames>3,{timeout:10000});
  const inspection=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.equal(inspection.active,true);
  assert.equal(inspection.mapView,true);
  assert.equal(inspection.mapSummary.cellMeters,250);
  assert.ok(inspection.mapSummary.reliefMeters>0);
  assert.equal(inspection.mapSummary.physicalWaterMeshes,false);
  assert.equal(await page.locator('#hydroMap').isVisible(),true);
  assert.match(await page.locator('#mapStats').textContent(),/Rutenett: 250 m/);
  assert.equal(inspection.physicalWaterMeshes,false);
  assert.equal(inspection.guideGeometry.drapedSegments,0);
  assert.equal(inspection.guideGeometry.arrows,0);
  assert.equal(inspection.mapSummary.maxInteriorContributingAreaKm2<4,true);
  assert.match(await page.locator('#mapStats').textContent(),/Ingen klassifiserte elver/);
  assert.ok(inspection.guideGeometry.boundaryTriangles>100);
  assert.ok(Number.isFinite(inspection.guideBuildMs));
  assert.equal(await page.locator('#inspect').getAttribute('aria-pressed'),'true');
  assert.ok(await page.locator('#inspectionPanel').isVisible());
  const preZoom=inspection.altitudeMeters;
  await page.locator('#inspectPlus').click();
  const higher=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.ok(higher.altitudeMeters>preZoom);
  await page.locator('#inspectMinus').click();
  await page.keyboard.down('w');
  await page.waitForTimeout(600);
  await page.keyboard.up('w');
  const moved=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.ok(Math.hypot(moved.x-inspection.x,moved.z-inspection.z)>1,
    'aerial WASD panning did not move the inspection center');
  assert.ok(moved.x<=6900&&moved.x>=-6900&&moved.z<=6900&&moved.z>=-6900);
  assert.deepEqual(await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer()),
    playerBeforeInspect,'inspecting must never mutate actual player position');
  await page.locator('#inspectReset').click();
  const reset=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.ok(Math.abs(reset.x-playerBeforeInspect.x)<1e-8);
  assert.ok(Math.abs(reset.z-playerBeforeInspect.z)<1e-8);
  await page.screenshot({path:'diagnostic-output/earth-hydrology-topography-i3.png'});
  await page.locator('#mapLayerControls input[data-layer="accumulation"]').uncheck();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapLayers.accumulation,false);
  await page.locator('#mapLayerControls input[data-layer="accumulation"]').check();
  await page.locator('#mapLayerControls input[data-layer="rivers"]').uncheck();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapLayers.rivers,false);
  await page.locator('#mapLayerControls input[data-layer="rivers"]').check();
  await page.locator('#hydroMap').click({position:{x:550,y:420}});
  assert.match(await page.locator('#mapProbe').textContent(),/kote/);
  await page.locator('#inspect3D').click();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapView,false);
  assert.equal(await page.locator('#hydroMap').isVisible(),false);
  await page.waitForTimeout(1300);
  // Some Windows SwiftShader drivers freeze on a full WebGL inspection
  // screenshot even while the camera and world are functioning. Linux CI
  // still captures the actual 3D view; Windows tests the scene/state only.
  if(process.platform!=='win32')
    await page.screenshot({path:'diagnostic-output/earth-hydrology-aerial-inspection.png',timeout:90000,animations:'disabled'});
  await page.locator('#inspectExit').click();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB
    .getInspectionDiagnostics())).active,false);
  assert.equal(await page.locator('#inspect').getAttribute('aria-pressed'),'false');
  assert.ok(!(await page.locator('#inspectionPanel').isVisible()));
  assert.deepEqual(await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer()),
    playerBeforeInspect);
  assert.equal(await page.locator('#coupled').textContent(),'Koblede regioner');
  await page.locator('#toggleGlobe').click();
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#toggleGlobe').textContent(),'Tilbake til spiller');
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-globe.png'});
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
  const classification=hydrology.summary.calibration;
  assert.ok(classification,'calibration summary missing');
  assert.ok(classification.rawRiverReaches>classification.selectedRiverReaches,
    'undifferentiated drainage is still being displayed as full rivers');
  assert.equal(classification.selectedRiverReaches,hydrology.summary.reaches);
  assert.equal(classification.classes.minor+classification.classes.tributary+
    classification.classes.mainstem,classification.selectedRiverReaches);
  console.log('Calibrated global catchments:',JSON.stringify(classification));
  console.log('Regional runoff (not final riverbeds):',JSON.stringify(regional));
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-hydrology.png'});
  await page.locator('#hydro').click();
  const snapshot=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getStreaming());
  assert.ok(snapshot.active>0 && snapshot.fps>0);
  assert.ok(!errors.length,errors.join('\n'));

  // A missing JS module must stop the spinner and reveal retry/error details,
  // rather than leaving a permanent animation or fake percentage.
  let failure={state:{status:'skipped-on-windows; tested-in-linux-ci'}};
  // On Windows SwiftShader the second WebGL page can stall independent of
  // the loader. Linux CI covers the injected module failure end-to-end.
  if(process.platform!=='win32'){
  const broken=await browser.newPage({viewport:{width:900,height:680}});
  await broken.route('**/earth-app.mjs',route=>route.abort('failed'));
  await broken.goto('http://127.0.0.1:8765/cube-sphere/earth-lab/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await broken.waitForFunction(()=>window.AFTERFALL_LOADING?.state().status==='failed',{timeout:20000});
  failure=await broken.evaluate(()=>({
    state:window.AFTERFALL_LOADING.state(),
    text:document.querySelector('#bootText').textContent,
    animation:getComputedStyle(document.querySelector('#bootSpinner')).animationName,
    retryVisible:!document.querySelector('#retry').hidden,
    enterDisabled:document.querySelector('#enter').disabled,
    error:document.querySelector('#bootError').textContent
  }));
  assert.equal(failure.state.status,'failed');
  assert.equal(failure.animation,'none');
  assert.ok(failure.retryVisible&&failure.enterDisabled);
  assert.match(failure.error,/MODULE_IMPORT_FAILED/);
  if(process.platform!=='win32')await broken.screenshot({path:'diagnostic-output/earth-loading-failed.png'});
  await broken.close();
  }
  console.log(JSON.stringify({passed:true,profile:initial.profile.planet.id,active:initial.activeTiles,
    loading,failedBoot:failure.state,streaming:snapshot},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
