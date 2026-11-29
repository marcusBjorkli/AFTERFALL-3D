import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseSpawn,terrainSample,terrainHeight,directionAt,faceDirection,
  faceCoords,createTangentFrame,directionFromTangent,tileMesh,meshGroundY,
  continentalReliefSurvey,EARTH_SEED,R
} from './earth-model.mjs';
import {terrainDetailMeters,terrainGeneratorHeight,coherentPlanetNoise}
  from './terrain-generator.mjs';
import {applyErosionHeight,EROSION_GENERATOR_PROFILE} from './erosion-generator.mjs';
import {auditGenerationPipeline,pipelineContractCheck,GENERATOR_ORDER,
  WORLD_PIPELINE_REV} from './world-generation-pipeline.mjs';
import {globeDisplayRadius,GLOBE_RELIEF_VISUAL_EXAGGERATION}
  from './globe-relief-preview.mjs';

const eps=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);

test('P01: six explicit generator stages remain ordered and report incomplete stages honestly',()=>{
 const report=auditGenerationPipeline();
 assert.equal(report.revision,WORLD_PIPELINE_REV);
 assert.deepEqual(report.stageOrder,[
  'TerrainGenerator','ErosionGenerator','RiverGenerator','ClimateGenerator',
  'BiomeGenerator','VegetationGenerator'
 ]);
 assert.equal(pipelineContractCheck(report),true);
 assert.equal(report.erosion.incisionImplemented,false);
 assert.equal(report.vegetation.implemented,false);
 assert.equal(report.river.physicalWaterMeshes,false);
 assert.equal(report.seed,206414);
 assert.equal(report.radiusMeters,6371000);
});
test('P02: lowland relief has real height variation at 1–8km, not just painted biome',()=>{
 const spawn=chooseSpawn(),frame=createTangentFrame(spawn.direction);
 const one=auditGenerationPipeline({anchorDirection:spawn.direction,spanMeters:1000});
 const eight=auditGenerationPipeline({anchorDirection:spawn.direction,spanMeters:8000});
 assert.ok(one.terrain.elevationRangeMeters>1,JSON.stringify(one.terrain));
 assert.ok(eight.terrain.elevationRangeMeters>4,JSON.stringify(eight.terrain));
 assert.equal(eight.terrain.vertexHeightsAreCollisionHeights,true);
 assert.ok(eight.terrain.maximumAbsoluteSlope<2);
});
test('P03: terrain is same physical height in tile mesh and collision queries',()=>{
 const spawn=chooseSpawn(),frame=createTangentFrame(spawn.direction);
 const tile={x:-32,z:-32,size:64,id:'64:-32:-32'};
 const mesh=tileMesh(frame,tile,8);
 const hit=meshGroundY(mesh,0,0);
 const analytical=terrainHeight(spawn.direction);
 assert.ok(Math.abs(hit-analytical)<1.2,`${hit} vs ${analytical}`);
 assert.ok(mesh.vertices.every(Number.isFinite));
});
test('P04: Earth-space procedural detail is deterministic and crosses face seams',()=>{
 const d=directionAt(46,80),h=terrainHeight(d),f=faceCoords(d);
 eps(h,terrainHeight(d),1e-10);
 const d2=faceDirection(f.face,f.u,f.v);
 eps(terrainHeight(d2),h,1e-7);
 const d3=[...d].map(v=>v+1e-10),n=Math.hypot(...d3);
 const d4=d3.map(v=>v/n);
 assert.ok(Math.abs(terrainHeight(d4)-h)<.01);
 const noise=coherentPlanetNoise(d,960,992);
 eps(noise,coherentPlanetNoise(d,960,992));
});
test('P05: sea level, dry coastal mask and high peaks remain physically bounded',()=>{
 const {coastline}=Object.create(null); // no artifical terrain replacement
 const dirs=[directionAt(-87,12),directionAt(20,17),directionAt(37,-109),
   directionAt(-18,155),directionAt(0,0)];
 for(const d of dirs){
  const t=terrainSample(d);
  if(t.land)assert.ok(t.heightMeters>0&&t.heightMeters<=9000);
  else assert.ok(t.heightMeters<0);
  assert.equal(applyErosionHeight(d,t.heightMeters),t.heightMeters);
 }
 const survey=continentalReliefSurvey(2048);
 assert.ok(survey.globalHighMountainFraction<.35);
});
test('P06: globe radial relief is explicitly VISUAL ONLY and never modifies physics',()=>{
 const physical=R,visual=globeDisplayRadius(4700);
 assert.equal(physical,6371000);
 assert.equal(GLOBE_RELIEF_VISUAL_EXAGGERATION,35);
 assert.ok(visual>globeDisplayRadius(0));
 assert.ok(globeDisplayRadius(-2000)<globeDisplayRadius(0));
 assert.ok(globeDisplayRadius(4700)<3.1);
 assert.ok(globeDisplayRadius(8848.86)>globeDisplayRadius(4700),
   'Globe geometry must not truncate Everest-class relief to 4700 m');
 assert.equal(globeDisplayRadius(9500),globeDisplayRadius(9000));
 assert.throws(()=>globeDisplayRadius(Infinity),RangeError);
 assert.throws(()=>globeDisplayRadius(1200,{exaggeration:-1}),RangeError);
});
test('P07: malformed pipeline inputs fail before expensive global sampling',()=>{
 assert.throws(()=>auditGenerationPipeline({spanMeters:-10}),RangeError);
 assert.throws(()=>auditGenerationPipeline({samplesPerSide:66}),RangeError);
 assert.throws(()=>auditGenerationPipeline({anchorDirection:[0,0,0]}),RangeError);
 assert.throws(()=>coherentPlanetNoise([NaN,0,0],900),RangeError);
});
