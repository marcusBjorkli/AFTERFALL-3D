import test from 'node:test';
import assert from 'node:assert/strict';
import {auditTerrainPerspective,auditGlobalPerspectiveCoverage,P154A_REFERENCE_SITES}
 from './terrain-perspective-audit-p154a.mjs';
import {mesoscaleGeomorphology,MESOSCALE_PROFILE}
 from './mesoscale-geomorphology-p154a.mjs';
import {directionAt,terrainSample,terrainHeight,faceCoords,faceDirection,
 preErosionTerrainHeight,R,EARTH_SEED} from './earth-model.mjs';
test('PA01: reported 3 formerly flat screenshots now have large physical near- and mid-distance land relief',()=>{
 const summaries=P154A_REFERENCE_SITES.map(s=>auditTerrainPerspective(s));
 assert.equal(summaries.length,3);
 const thresholds=[1000,700,650];
 summaries.forEach((m,i)=>{
  assert.ok(m.centerLand,'Reference image land '+i);
  assert.ok(m.ringElevationSpreadMeters.find(x=>x.radiusMeters===8000).elevationRangeMeters>
    thresholds[i],JSON.stringify(m.ringElevationSpreadMeters));
  assert.ok(m.largestVisibleUpliftMeters>200);
  assert.equal(m.hydrologicErosionApplied,false);
 });
 assert.ok(summaries[1].bearingFractionWithOver1DegreeSilhouette>=.4);
 assert.ok(summaries[2].bearingFractionWithOver1DegreeSilhouette>=.12);
 assert.ok(summaries[0].bearingFractionWithOver1DegreeSilhouette>=.08);
 console.log('P1.5.4A visible skyline report',summaries.map(s=>({
  lat:s.latitude,lon:s.longitude,physicalMeters:s.centerHeightMeters,
  visibleOver1Deg:100*s.bearingFractionWithOver1DegreeSilhouette,
  relief8km:s.ringElevationSpreadMeters.find(r=>r.radiusMeters===8000).elevationRangeMeters
 })));
});
test('PA02: mesoscale geology is continuous at planet seams, polar axes and independent of tiles',()=>{
 for(const p of [directionAt(45,45),directionAt(-45,-135),
  directionAt(90,0),directionAt(-90,65),directionAt(48.034,-18.254)]){
  const f=faceCoords(p),q=faceDirection(f.face,f.u,f.v);
  const a=mesoscaleGeomorphology(p),b=mesoscaleGeomorphology(q);
  assert.ok(Math.abs(a.meters-b.meters)<1e-6);
  assert.ok(Math.abs(terrainHeight(p)-terrainHeight(q))<.003);
  const s=terrainSample(p);
  assert.equal(s.heightMeters,preErosionTerrainHeight(p));
  if(s.land){assert.ok(s.heightMeters>0&&s.heightMeters<=9000)}
  else assert.ok(s.heightMeters<0);
 }
 assert.equal(MESOSCALE_PROFILE.physical,true);
 assert.equal(MESOSCALE_PROFILE.hydrologicIncision,false);
 assert.equal(EARTH_SEED,206414);assert.equal(R,6371000);
});
test('PA03: invalid camera audit and geodetic directions are rejected',()=>{
 assert.throws(()=>auditTerrainPerspective({latitude:91,longitude:8}),RangeError);
 assert.throws(()=>auditTerrainPerspective({latitude:3,longitude:4,bearings:2}),RangeError);
 assert.throws(()=>auditTerrainPerspective({latitude:3,longitude:4,distances:[100,100,300]}),RangeError);
 assert.throws(()=>mesoscaleGeomorphology([0,0,0]),TypeError);
 assert.throws(()=>mesoscaleGeomorphology([NaN,1,0]),TypeError);
});
test('PA04: substantial lowlands preserved globally while broad geology has genuine 4–18km ridges',()=>{
 let land=0,overRugged=0,lowland=0;
 const n=1200,ga=Math.PI*(3-Math.sqrt(5));
 for(let i=0;i<n;i++){
  const y=1-2*(i+.5)/n,r=Math.sqrt(1-y*y),p=i*ga;
  const t=terrainSample([r*Math.cos(p),y,r*Math.sin(p)]);
  if(!t.land)continue;
  land++;
  if(t.heightMeters<850)lowland++;
  if(Math.abs(t.mesoscaleHeightMeters)>150)overRugged++;
 }
 assert.ok(lowland/land>.15,'Keep plains, valleys and accessible safe lowlands');
 assert.ok(overRugged/land>.4,'Most land needs perceptible physical geomorphology');
});

test('PA05: equal-area physical view coverage is not a misleading world altitude histogram',()=>{
 const s=auditGlobalPerspectiveCoverage({samples:180,bearings:16});
 assert.equal(s.equalAreaSamples,180);
 assert.ok(s.landViewpoints>=60);
 assert.ok(s.risingSkylineViewpointFraction>.90,s.risingSkylineViewpointFraction);
 assert.ok(s.physical8KmReliefOver400mFraction>.85);
 assert.ok(s.physicallyFlatOrNonRisingViewpointCount>0,
   'Natural plains, plateaus or ridge-tops must be reported, not hidden');
 assert.equal(s.allLandRequiredToLookMountainous,false);
 assert.equal(s.actualWaterErosion,false);
 assert.throws(()=>auditGlobalPerspectiveCoverage({samples:20}),RangeError);
 console.log('GLOBAL P154A PERSPECTIVE COVERAGE',JSON.stringify(s));
});
