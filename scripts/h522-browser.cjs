const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,args:[
  '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox'
 ]});
 try{
  const page=await browser.newPage({viewport:{width:1240,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push('page: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text())});
  const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
    r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
  const port=Number(process.env.EARTHLAB_TEST_PORT||38746);
  await page.goto('http://127.0.0.1:'+port+'/cube-sphere/earth-lab/index.html',
    {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB&&
    document.getElementById('enter')?.disabled===false,{timeout:90000});
  await page.locator('#enter').click();
  await page.evaluate(()=>{
    const d=[0.26279416561381835,0.8409413299642188,-0.47302949810487305];
    const result=window.AFTERFALL_EARTH_LAB.chooseGlobeTravelPoint(d);
    if(!result.valid)throw new Error('Wet test reference is not land');
    if(!window.AFTERFALL_EARTH_LAB.travelToSelectedGlobePoint().success)
      throw new Error('Travel failed');
  });
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB
    .getGlobeTravelState().state==='arrived',undefined,{timeout:30000});
  await page.locator('#h522').click();
  await page.waitForFunction(()=>{
    const status=window.AFTERFALL_EARTH_LAB.getLocalRiverCorridorStatus();
    return status?.state==='ready'||status?.state==='error';
  },undefined,{timeout:90000});
  const result=await page.evaluate(()=>({
    state:window.AFTERFALL_EARTH_LAB.getLocalRiverCorridorStatus(),
    summary:window.AFTERFALL_EARTH_LAB.getLocalRiverCorridorSummary(),
    caption:document.querySelector('#h522Info')?.textContent,
    player:window.AFTERFALL_EARTH_LAB.getPlayer(),
    movement:window.AFTERFALL_EARTH_LAB.getMoveDiagnostics()
  }));
  if(result.state.state==='error')throw new Error(result.state.error);
  assert.equal(result.summary.revision,'A.3.9.1.3.4.3.H.5.2.2');
  assert.equal(result.summary.physicalWaterMeshes,false);
  assert.equal(result.summary.terrainExcavation,false);
  assert.ok(result.summary.renderedRiverEdges>0);
  assert.ok(result.summary.seamCrossings>=0);
  assert.ok(result.summary.maxActualSegmentMeters<140);
  assert.equal(result.state.visible,true);
  assert.match(result.caption,/250 m elvekorridorer/);
  await page.screenshot({path:'diagnostic-output/h522-local-river-corridors.png'});
  await page.locator('#h522').click();
  const off=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getLocalRiverCorridorStatus());
  assert.equal(off.visible,false);
  const corridorTravel=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToLocalRiverCorridor());
  assert.equal(corridorTravel.success,true,JSON.stringify(corridorTravel));
  assert.ok(corridorTravel.monthlyDischargeM3s>=.08);
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getGlobeTravelState()
    .state==='arrived',undefined,{timeout:30000});
  const along=await page.evaluate(()=>({
    player:window.AFTERFALL_EARTH_LAB.getPlayer(),
    near:window.AFTERFALL_EARTH_LAB.probeGround(0,0).ground,
    visible:window.AFTERFALL_EARTH_LAB.getLocalRiverCorridorStatus().visible
  }));
  assert.ok(along.near,'River travel must wait for real collision tile');
  assert.equal(along.visible,true,'River visual overlay restored after rebase');
  assert.deepEqual(errors,[]);
  console.log('H522 LIVE WEBGL PASS',JSON.stringify({
    summary:result.summary,visibleAtStart:result.state.visible,hiddenAtEnd:off.visible,
    corridorTravel,positionAlongRiver:along.player
  }));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
