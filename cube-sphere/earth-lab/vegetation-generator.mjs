/* VegetationGenerator P1: contract only, no invented forests.
 * Later provide species placement, growth, biome feedback, harvesting
 * and deterministically reproducible regeneration across chunks.
 */
export const VEGETATION_GENERATOR_PROFILE=Object.freeze({
 revision:'AF.VG.P1',
 status:'not-implemented',
 treesSpawned:false,
 biomeDrivenPlacementImplemented:false,
 lifecycleImplemented:false,
 requires:['biome','terrain','erodedSurface','climate'],
 pending:'Deterministic chunk-safe species placement and regrowth'
});
export function vegetationForBiome(biome){
 if(!biome||typeof biome.name!=='string')
   throw TypeError('VegetationGenerator expects a biome');
 return {status:'not-implemented',instances:[],speciesCount:0,
  biome:biome.name,authoritative:false};
}
