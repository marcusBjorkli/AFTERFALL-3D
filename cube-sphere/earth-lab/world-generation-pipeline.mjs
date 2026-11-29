/* AFTERFALL Pipeline P1.5 — explicit staged generation contracts.
 * Flow-guided erosion runs as a regional, receiver-backed numerical pilot.
 * Global terrain is not modified until hydrologic inflow across the planet
 * is reconciled. River water meshes and vegetation are not implemented.
 */
import {TERRAIN_GENERATOR_PROFILE} from './terrain-generator.mjs';
import {mountainStructureDiagnostics,MOUNTAIN_GENERATOR_REV} from './mountain-generator.mjs';
import {EROSION_GENERATOR_PROFILE} from './erosion-generator.mjs';
import {chooseSpawn,createTangentFrame,directionFromTangent,terrainSample,EARTH_SEED,R} from './earth-model.mjs';
import {CLIMATE_GENERATOR_PROFILE,climateForTerrain} from './climate-generator.mjs';
import {BIOME_GENERATOR_PROFILE,biomeForClimate} from './biome-generator.mjs';
import {RIVER_GENERATOR_PROFILE,riverGeneratorState} from './river-generator.mjs';
import {VEGETATION_GENERATOR_PROFILE,vegetationForBiome} from './vegetation-generator.mjs';

export const WORLD_PIPELINE_REV='AF.WORLD.PIPELINE.P1.5.4C';
export const GENERATOR_ORDER=Object.freeze([
  'TerrainGenerator','ErosionGenerator','RiverGenerator','ClimateGenerator',
  'BiomeGenerator','VegetationGenerator'
]);
export const GENERATOR_STAGES=Object.freeze([
  {id:'TerrainGenerator',status:'active-physical-mountain-lod-ocean-rendering',output:'P1.5.4B: geodetically selected physical distant mountain summits up to 365km with true Earth curvature and actual heightfield; P1.5.4C: global physical sea-level-0 mesh, coastline clip and coastal LAND travel. Freshwater river/erosion generation remains provisional.'},
  {id:'ErosionGenerator',status:'source-attribution-audited-no-global-import',output:'P1.5.4 provenance of H.5.1 distant upgradient sources distinguished from ambiguous coarse/local rainfall for 12 months; Q is not yet injected into 2km regional climate and no physical erosion.'},
  {id:'RiverGenerator',status:'diagnostic',output:'250 m receiver and rainfall-fed H.5.2.2 diagnostic corridors'},
  {id:'ClimateGenerator',status:'active-provisional',output:'H.5 precipitation, temperature and hydrology forcing'},
  {id:'BiomeGenerator',status:'active-provisional',output:'B.2 climate categories and render palette'},
  {id:'VegetationGenerator',status:'not-implemented',output:'Vegetation placement, succession and regeneration pending'}
]);
const finite=n=>typeof n==='number'&&Number.isFinite(n);
export function auditGenerationPipeline({
  anchorDirection=chooseSpawn().direction,
  spanMeters=8000,
  samplesPerSide=17,
  hydrologySummary=null
}={}){
 if(!Array.isArray(anchorDirection)||anchorDirection.length!==3||
   anchorDirection.some(v=>!finite(v))||Math.hypot(...anchorDirection)<1e-9)
   throw RangeError('Invalid global anchor');
 if(!finite(spanMeters)||spanMeters<100||spanMeters>64000)
   throw RangeError('Audit area must be between 100 m and 64 km');
 if(!Number.isInteger(samplesPerSide)||samplesPerSide<3||samplesPerSide>65)
   throw RangeError('Invalid audit sampling grid');
 const frame=createTangentFrame(anchorDirection);
 let minimum=Infinity,maximum=-Infinity,sum=0,sumSquares=0,land=0,ocean=0;
 let totalSlope=0,maxSlope=0,slopeCount=0;
 const values=[],n=samplesPerSide,step=spanMeters/(n-1);
 for(let j=0;j<n;j++){
  const row=[];
  for(let i=0;i<n;i++){
   const x=-spanMeters/2+step*i,z=-spanMeters/2+step*j;
   const s=terrainSample(directionFromTangent(frame,x,z)),h=s.heightMeters;
   if(!finite(h))throw Error('Non-finite terrain sample');
   minimum=Math.min(minimum,h);maximum=Math.max(maximum,h);
   sum+=h;sumSquares+=h*h;
   if(s.land)land++;else ocean++;
   row.push(h);
   if(i>0){const slope=Math.abs(h-row[i-1])/step;
     maxSlope=Math.max(maxSlope,slope);totalSlope+=slope;slopeCount++}
   if(j>0){const slope=Math.abs(h-values[j-1][i])/step;
     maxSlope=Math.max(maxSlope,slope);totalSlope+=slope;slopeCount++}
  }
  values.push(row);
 }
 const count=n*n,mean=sum/count;
 const center=terrainSample(frame.direction);
 const rivers=riverGeneratorState(hydrologySummary);
 const climate=climateForTerrain(frame.direction,center,{dayOfYear:167});
 const biome=biomeForClimate(climate);
 const vegetation=vegetationForBiome(biome);
 return {
  revision:WORLD_PIPELINE_REV,
  seed:EARTH_SEED,
  radiusMeters:R,
  stages:GENERATOR_STAGES.map(s=>({...s})),
  stageOrder:GENERATOR_ORDER.slice(),
  terrain:{spanMeters,samplesPerSide:n,samples:count,
    minimumMeters:minimum,maximumMeters:maximum,
    elevationRangeMeters:maximum-minimum,meanMeters:mean,
    stdDevMeters:Math.sqrt(Math.max(0,sumSquares/count-mean*mean)),
    meanAbsoluteSlope:totalSlope/Math.max(1,slopeCount),
    maximumAbsoluteSlope:maxSlope,landSamples:land,oceanSamples:ocean,
    vertexHeightsAreCollisionHeights:true,
    continuousAcrossCubeFaces:TERRAIN_GENERATOR_PROFILE.cubeFaceContinuous,
    mountainGeneratorRevision:MOUNTAIN_GENERATOR_REV,
    currentMountainStructure:center.mountainStructure??null},
  mountains:mountainStructureDiagnostics(),
  erosion:{...EROSION_GENERATOR_PROFILE},
  river:{...rivers,revision:RIVER_GENERATOR_PROFILE.revision,
    activated:Boolean(hydrologySummary),
    physicalWaterMeshes:false},
  climate:{revision:CLIMATE_GENERATOR_PROFILE.revision,
    annualPrecipitationMm:climate.annualPrecipitationMm,
    temperatureC:climate.monthlyTemperatureC,
    initialRunoffForRiverBeforeFinalClimate:true},
  biome:{revision:BIOME_GENERATOR_PROFILE.revision,name:biome.name,
    palette:biome.color},
  vegetation:{...vegetation,implemented:false,placeholder:true,treesSpawned:0,
    revision:VEGETATION_GENERATOR_PROFILE.revision},
  physicallyConsistentTopography:true,
  caveat:'P1.5.4B/C adds distant physical summit rendering and a coastline-clipped planetary sea surface (0m) with shore travel, without moving terrain or hydrology. Regional H.5.1 runoff ownership remains diagnostic: physical freshwater rivers, sediment transport and permanent incision are not yet implemented.'
 };
}
export function pipelineContractCheck(report){
 if(report?.revision!==WORLD_PIPELINE_REV)throw TypeError('Unknown pipeline report');
 if(report.stages.map(s=>s.id).join('|')!==GENERATOR_ORDER.join('|'))
   throw Error('Generator execution order is inconsistent');
 if(!report.terrain.vertexHeightsAreCollisionHeights)
   throw Error('Render and physics must share the same topography');
 if(report.river.physicalWaterMeshes||report.erosion.incisionImplemented)
   throw Error('Unimplemented physical stage incorrectly claimed as finished');
 return true;
}
