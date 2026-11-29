/* BiomeGenerator — climate-dependent categorization and render palette.
 * Does not place actual vegetation.
 */
import {biomeRGB,BIOME_REVISION} from './planet-climate-biomes.mjs';
export const BIOME_GENERATOR_PROFILE=Object.freeze({
 revision:BIOME_REVISION,climateDependent:true,
 vegetationInstancingImplemented:false
});
export function biomeForClimate(climate){
 if(!climate||typeof climate.biomeName!=='string')
   throw TypeError('BiomeGenerator requires ClimateGenerator result');
 return {name:climate.biomeName,color:biomeRGB(climate,{mode:'biome'}),
   hasPhysicalVegetation:false};
}
