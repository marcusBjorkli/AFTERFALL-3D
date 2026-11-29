/* AFTERFALL TerrainGenerator P1.5.4 — shared Earth-size subregional relief.
 * Deterministic planet-space (ECEF unit direction) noise, not local chunk
 * coordinates, so terrain is continuous across ALL cube-face/chunk borders.
 * This supplements, never re-seeds or replaces, existing continental belts.
 */
export const TERRAIN_GENERATOR_REV='AF.TG.P1.5.4A';
export const TERRAIN_GENERATOR_SEED=206414;
// Real Earth-scale vertical relief. This is physical, not globe display scale.
export const MAX_TERRAIN_ELEVATION_METERS=9000;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;
function hash3(x,y,z,salt){
 let n=(TERRAIN_GENERATOR_SEED^salt^Math.imul(x,374761393)^
   Math.imul(y,668265263)^Math.imul(z,2147483647))|0;
 n=Math.imul(n^(n>>>13),1274126177);
 return ((n^(n>>>16))>>>0)/4294967295*2-1;
}
export function coherentPlanetNoise(direction,frequency,salt=0){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>!Number.isFinite(v))||!(frequency>0))
   throw RangeError('Invalid Earth direction or noise frequency');
 const x=direction[0]*frequency+17.13;
 const y=direction[1]*frequency-9.83;
 const z=direction[2]*frequency+33.41;
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
 const fx=smooth(x-ix),fy=smooth(y-iy),fz=smooth(z-iz);
 const c=(dx,dy,dz)=>hash3(ix+dx,iy+dy,iz+dz,salt);
 return lerp(lerp(lerp(c(0,0,0),c(1,0,0),fx),
                   lerp(c(0,1,0),c(1,1,0),fx),fy),
             lerp(lerp(c(0,0,1),c(1,0,1),fx),
                   lerp(c(0,1,1),c(1,1,1),fx),fy),fz);
}
/** Adds visible but dimensionally modest multi-scale lowland/hill relief.
 * Frequencies are angular-scale samples on the real R=6371 km sphere;
 * wavelengths are approximately 121km, 42km, 15km, 4.5km.
 * Coast gates ensure continuous, positive dry land and no ocean change.
 */
export function terrainDetailMeters(direction,baseElevationMeters){
 if(!Number.isFinite(baseElevationMeters))throw RangeError('Invalid base elevation');
 if(baseElevationMeters<=0)return 0;
 const coastalFade=smooth(baseElevationMeters/90);
 const altitudeMask=1-.34*smooth((baseElevationMeters-900)/2200);
 return coastalFade*altitudeMask*(
   105*coherentPlanetNoise(direction,330,991)+
   55*coherentPlanetNoise(direction,960,992)+
   17*coherentPlanetNoise(direction,2750,993)+
   3.5*coherentPlanetNoise(direction,8800,994)
 );
}
export function terrainGeneratorHeight(direction,baseElevationMeters){
 const offset=terrainDetailMeters(direction,baseElevationMeters);
 if(baseElevationMeters<=0)return baseElevationMeters;
 return Math.max(1,Math.min(MAX_TERRAIN_ELEVATION_METERS,baseElevationMeters+offset));
}
export const TERRAIN_GENERATOR_PROFILE=Object.freeze({
 revision:TERRAIN_GENERATOR_REV,
 seed:TERRAIN_GENERATOR_SEED,
 cubeFaceContinuous:true,
 realRadiusMeters:6371000,
 maxPhysicalElevationMeters:MAX_TERRAIN_ELEVATION_METERS,
 nearDetailMinWavelengthMeters:4500,
 nearDetailMaxWavelengthMeters:121000,
 continuousDistributedContinentalGeology:true,
 physicalMidscaleRidgeAndValleyGeomorphology:true,
 desktopPhysicalHorizonStreamingMeters:96000,
 waterSurfaceGenerated:false,
 coastalLandDry:true
});
