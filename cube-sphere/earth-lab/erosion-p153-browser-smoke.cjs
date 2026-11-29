/* P1.5 hydrology-first erosion pilot – browser + module-worker integration.
 * Tests the actual worker-backed H.5.2.1 128km → 32km monthly receiver DAG.
 */
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs');
const assert=require('node:assert/strict');
const port=Number(process.env.EARTHLAB_TEST_PORT||38748);
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 const errors=[],page=await browser.newPage({viewport:{width:1280,height:720}});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
 const three=path.resolve(process.cwd(),'node_modules/three/build/three.module.js');
 await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
  route=>route.fulfill({status:200,contentType:'application/javascript',
    body:fs.readFileSync(three)}));
 try{
   await page.goto('http://127.0.0.1:'+port+'/cube-sphere/earth-lab/index.html',
     {waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.runAudit()?.collisionReady===true,
     null,{timeout:90000});
   const api=await page.evaluate(()=>{
     const a=window.AFTERFALL_EARTH_LAB;
     return {pipeline:a.requestPipelineAudit?.(),
       fov:a.getFirstPersonCamera?.().verticalDegrees,
       active:a.getStreaming?.().active,
       status:a.getErosionPilotStatus?.()};
   });
   assert.equal(api.fov,55);
   assert.equal(api.status?.state,'idle');
   assert.ok(api.active>0);
   assert.equal(api.pipeline?.erosion?.regionalIncisionPilotImplemented,true);
   assert.equal(api.pipeline?.erosion?.globallyApplied,false);
   await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.requestErosionPilot({globalInletReference:true}));
   await page.waitForFunction(()=>{
     const state=window.AFTERFALL_EARTH_LAB?.getErosionPilotStatus?.();
     return state?.state==='ready'||state?.state==='error';
   },null,{timeout:240000,polling:1000});
   // Global geometry is built lazily: actually enter globe mode before
   // asserting sampling resolution and radial landform variation.
   await page.evaluate(()=>document.getElementById('toggleGlobe').click());
   await page.waitForFunction(()=>
     window.AFTERFALL_EARTH_LAB?.getGlobeReliefPreview()?.sampledGlobeVertices>0,
     null,{timeout:90000});
   const out=await page.evaluate(()=>{
     const a=window.AFTERFALL_EARTH_LAB;
     return {status:a.getErosionPilotStatus(),
       global:a.getGlobalHydrologyCoupling(),
       regional:a.getRegionalHydrologyHandoff(),
       boundary:a.getPlanetaryBoundaryGates(),
       ownership:a.getRunoffOwnershipAudit(),
       terrain:a.runGlobalTerrainCoverage(),
       globe:a.getGlobeReliefPreview(),
       summary:a.getErosionPilotSummary(),
       cross:a.getErosionPilotCrossSection(),
       profile:a.profile(),
       fov:a.getFirstPersonCamera().verticalDegrees};
   });
   assert.equal(out.status.state,'ready',JSON.stringify(out.status));
   assert.equal(out.summary.revision,'AF.EG.P1.5.4');
   assert.equal(out.summary.integration,'H.5.2.1 nested monthly modeled discharge');
   assert.equal(out.summary.hierarchicalRegionalFluxVerified,true);
   assert.equal(out.boundary.revision,'AF.HYDRO.P1.5.3.PLANET-GATES');
   assert.equal(out.ownership.revision,'AF.HYDRO.P1.5.4.SOURCE-OWNERSHIP');
   assert.ok(out.ownership.provenExternalLandNodes>0);
   assert.equal(out.ownership.all12MonthsConserved,true);
   assert.equal(out.ownership.importedToRegionalRunoff,false);
   assert.equal(out.ownership.globallyDownscaled,false);
   assert.ok(out.ownership.month.relativeMassClassificationError<1e-9);
   assert.equal(out.terrain.revision,'AF.TERRAIN.COVERAGE.P1.5.4');
   assert.ok(out.terrain.geologicalLandCoverageFraction>.80);
   assert.ok(out.terrain.strongRegionalReliefFraction>.50);
   assert.ok(out.terrain.geologicalElevationSpreadP10P90Meters>300);
   assert.ok(out.globe.sampledGlobeVertices>25000);
   assert.ok(out.globe.radialReliefDisplayed>.01);
   assert.equal(out.boundary.authoritative250mRivers,false);
   assert.equal(out.boundary.sourceOwnershipResolved,false);
   assert.equal(out.boundary.importedInto256KmModel,false);
   assert.ok(out.boundary.month.relativeCoarseWaterBudgetError<1e-8);
   assert.ok(out.boundary.enteringEdges>0);
   assert.ok(out.boundary.candidateInletCount>0);
   assert.ok(out.boundary.month.boundaryIncomingM3>1e6);
   assert.ok(out.boundary.month.physicallyMatchedCandidateM3>1e6);
   assert.ok(out.boundary.gates.some(g=>g.modeledCoarseIncomingM3s>0));
   assert.equal(out.regional.revision,'AF.HYDRO.HIERARCHICAL.P1.5.2');
   assert.equal(out.regional.outerSpanKm,256);
   assert.equal(out.regional.middleSpanKm,128);
   assert.equal(out.regional.childSpanKm,32);
   assert.ok(out.regional.outerPerimeterGateCount>0);
   assert.equal(out.regional.outer128KmInflowFrom256KmResolved,true);
   assert.equal(out.regional.local32KmInflowFrom128KmResolved,true);
   assert.equal(out.regional.outer256KmInflowResolved,false);
   assert.equal(out.regional.waterFromGlobal313KmGraphInjected,false);
   assert.ok(out.regional.month.outerSuppliedM3>=0);
   // Global inlet reference is a coarse guide, not necessarily a wet
   // 256→128km regional inlet; the two models are still separate.
   assert.ok(out.regional.month.intermediateReceivedM3>=0);
   assert.ok(out.regional.gates.length>0);
   assert.ok(out.regional.maxRelativeHandoffError<1e-9);
   assert.ok(out.regional.maxRelativeNestedBudgetError<1e-9);
   assert.ok(out.regional.gates.length>0);
   assert.equal(out.summary.planetaryGlobalFluxAuditVerified,true);
   assert.equal(out.summary.planetaryAuditRegions,96);
   assert.ok(out.global.globalWaterBudgetClosed);
   assert.equal(out.global.regionCount,96);
   assert.equal(out.global.interiorBoundaryTerminals,0);
   assert.ok(out.global.crossRegionEdges>0&&out.global.crossCubeFaceEdges>0);
   assert.ok(out.global.month.maxRegionalRelativeError<1e-9);
   assert.ok(out.global.month.globalRelativeError<1e-9);
   assert.equal(out.global.external128KmInflowRemappedTo250m,false);
   assert.equal(out.global.globalErosionApplied,false);
   assert.equal(out.summary.preErosionReceiverGraph,true);
   assert.equal(out.summary.calibratedDischargeApplied,true);
   assert.equal(out.summary.globallyApplied,false);
   assert.equal(out.summary.surfaceHeightAppliedToMainWorld,false);
   assert.equal(out.summary.crossRegionBoundaryFluxResolved,false);
   assert.equal(out.summary.sedimentTransportLedgerImplemented,true);
   assert.equal(out.summary.sedimentDepositionImplemented,false);
   assert.ok(out.summary.sedimentBudgetRelativeError<1e-9);
   assert.ok(out.summary.channelReaches>=0);
   assert.equal(out.cross.length,17);
   assert.equal(out.fov,55);
   assert.equal(out.profile.planet.radiusMeters,6371000);
   assert.deepEqual(errors,[]);
   console.log('P1.5.4 GLOBAL RELIEF + SOURCE OWNERSHIP WORKER PASS',JSON.stringify({
     channelReaches:out.summary.channelReaches,incisedNodes:out.summary.incisedNodes,
     maxIncisionMeters:out.summary.maxIncisionMeters,
     sedimentBudgetRelativeError:out.summary.sedimentBudgetRelativeError,
     H521:out.summary.integration,globalRegions:out.global.regionCount,
     outer256To128Gates:out.regional.outerPerimeterGateCount,
     outerMonthlyM3:out.regional.month.outerSuppliedM3,
     middleMonthlyM3:out.regional.month.intermediateReceivedM3,
     inner32MonthlyM3:out.regional.month.inner32KmReceivedM3,
     matchedCandidateGates:out.boundary.candidateInletCount,
     globalEnteringEdges:out.boundary.enteringEdges,
     globalIncomingM3:out.boundary.month.boundaryIncomingM3,
     mappedGlobalM3:out.boundary.month.physicallyMatchedCandidateM3,
     globalCrossEdges:out.global.crossRegionEdges,
     maxRegionalError:out.global.month.maxRegionalRelativeError,
     globalWorldUnaffected:true,
     duration:out.status.stage
   }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
