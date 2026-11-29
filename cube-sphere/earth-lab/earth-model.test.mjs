import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EARTH_LAB_REV,EARTH_SEED,R,CHUNK_METERS,EDIT_TARGET_METERS,faceDirection,faceCoords,
  directionAt,greatCircleMeters,createTangentFrame,directionFromTangent,
  worldToTangent,terrainSample,terrainHeight,chooseSpawn,
  selectTiles,tileMesh,meshGroundY,profile,survey,continentalReliefSurvey,localMoveDelta
} from './earth-model.mjs';

const close=(a,b,tol,label='value')=>assert.ok(Math.abs(a-b)<=tol,`${label}: ${a} vs ${b}, tol ${tol}`);

test('S01: Earth-size planet is isolated from the legacy world',()=>{
  const p=profile();
  assert.equal(p.planet.radiusMeters,6371000);
  assert.equal(R,6371000);
  assert.equal(EARTH_SEED,206414);
  assert.equal(p.activeLivePlanetUnchanged,true);
  assert.equal(CHUNK_METERS,64);
  assert.equal(EDIT_TARGET_METERS,.1);
  assert.match(EARTH_LAB_REV,/3\.4\.2$/);
});

test('S02: cube-sphere face coordinates are continuous and invertible',()=>{
  for(const face of ['+X','-X','+Y','-Y','+Z','-Z']){
    for(const u of [-1,-.6,0,.6,1])for(const v of [-1,-.5,0,.5,1]){
      const d=faceDirection(face,u,v),f=faceCoords(d),back=faceDirection(f.face,f.u,f.v);
      close(Math.hypot(...d),1,1e-14,'unit sphere');
      close(greatCircleMeters(d,back),0,1e-8,'face inverse arc meters');
    }
  }
  const lhs=faceDirection('+X',1,.4),rhs=faceDirection('-Z',-1,.4);
  close(greatCircleMeters(lhs,rhs),0,1e-8,'cube-face seam');
});

test('S03: physical Earth curvature, local player frame and inverse mapping',()=>{
  const f=createTangentFrame(directionAt(34,21));
  for(const [x,z] of [[0,0],[100,0],[5000,0],[3000,4000],[8500,-6000]]){
    const d=directionFromTangent(f,x,z),p=worldToTangent(f,d,0);
    close(Math.hypot(...d),1,1e-14,'radial unit');
    const scaled=Math.hypot(x,z),expectedDrop=R*(1-1/Math.sqrt(1+(scaled/R)**2));
    close(p[1],-expectedDrop,1e-7,'Earth radial drop');
    close(p[0],x/Math.sqrt(1+(scaled/R)**2),1e-6,'local east');
    close(p[2],z/Math.sqrt(1+(scaled/R)**2),1e-6,'local north');
  }
});

test('S04: deterministic continents retain sufficient lowland for later biomes',()=>{
  const a=survey(2048),b=survey(2048);
  assert.deepEqual(a,b);
  assert.ok(a.landFraction>.34&&a.landFraction<.50,JSON.stringify(a));
  assert.ok(a.mountainFractionOfLand<.35,JSON.stringify(a));
  assert.equal(a.total,a.land+a.ocean);
  assert.equal(a.land,a.highMountain+a.highland+a.hills+a.lowland);
  for(let i=0;i<500;i++){
    const d=directionAt(-85+170*i/499,-180+360*((i*71)%499)/499);
    const t=terrainSample(d);
    assert.ok(Number.isFinite(t.heightMeters));
    assert.ok(t.heightMeters<=9000);
    if(t.land)assert.ok(t.heightMeters>0);else assert.ok(t.heightMeters<0);
    close(terrainHeight(d),t.heightMeters,1e-9);
  }
});

test('S05: spawn is above sea and has reasonable regional slope',()=>{
  const s=chooseSpawn();
  assert.ok(s.heightMeters>0&&s.heightMeters<650);
  assert.ok(s.slope<.22);
  close(Math.hypot(...s.direction),1,1e-14);
});

test('S06: tangent quadtree fully partitions the player neighborhood',()=>{
  for(const [px,pz] of [[0,0],[175,130],[1200,-800]]){
    const tiles=selectTiles(px,pz);
    assert.ok(tiles.length>0&&tiles.length<2500,'tile budget '+tiles.length);
    assert.ok(tiles.some(t=>t.size===64&&t.x<=px&&px<=t.x+64&&t.z<=pz&&pz<=t.z+64));
    for(let k=0;k<70;k++){
      const x=px-2700+k*79.871,z=pz-2400+(k*53.377)%4800;
      const count=tiles.filter(t=>x>t.x+1e-4&&x<t.x+t.size-1e-4&&z>t.z+1e-4&&z<t.z+t.size-1e-4).length;
      assert.equal(count,1,`gap or overlap at (${x},${z}), count=${count}`);
    }
  }
});

test('S07: shared vertices match between neighboring local chunks',()=>{
  const f=createTangentFrame(chooseSpawn().direction);
  const a=tileMesh(f,{x:0,z:0,size:64,id:'a'},8);
  const b=tileMesh(f,{x:64,z:0,size:64,id:'b'},8);
  for(let j=0;j<=8;j++){
    const ia=3*(j*9+8),ib=3*j*9;
    for(let c=0;c<3;c++)close(a.vertices[ia+c],b.vertices[ib+c],1e-7,'shared vertex');
  }
  assert.equal(a.indices.length,8*8*6);
  for(const [x,z] of [[8,8],[17,17],[32,31],[40,50]]){
    const y=meshGroundY(a,x,z);
    assert.ok(Number.isFinite(y),'collision mesh sample');
    const exact=worldToTangent(f,directionFromTangent(f,x,z),terrainHeight(directionFromTangent(f,x,z)))[1];
    assert.ok(Math.abs(y-exact)<3,'near collision vs analytic surface: '+(y-exact));
  }
  assert.equal(meshGroundY(a,100,10),null);
});

test('S08: negative input and invalid mesh resolution rejected',()=>{
  assert.throws(()=>faceDirection('+X',2,0));
  assert.throws(()=>directionFromTangent(createTangentFrame([1,0,0]),NaN,0));
  assert.throws(()=>selectTiles(NaN,0));
  assert.throws(()=>tileMesh(createTangentFrame([1,0,0]),{x:0,z:0,size:64},1));
});

test('S09: continental mountain footprint is measured with equal-area weighting',()=>{
  const a=continentalReliefSurvey(2048),b=continentalReliefSurvey(2048);
  assert.deepEqual(a,b);
  assert.equal(a.continents.length,3);
  assert.equal(a.continents.reduce((s,r)=>s+r.landCells,0)+Math.round(a.oceanFraction*2048),2048);
  for(const r of a.continents){
    assert.ok(r.landCells>0);
    assert.ok(r.lowlandShare>=0&&r.lowlandShare<=1);
    assert.ok(r.mountainFootprintShare>=0&&r.mountainFootprintShare<=1);
  }
  assert.ok(a.globalHighMountainFraction<.35);
  console.log('Continent relief baseline',JSON.stringify({
    landPct:(100*a.landFraction).toFixed(1),
    highMountainPctLand:(100*a.globalHighMountainFraction).toFixed(1),
    mountainFootprintPctLand:(100*a.globalMountainFootprintFraction).toFixed(1),
    continents:a.continents.map(r=>({
      id:r.id,highMountainPct:(100*r.highMountainShare).toFixed(1),
      mountainFootprintPct:(100*r.mountainFootprintShare).toFixed(1),
      lowlandPct:(100*r.lowlandShare).toFixed(1)}))
  }));
});

test('S10: near player grid boundary never rejects valid local 64 m ground samples',()=>{
  const frame=createTangentFrame(chooseSpawn().direction);
  const tiles=[];
  for(const tz of [-64,0])for(const tx of [-64,0]){
    tiles.push(tileMesh(frame,{x:tx,z:tz,size:64,id:tx+':'+tz},8));
  }
  for(const [x,z] of [[0,0],[.001,0],[0,.001],[-.001,0],[0,-.001],[.1,0],[0,-.1],[1,1],[-1,-1]]){
    const ground=tiles.map(tile=>meshGroundY(tile,x,z)).filter(y=>y!==null);
    assert.ok(ground.length>0,'no mesh support at local '+x+','+z);
    assert.ok(ground.every(Number.isFinite));
    const variation=Math.max(...ground)-Math.min(...ground);
    assert.ok(variation<.15,'tile seam collision height mismatch: '+variation);
  }
});

test('S11: movement vectors must be finite, precise and directionally correct',()=>{
  const speed=2.8,dt=.0167;
  const w=localMoveDelta(0,1,0,speed,dt);
  const s=localMoveDelta(0,-1,0,speed,dt);
  const a=localMoveDelta(-1,0,0,speed,dt);
  const d=localMoveDelta(1,0,0,speed,dt);
  close(w.dx,0,1e-12);close(w.dz,speed*dt,1e-12);
  close(s.dx,0,1e-12);close(s.dz,-speed*dt,1e-12);
  close(a.dx,-speed*dt,1e-12);close(a.dz,0,1e-12);
  close(d.dx,speed*dt,1e-12);close(d.dz,0,1e-12);
  for(const yaw of [-Math.PI,-.5,0,.5,Math.PI,Math.PI*1.75]){
    for(const strafe of [-1,0,1])for(const forward of [-1,0,1]){
      const delta=localMoveDelta(strafe,forward,yaw,speed,dt);
      assert.ok(Number.isFinite(delta.dx)&&Number.isFinite(delta.dz));
      assert.ok(Math.hypot(delta.dx,delta.dz)<=speed*dt+1e-12);
    }
  }
  assert.throws(()=>localMoveDelta(0,1,NaN,speed,dt));
});
