/* RiverGenerator — adapter around existing conservative hydrology.
 * The local flow solver remains H.5.2.1/H.5.2.2. Riverbed geometry is pending.
 */
export {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
export {buildLocalRiverCorridors} from './local-river-corridors-h522.mjs';
export const RIVER_GENERATOR_PROFILE=Object.freeze({
 revision:'AF.RG.P1',
 hydrologicalSource:'H.5.2.1 monthly watershed DAG',
 displaySource:'H.5.2.2 sampled diagnostic river corridors',
 incomingClimateForcingRequired:true,
 physicalRiverbedsImplemented:false,
 physicalWaterMeshesImplemented:false,
 downstreamWaterBudgetConserved:true
});
export function riverGeneratorState(hydrologySummary=null){
 return {status:hydrologySummary?'diagnostic-ready':'on-demand',
   ...RIVER_GENERATOR_PROFILE,
   analyzedRegion:hydrologySummary?.parentSpanKm??null,
   sourceRevision:hydrologySummary?.revision??null};
}
