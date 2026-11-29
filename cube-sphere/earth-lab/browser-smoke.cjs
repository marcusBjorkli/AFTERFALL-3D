/* Isolated Earth-lab WebGL smoke test.
 * Run using: node cube-sphere/earth-lab/browser-smoke.cjs
 * Requires local HTTP server at 127.0.0.1:8765, playwright and three@0.169.0.
 */
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const TEST_PORT=Number(process.env.EARTHLAB_TEST_PORT||8765);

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
  await page.goto(`http://127.0.0.1:${TEST_PORT}/cube-sphere/earth-lab/index.html`,{waitUntil:'domcontentloaded',timeout:30000});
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
  const climateInitial=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState());
  assert.equal(climateInitial.month,6);
  assert.equal(climateInitial.mode,'biome');
  assert.equal(climateInitial.axialTiltDeg,23.44);
  assert.equal(climateInitial.solarHour,12);
  assert.equal(climateInitial.renderedDayNight,true);
  const originalLight=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting());
  assert.equal(originalLight.revision,'A.3.9.1.3.4.3.B.1.1');
  assert.ok(originalLight.solarDeclinationDeg>20);
  assert.ok(originalLight.globeAmbientIntensity<.2);
  assert.equal(climateInitial.physicalSnow,false);
  assert.equal(climateInitial.physicalSeaIce,false);
  const solstice=await page.evaluate(()=>({
    n:window.AFTERFALL_EARTH_LAB.getClimateAt(90,0,172),
    s:window.AFTERFALL_EARTH_LAB.getClimateAt(-90,0,172),
    nWinter:window.AFTERFALL_EARTH_LAB.getClimateAt(90,0,355),
    sSummer:window.AFTERFALL_EARTH_LAB.getClimateAt(-90,0,355)
  }));
  assert.equal(solstice.n.solar.daylightHours,24);
  assert.equal(solstice.s.solar.daylightHours,0);
  assert.equal(solstice.nWinter.solar.daylightHours,0);
  assert.equal(solstice.sSummer.solar.daylightHours,24);
  assert.ok(solstice.n.monthlyTemperatureC>solstice.nWinter.monthlyTemperatureC);
  assert.ok(solstice.s.monthlyTemperatureC<solstice.sSummer.monthlyTemperatureC);
  await page.locator('#enter').click();
  fs.mkdirSync('diagnostic-output',{recursive:true});
  await page.screenshot({path:'diagnostic-output/earth-surface.png'});
  await page.locator('#audit').click();
  const report=await page.locator('#report').textContent();
  if(!report?.includes('collisionFromMesh'))console.log('AUDIT EVENT DIAG:',JSON.stringify({report:report?.slice(0,300),errors,visibleError:await page.locator('#error').textContent()}));
  assert.match(report,/collisionFromMesh/);
  const regional=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getRegionalHydrologySummary());
  assert.equal(regional.gridPoints,33*33);
  assert.equal(regional.cellMeters,500);
  assert.equal(regional.globalBoundaryConstraints,false);
  assert.equal(regional.actualWaterMeshes,false);
  assert.ok(regional.totalDrainedLinks>0);
  const coupled=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getCoupledHydrologySummary());
  assert.ok(coupled?.regions===16,'I4 must use 4 x 4 shared 8km regions');
  assert.equal(coupled.sharedGridNodes,129*129);
  assert.equal(coupled.boundariesMatchedWithinCluster,true);
  assert.equal(coupled.internalSeamTerminals,0);
  assert.ok(coupled.catchmentMassRelativeError<1e-12);
  assert.equal(coupled.outletPolicy,'open-boundary');
  assert.equal(coupled.routingMode,'steepest-filled');
  assert.equal(coupled.exteriorTerminals,512);
  assert.ok(coupled.rawStreamCandidates>500,
    'The 32km DEM should show additional upstream-contributing candidates');
  assert.equal(coupled.mappedRiverReaches,0,
    'Do not depict unvalidated boundary sheet runoff as channels');
  assert.equal(coupled.crossRegionReaches,0);
  const connectivity=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getWatershedConnectivity());
  assert.equal(connectivity.clusterCount,4);
  assert.equal(connectivity.regionCount,16);
  assert.equal(connectivity.adjacentClustersMatched,true);
  assert.ok(connectivity.crossClusterRunoffLinks>0);
  assert.equal(connectivity.interiorClusterBoundaryTerminals,0);
  assert.equal(connectivity.conservingClusterAreaKm2,1024);
  assert.equal(connectivity.externalIncomingRunoffKnown,false);
  assert.equal(coupled.regionalRiverbedMeshes,false);
  await page.locator('#coupled').click();
  assert.equal(await page.locator('#coupled').textContent(),'Skjul regionalt nett');
  await page.screenshot({path:'diagnostic-output/earth-coupled-regions.png'});
  await page.locator('#coupled').click();
  assert.equal(await page.locator('#coupled').textContent(),'Koblede regioner');

  // I4 extends a 16km patch to a 4-cluster 32km shared parent. Check
  // actual cross-cluster transport, probes and preserved player physics.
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
  assert.ok(inspection.mapSummary.rawStreamCandidates>500);
  assert.ok(inspection.mapSummary.maxInteriorContributingAreaKm2>4);
  assert.equal(inspection.mapSummary.spanMeters,32000);
  assert.equal(inspection.watershedConnectivity.clusterCount,4);
  assert.ok(inspection.watershedConnectivity.crossClusterRunoffLinks>0);
  assert.equal(inspection.watershedConnectivity.crossClusterSelectedReaches,0);
  assert.match(await page.locator('#mapStats').textContent(),/4 klynger/);
  assert.match(await page.locator('#mapStats').textContent(),/Ingen validerte elver/);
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
  assert.ok(moved.x<=14800&&moved.x>=-14800&&moved.z<=14800&&moved.z>=-14800);
  assert.deepEqual(await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer()),
    playerBeforeInspect,'inspecting must never mutate actual player position');
  await page.locator('#inspectReset').click();
  const reset=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.ok(Math.abs(reset.x-playerBeforeInspect.x)<1e-8);
  assert.ok(Math.abs(reset.z-playerBeforeInspect.z)<1e-8);
  await page.screenshot({path:'diagnostic-output/earth-watershed-supercluster-i4.png'});
  await page.locator('#mapLayerControls input[data-layer="clusterTransfers"]').uncheck();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapLayers.clusterTransfers,false);
  await page.locator('#mapLayerControls input[data-layer="clusterTransfers"]').check();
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
  await page.locator('#polarNorth').click();
  assert.ok((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).globeLatitudeDeg>89);
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-north-pole-climate.png'});
  // Capture actual December polar night after northern summer.
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-north-polar-night-b111.png'});
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#polarSouth').click();
  const juneLight=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting());
  assert.ok(juneLight.solarDeclinationDeg>20);
  assert.ok((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).globeLatitudeDeg< -89);
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-south-pole-climate.png'});
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  if(process.platform!=='win32')await page.screenshot({path:'diagnostic-output/earth-south-polar-day-b111.png'});
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#polarEquator').click();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).globeLatitudeDeg,0);
  await page.locator('#planetViewMode').selectOption('temperature');
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).mode,'temperature');
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).month,12);
  const decemberLight=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting());
  assert.ok(decemberLight.solarDeclinationDeg< -20);
  await page.locator('#climateHour').evaluate(input=>{
    input.value='0';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const midnight=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting());
  assert.equal(midnight.solarHour,0);
  await page.locator('#climateHour').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#seasonalLight').uncheck();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting())).renderedDayNight,false);
  await page.locator('#seasonalLight').check();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getSolarLighting())).renderedDayNight,true);
  assert.match(await page.locator('#climateReadout').textContent(),/°C/);
  await page.locator('#planetViewMode').selectOption('precipitation');
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateState())).mode,'precipitation');
  await page.locator('#planetViewMode').selectOption('biome');
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#toggleGlobe').click();
  assert.equal(await page.locator('#toggleGlobe').textContent(),'Globus');
  await page.locator('#inspect').click();
  await page.locator('#inspectClimate').click();
  const climateInspection=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics());
  assert.equal(climateInspection.mapTheme,'biome');
  assert.equal(climateInspection.mapView,true);
  assert.equal(await page.locator('#climateLegend').isVisible(),true);
  assert.equal(await page.locator('#mapLayerControls').isVisible(),false);
  assert.match(await page.locator('#mapStats').textContent(),/KLIMA OG BIOMER/);
  await page.locator('#hydroMap').click({position:{x:550,y:400}});
  assert.match(await page.locator('#mapProbe').textContent(),/Biom:/);
  await page.screenshot({path:'diagnostic-output/earth-biome-inspection-b2.png'});
  await page.locator('#inspectFlux').click();
  const h5=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateHydrologySummary());
  assert.equal(h5.revision,'A.3.9.1.3.4.3.H.5');
  assert.equal(h5.spanKm,32);
  assert.equal(h5.sharedGridNodes,129*129);
  assert.equal(h5.monthSummaries.length,12);
  assert.ok(h5.annualRainMm>100);
  assert.ok(h5.annualRunoffMm>=0);
  assert.ok(h5.relativeBudgetError<1e-10);
  assert.equal(h5.externalIncomingFluxKnown,false);
  assert.equal(h5.flowIsModeledNotMeasured,true);
  assert.equal(h5.physicalWaterSurfaces,false);
  assert.equal(h5.classifiedRiverReaches,0);
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapTheme,'flux');
  assert.equal(await page.locator('#fluxMapOptions').isVisible(),true);
  assert.match(await page.locator('#mapStats').textContent(),/KLIMASTYRT HYDROLOGI/);
  const transfersH5=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getClimateHydrologyTransfers(6));
  assert.equal(transfersH5.length,connectivity.crossClusterRunoffLinks);
  for(const edge of transfersH5)assert.ok(edge.modeledDischargeM3s>=0);
  await page.locator('#fluxMapMode').selectOption('discharge');
  assert.match(await page.locator('#mapStats').textContent(),/vannmengde/);
  await page.locator('#hydroMap').click({position:{x:550,y:400}});
  assert.match(await page.locator('#mapProbe').textContent(),/H.5:/);
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB
    .getClimateHydrologyProbe(8000,6))).month,6);
  await page.screenshot({path:'diagnostic-output/earth-climate-hydrology-h5.png'});
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.match(await page.locator('#mapStats').textContent(),/des/);
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.locator('#fluxMapMode').selectOption('runoff');
  await page.locator('#inspectMap').click();
  assert.equal((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getInspectionDiagnostics())).mapTheme,'hydrology');
  await page.locator('#inspectExit').click();
  assert.deepEqual(await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer()),playerBeforeInspect);
  const groundProbes=await page.evaluate(()=>[[-.1,0],[0,0],[.1,0],[0,-.1],[0,.1],[1,1]].map(p=>window.AFTERFALL_EARTH_LAB.probeGround(...p)));
  console.log('Ground probes:',JSON.stringify(groundProbes));
  const movement=[];
  for(const key of ['w','s','a','d']){
    let result=null;
    for(let attempt=0;attempt<3;attempt++){
      // Focusing a non-input fixes headless browser focus being inherited
      // from the month slider/select; blur legitimately clears held inputs.
      await page.evaluate(()=>{
        document.body.tabIndex=-1;document.body.focus();
      });
      const before=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
      const baselineUpdates=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB
        .getMoveDiagnostics().updates);
      await page.keyboard.down(key);
      try{
        // Test after 10 ACTUAL game frames, not a wall-clock timeout that
        // can expire while WebGL/Canvas uploads pause the browser thread.
        await page.waitForFunction(baseline=>window.AFTERFALL_EARTH_LAB
          .getMoveDiagnostics().updates>=baseline+10,baselineUpdates,{timeout:12000});
      }finally{
        await page.keyboard.up(key);
      }
      const after=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
      const stats=await page.evaluate(()=>({
        streaming:window.AFTERFALL_EARTH_LAB.getStreaming(),
        move:window.AFTERFALL_EARTH_LAB.getMoveDiagnostics(),
        text:document.querySelector('#metrics').textContent
      }));
      result={key,attempts:attempt+1,
        meters:Math.hypot(after.x-before.x,after.z-before.z),
        before,after,stats};
      // A window-focus loss during a software-renderer screenshot can
      // clear this attempt; reassert the REAL keydown once more rather than
      // counting an unfocused interval as blocked player movement.
      if(result.meters>.15)break;
    }
    movement.push(result);
  }
  console.log('Movement diagnostics:',JSON.stringify(movement.map(x=>({
    key:x.key,meters:x.meters,move:x.stats.move,streaming:x.stats.streaming
  }))));
  for(const direction of movement){
    assert.ok(direction.meters>.15,'WASD '+direction.key+' blocked on a loaded chunk: '+JSON.stringify(direction.stats.move));
    assert.ok(Number.isFinite(direction.after.x)&&Number.isFinite(direction.after.z),'Player position non-finite after '+direction.key);
  }
  // H.5.1: full 6-face climate runoff (diagnostic global guide only).
  await page.locator('#planetFlow').click();
  await page.waitForFunction(()=>
    window.AFTERFALL_EARTH_LAB.getPlanetaryFlowState().stats?.activeGuideSegments>0,
    {timeout:15000});
  const globalFlow=await page.evaluate(()=>({
    model:window.AFTERFALL_EARTH_LAB.getPlanetaryHydrologySummary(),
    state:window.AFTERFALL_EARTH_LAB.getPlanetaryFlowState(),
    ocean:window.AFTERFALL_EARTH_LAB.getPlanetaryOceanFlux(6)
  }));
  assert.equal(globalFlow.model.revision,'A.3.9.1.3.4.3.H.5.1');
  assert.equal(globalFlow.model.cubeFaces,6);
  assert.equal(globalFlow.model.sharedFaceCorners,8);
  assert.equal(globalFlow.model.closedGlobalWaterAccounting,true);
  assert.equal(globalFlow.model.externalBoundaryFluxUnknown,false);
  assert.equal(globalFlow.model.physicalWaterMeshes,false);
  assert.ok(globalFlow.model.annualOceanFreshwaterM3>0);
  assert.ok(globalFlow.model.waterBudgetRelativeError<1e-10);
  assert.ok(globalFlow.ocean.relativeError<1e-10);
  assert.ok(globalFlow.state.active);
  assert.ok(globalFlow.state.stats.activeGuideSegments>0);
  assert.match(await page.locator('#planetFlowInfo').textContent(),/MODELLERTE/);
  await page.screenshot({path:'diagnostic-output/earth-planetary-h51.png'});
  await page.locator('#climateMonth').evaluate(input=>{
    input.value='12';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal((await page.evaluate(()=>
    window.AFTERFALL_EARTH_LAB.getPlanetaryFlowState())).selectedMonth,12);
  assert.equal((await page.evaluate(()=>
    window.AFTERFALL_EARTH_LAB.getPlanetaryFlowState())).stats.month,12);
  await page.locator('#polarNorth').click();
  await page.locator('#polarSouth').click();
  assert.ok((await page.evaluate(()=>window.AFTERFALL_EARTH_LAB
    .getPlanetaryHydrologyNode(window.AFTERFALL_EARTH_LAB
      .getPlanetaryHydrologySummary().southPoleNode,12))).temperatureC<40);
  await page.locator('#planetFlow').click();
  assert.equal((await page.evaluate(()=>
    window.AFTERFALL_EARTH_LAB.getPlanetaryFlowState())).active,false);
  await page.locator('#toggleGlobe').click();
  assert.deepEqual(await page.evaluate(()=>
    window.AFTERFALL_EARTH_LAB.getPlayer()),movement.at(-1).after);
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
  // H.5.2: run actual parent→child hydrology inside a background Web Worker.
  const h52Start=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.requestMultiscaleHydrology());
  assert.ok(['running','ready'].includes(h52Start.state));
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB
    .getMultiscaleHydrologyStatus().state==='ready',undefined,{timeout:45000});
  const h52=await page.evaluate(()=>({
    state:window.AFTERFALL_EARTH_LAB.getMultiscaleHydrologyStatus(),
    summary:window.AFTERFALL_EARTH_LAB.getMultiscaleHydrologySummary(),
    month:window.AFTERFALL_EARTH_LAB.getMultiscaleHydrologyMonth(6),
    gates:window.AFTERFALL_EARTH_LAB.getMultiscaleHydrologyGates(6)
  }));
  assert.equal(h52.summary.revision,'A.3.9.1.3.4.3.H.5.2');
  assert.equal(h52.summary.parentSpanKm,64);
  assert.equal(h52.summary.childSpanKm,32);
  assert.equal(h52.summary.childClusters,4);
  assert.equal(h52.summary.externalParentBoundaryFluxKnown,false);
  assert.equal(h52.summary.physicalWaterMeshes,false);
  assert.ok(h52.summary.maxChildBudgetRelativeError<1e-10);
  assert.ok(h52.summary.maxExternalBudgetRelativeError<1e-10);
  assert.ok(h52.month.externalInletM3>=0);
  assert.ok(h52.gates.every(g=>g.modeledInflowM3s>=0));
  assert.match(await page.locator('#h52Info').textContent(),/Utenfor 64 km/);
  assert.ok((await page.evaluate(()=>document.querySelector('canvas')?.width))>0);
  await page.screenshot({path:'diagnostic-output/earth-h52-browser.png'});
  console.log('H52 nested catchment:',JSON.stringify({
    status:h52.state,summary:h52.summary,monthJune:h52.month
  }));
  // H.5.2.1: genuine regional volumetric seam transfers in a Web Worker.
  await page.locator('#h521').click();
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB
    .getInterregionalHydrologyStatus().state==='ready',undefined,{timeout:60000});
  const regionalH521=await page.evaluate(()=>({
    status:window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyStatus(),
    summary:window.AFTERFALL_EARTH_LAB.getInterregionalHydrologySummary(),
    month:window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyMonth(6),
    seams:window.AFTERFALL_EARTH_LAB.getInterregionalSeams(6)
  }));
  assert.equal(regionalH521.summary.revision,'A.3.9.1.3.4.3.H.5.2.1');
  assert.equal(regionalH521.summary.parentSpanKm,128);
  assert.equal(regionalH521.summary.regionalSideKm,64);
  assert.equal(regionalH521.summary.regionCount,4);
  assert.equal(regionalH521.summary.internalSeamTerminals,0);
  assert.ok(regionalH521.summary.monthlyMaxRegionRelativeError<1e-10);
  assert.equal(regionalH521.summary.enclosingParentBoundaryStillOpen,true);
  assert.equal(regionalH521.summary.noPhysicalRiverMeshes,true);
  assert.match(await page.locator('#h521Info').textContent(),/Utenfor 128 km/);
  await page.locator('#h521wet').click();
  await page.waitForFunction(()=>{
    const s=window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyStatus();
    const m=window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyMonth(6);
    return s.state==='ready'&&s.referenceMode===true&&m?.localRunoffM3>0;
  },undefined,{timeout:60000});
  const wetH521=await page.evaluate(()=>({
    status:window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyStatus(),
    month:window.AFTERFALL_EARTH_LAB.getInterregionalHydrologyMonth(6)
  }));
  assert.ok(wetH521.month.positiveSeamLinks>0);
  assert.ok(wetH521.month.internalIncomingTransfersM3>0);
  assert.ok(wetH521.month.maxClusterBudgetError<1e-10);
  assert.match(await page.locator('#h521Info').textContent(),/REFERANSEFELT/);
  await page.screenshot({path:'diagnostic-output/earth-h521-regions.png'});
  console.log('H521 cross-region water accounting:',JSON.stringify({
    local:regionalH521.month,wetReference:wetH521.month,
    summary:regionalH521.summary
  }));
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
  await broken.goto(`http://127.0.0.1:${TEST_PORT}/cube-sphere/earth-lab/index.html`,{waitUntil:'domcontentloaded',timeout:30000});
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
