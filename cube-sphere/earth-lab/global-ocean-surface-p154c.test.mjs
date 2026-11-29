import test from 'node:test';
import assert from 'node:assert/strict';
import {
  oceanRenderRadius,oceanVisibilitySurvey,selectOceanTiles,
  buildOceanTileGeometry,OCEAN_SURFACE_CONFIG
} from './global-ocean-surface-p154c.mjs';
import {buildCoastalLandmarkCatalog,chooseCoastalLanding}
 from './coastal-travel-p154c.mjs';
import {directionAt,createTangentFrame,terrainHeight,
 terrainSample,R} from './earth-model.mjs';

const catalogs=buildCoastalLandmarkCatalog();
const shore=chooseCoastalLanding(directionAt(28,17),{catalog:catalogs});
test('C01: deterministic shoreline land destinations with measured adjacent ocean',()=>{
 assert.ok(catalogs.length>=4);
 assert.equal(shore.success,true);
 assert.equal(shore.coastalLandGeographicallyVerified,undefined);
 assert.ok(shore.verifiedSeaNextToLand);
 assert.ok(shore.elevationMeters>0&&shore.elevationMeters<451);
 assert.ok(shore.distanceToCoastMeters<5000);
 assert.equal(terrainSample(shore.direction).land,true);
 assert.equal(terrainSample(shore.seaDirection).land,false);
 assert.ok(terrainHeight(shore.seaDirection)<0);
 assert.equal(shore.waterLevelMeters,0);
 assert.equal(chooseCoastalLanding(directionAt(28,17),{catalog:catalogs}).id,shore.id);
});
test('C02: physically curved sea radius depends on real eye height and mobile limits',()=>{
 assert.ok(oceanRenderRadius(1.72)>15000);
 assert.ok(oceanRenderRadius(2000)>170000);
 assert.ok(oceanRenderRadius(3500,{touch:true})<=130000);
 assert.equal(OCEAN_SURFACE_CONFIG.seaLevelMeters,0);
 assert.throws(()=>oceanRenderRadius(NaN),TypeError);
});
test('C03: selected shore renders geocentric water surface while inland does not',()=>{
 const frame=createTangentFrame(shore.direction);
 const survey=oceanVisibilitySurvey(frame,shore.elevationMeters+1.72);
 assert.ok(survey.seaSamples>0,'Sea must be inside coast visibility horizon');
 const r=selectOceanTiles(frame,shore.elevationMeters+1.72);
 assert.ok(r.tiles.length>0&&r.tiles.length<400,r.tiles.length);
 assert.ok(r.tiles.some(t=>t.distance<10000));
 const g=r.tiles.map(t=>buildOceanTileGeometry(frame,t)).find(x=>x.wetTriangleCount>0);
 assert.ok(g);
 assert.ok(g.positions.length>0&&g.indices.length>0);
 assert.equal(g.waterLevelMeters,0);
 assert.equal(g.allVerticesOnPhysicalSeaLevel,true);
 assert.equal(g.waterPhysicsEnabled,false);
 const f=frame;
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 for(let i=0;i<g.positions.length;i+=3){
  const ecef=f.direction.map((v,j)=>v*(R+g.positions[i+1])+
    f.east[j]*g.positions[i]+f.north[j]*g.positions[i+2]);
  assert.ok(Math.abs(Math.hypot(...ecef)-R)<.06);
 }
 console.log('C03 SHORE WATER',JSON.stringify({viewKm:r.survey.renderRadiusMeters/1000,
  tiles:r.tiles.length,wet:g.wetTriangleCount,clipped:g.shorelineClippedTriangleCount}));
});
test('C04: all-land and polar geometries never spawn artificial inland ocean',()=>{
 const high=createTangentFrame(directionAt(28,17));
 const r=selectOceanTiles(high,100);
 assert.equal(r.survey.oceanWithinVisibleHorizon,false);
 assert.equal(r.tiles.length,0);
 assert.throws(()=>buildOceanTileGeometry(null,{x:0,z:0,size:1024},{segments:0}),RangeError);
});
