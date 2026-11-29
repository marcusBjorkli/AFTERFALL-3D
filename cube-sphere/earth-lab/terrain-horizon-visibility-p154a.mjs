/* P1.5.4A – finite streaming horizon on an Earth-sized physical planet.
 * A 22–38km terrain ring is too short for near-horizontal land views,
 * particularly >1000m above sea level. This controls ONLY loading range,
 * physically sampled mesh resolution and atmospheric visibility. Never
 * warps coordinates, FOV, gravity or the actual terrain elevation.
 */
export const TERRAIN_HORIZON_REV='AF.TERRAIN.P1.5.4A.HORIZON';
export const HORIZON_CONFIG=Object.freeze({
 maxDesktopTerrainMeters:96000,
 maxTouchTerrainMeters:64000,
 nearViewBaseMeters:68000,
 highlandBonusMeters:28000,
 farPlaneMeters:410000, // distant physical mountain patches, not a 410km full 64m landscape
 nearFogDensity:0.000023,
 mountainFogDensity:0.0000065,
 distantTileSizeMeters:16384
});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
export function terrainVisibilitySettings(elevationMeters,{touch=false}={}){
 if(!Number.isFinite(elevationMeters))
  throw TypeError('Terrain horizon elevation must be finite');
 const high=smooth((elevationMeters-350)/2400);
 const uncapped=HORIZON_CONFIG.nearViewBaseMeters+
  HORIZON_CONFIG.highlandBonusMeters*high;
 const viewRadiusMeters=Math.min(
   touch?HORIZON_CONFIG.maxTouchTerrainMeters:
    HORIZON_CONFIG.maxDesktopTerrainMeters,uncapped);
 const fogDensity=HORIZON_CONFIG.nearFogDensity+
  (HORIZON_CONFIG.mountainFogDensity-HORIZON_CONFIG.nearFogDensity)*high;
 return {revision:TERRAIN_HORIZON_REV,
  viewRadiusMeters,fogDensity,farPlaneMeters:HORIZON_CONFIG.farPlaneMeters,
  physicalTerrain:true,physicalRadiusUnchanged:true,
  firstPersonFieldOfViewUnchanged:true,
  lowlandAndHighlandStreaming:true};
}
