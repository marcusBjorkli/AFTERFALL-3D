/* ClimateGenerator — existing continental H.5/B.2 physical-season pilot.
 * RiverGenerator consumes a PRELIMINARY climate-runoff forcing before this
 * final climate/biome assignment; otherwise the pipeline would be cyclic.
 */
import {climateSample,CLIMATE_REVISION} from './planet-climate-biomes.mjs';
export {buildClimateHydrology} from './climate-hydrology-h5.mjs';
export const CLIMATE_GENERATOR_PROFILE=Object.freeze({
 revision:CLIMATE_REVISION,runoffSuppliedToHydrology:true,
 coupledHydroClimateIterationImplemented:false,
 calibrationStatus:'procedural-model'
});
export function climateForTerrain(direction,terrain,{
 dayOfYear=167
}={}){
 if(!terrain||!Number.isFinite(terrain.heightMeters))
   throw TypeError('ClimateGenerator requires generated terrain');
 return climateSample(direction,{
  dayOfYear,terrain:{heightMeters:terrain.heightMeters,land:terrain.land}
 });
}
