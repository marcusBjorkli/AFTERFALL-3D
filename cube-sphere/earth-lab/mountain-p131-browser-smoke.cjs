/* P1.3.1: actual WebGL terrain seam-stitching regression.
 * EARTHLAB_TEST_PORT must point to this exact worktree.
 * Screenshots are diagnostics, not generated or edited reference art.
 */
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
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
  assert.ok(fs.existsSync(three));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',route=>
    route.fulfill({status:200,contentType:'application/javascript',body:fs.readFileSync(three)}));
  await page.goto('http://127.0.0.1:'+port+'/cube-sphere/earth-lab/index.html',
    {waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB?.runAudit()?.collisionReady===true,
    null,{timeout:90000});
  await page.waitForFunction(()=>!document.getElementById('enter').disabled,null,{timeout:90000});
  await page.click('#enter');
  const api='window.AFTERFALL_EARTH_LAB';
  const landscape=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToRuggedMountainVista());
  assert.equal(landscape.success,true,JSON.stringify(landscape));
  assert.ok(landscape.verticalReliefMeters>900,JSON.stringify(landscape));
  assert.ok(landscape.distanceFromRidgeMeters<28500);
  await page.waitForFunction(()=>['arrived','error'].includes(
    window.AFTERFALL_EARTH_LAB.getMountainViewStatus().state),
    null,{timeout:90000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getStreaming().pending===0,
    null,{timeout:110000});
  await page.waitForTimeout(400);
  const report=await page.evaluate(()=>({
    mountain:window.AFTERFALL_EARTH_LAB.getMountainViewStatus(),
    player:window.AFTERFALL_EARTH_LAB.getPlayer(),
    ground:window.AFTERFALL_EARTH_LAB.probeGround(0,0),
    streaming:window.AFTERFALL_EARTH_LAB.getStreaming(),
    profile:window.AFTERFALL_EARTH_LAB.runAudit().profile
  }));
  const seams=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getTerrainSeamStatus());
  assert.equal(seams.revision,'AF.LOD.SEAMS.P1.3.1');
  assert.equal(seams.skirtTriangles,0,'No hidden vertical skirts should remain');
  assert.ok(seams.activeTiles>10);
  assert.ok(seams.stitchedCells>0,'Expected actual fine/coarse border stitching');
  assert.ok(seams.addedEdgeVertices>0,'Expected shared neighbor edge samples');
  assert.equal(report.mountain.state,'arrived');
  assert.equal(report.profile.planet.radiusMeters,6371000);
  assert.ok(report.ground.ground!==null);
  assert.ok(Math.abs(report.ground.ground.y-report.ground.analytic)<3);
  const out=path.resolve(process.cwd(),'diagnostic-output');fs.mkdirSync(out,{recursive:true});
  await page.addStyleTag({content:'#hud,#inspectionPanel{display:none!important}'});
  await page.screenshot({path:path.join(out,'mountain-p131-vista.png')});
  if(process.env.P13_VISTA_ONLY==='1'){
    assert.deepEqual(errors,[]);
    console.log('P1.3.1 vista PASS',JSON.stringify({
      height:report.mountain.viewpointElevationMeters,
      ridge:report.mountain.ridgeElevationMeters,
      relief:report.mountain.verticalReliefMeters,
      distance:report.mountain.distanceFromRidgeMeters,
      likelyVisible:report.mountain.lineOfSightLikely,
      screenshot:'diagnostic-output/mountain-p131-vista.png'
    }));
    return;
  }
  const userPoint=await page.evaluate(()=>{
    const lat=40.745*Math.PI/180,lon=4.824*Math.PI/180;
    const direction=[Math.cos(lat)*Math.cos(lon),Math.sin(lat),Math.cos(lat)*Math.sin(lon)];
    const a=window.AFTERFALL_EARTH_LAB.chooseGlobeTravelPoint(direction);
    if(!a.valid)return {success:false,reason:a.reason};
    return window.AFTERFALL_EARTH_LAB.travelToSelectedGlobePoint();
  });
  assert.equal(userPoint.success,true,JSON.stringify(userPoint));
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getGlobeTravelState().state==='arrived',
    null,{timeout:90000});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getStreaming().pending===0,
    null,{timeout:110000});
  await page.waitForTimeout(300);
  await page.screenshot({path:path.join(out,'mountain-p131-original-location.png')});
  assert.deepEqual(errors,[]);
  console.log('P1.3.1 WebGL PASS',JSON.stringify({
    vistaHeight:report.mountain.viewpointElevationMeters,
    ridgeHeight:report.mountain.ridgeElevationMeters,
    relief:report.mountain.verticalReliefMeters,
    distance:report.mountain.distanceFromRidgeMeters,
    probableSight:report.mountain.lineOfSightLikely,
    active:report.streaming.active,seed:report.profile.seed,
    seamStitchedCells:seams.stitchedCells,addedEdgeVertices:seams.addedEdgeVertices,
    skirtTriangles:seams.skirtTriangles,
    originalLocationElevation:userPoint.selected?.elevationMeters,
    screenshots:['mountain-p131-vista.png','mountain-p131-original-location.png']
  }));
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
