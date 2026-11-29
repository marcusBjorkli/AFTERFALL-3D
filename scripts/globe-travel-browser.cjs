const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--disable-gpu-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1240,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push('page: '+e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push('console: '+msg.text())});
  const three=fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',r=>r.fulfill({status:200,contentType:'application/javascript',body:three}));
  const port=Number(process.env.EARTHLAB_TEST_PORT||8765);
  await page.goto(`http://127.0.0.1:${port}/cube-sphere/earth-lab/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB&&document.getElementById('enter')?.disabled===false,{timeout:90000});
  await page.locator('#enter').click();
  await page.locator('#toggleGlobe').click();
  await page.waitForTimeout(250);
  const canvas=page.locator('canvas').first();
  const bounds=await canvas.boundingBox();
  await page.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  const selected=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getGlobeTravelState());
  assert.ok(['selected','invalid'].includes(selected.state),'Click must select a point on globe: '+JSON.stringify(selected));
  assert.ok(Array.isArray(selected.selected.direction));
  const before=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.getPlayer());
  const direction=await page.evaluate(async()=>{
    const modulePath=new URL('earth-model.mjs',document.baseURI).href;
    const {directionAt,terrainSample}=await import(modulePath);
    const origin=window.AFTERFALL_EARTH_LAB.getPlayer().direction;
    let match=null;
    for(let lat=-70;lat<=70&&!match;lat+=10)
      for(let lon=-180;lon<=180;lon+=10){
        const d=directionAt(lat,lon);
        if(terrainSample(d).land&&d.reduce((s,x,i)=>s+x*origin[i],0)<.995){match=d;break}
      }
    return match;
  });
  assert.ok(direction,'Need a different dry land destination');
  const result=await page.evaluate(d=>window.AFTERFALL_EARTH_LAB.chooseGlobeTravelPoint(d),direction);
  assert.equal(result.valid,true);
  const travel=await page.evaluate(()=>window.AFTERFALL_EARTH_LAB.travelToSelectedGlobePoint());
  assert.equal(travel.success,true);
  await page.waitForFunction(()=>window.AFTERFALL_EARTH_LAB.getGlobeTravelState().state==='arrived',undefined,{timeout:60000});
  const after=await page.evaluate(()=>({
    player:window.AFTERFALL_EARTH_LAB.getPlayer(),
    travel:window.AFTERFALL_EARTH_LAB.getGlobeTravelState(),
    collision:window.AFTERFALL_EARTH_LAB.probeGround(0,0),
    profile:window.AFTERFALL_EARTH_LAB.profile()
  }));
  assert.equal(after.travel.state,'arrived');
  assert.ok(after.collision.ground);
  const cosine=before.direction.reduce((s,x,i)=>s+x*after.player.direction[i],0);
  assert.ok(cosine<.995,'Player geographic position must change');
  assert.equal(after.profile.planet.radiusMeters,6371000);
  assert.ok(after.travel.progress.loaded===after.travel.progress.total);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'diagnostic-output/globe-travel-review.png'});
  console.log('PASS_GLOBE_CLICK_AND_TRAVEL',JSON.stringify({selectedClick:selected.selected,final:after.travel,cosine,collision:after.collision.ground}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
