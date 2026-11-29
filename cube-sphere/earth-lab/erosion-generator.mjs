/* AFTERFALL ErosionGenerator P1 — explicit hydraulic interface.
 * Current model has NO erosion solver. The pass-through is deliberate:
 * DO NOT create false valleys from arbitrary noise and call them erosion.
 * A later runoff/flow accumulation solver will supply deterministic
 * incision deltas via an immutable, seam-coupled regional erosion field.
 */
export const EROSION_GENERATOR_REV='AF.EG.P1';
export const EROSION_STATUS='pending-flow-guided-incision';
export function applyErosionHeight(direction,terrainHeightMeters){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>!Number.isFinite(v))||
   !Number.isFinite(terrainHeightMeters))
   throw TypeError('Erosion must consume valid 3D direction and elevation');
 return terrainHeightMeters;
}
export const EROSION_GENERATOR_PROFILE=Object.freeze({
 revision:EROSION_GENERATOR_REV,
 status:EROSION_STATUS,
 usesClimateDrivenRunoff:false,
 incisionImplemented:false,
 sedimentTransportImplemented:false,
 outputMatchesTerrainGenerator:true,
 pending:'Build one hydraulic drainage/erosion field, then use the same height for rendering, collision and flow-routing.'
});
