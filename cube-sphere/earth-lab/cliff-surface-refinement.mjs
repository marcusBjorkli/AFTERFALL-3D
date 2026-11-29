/* AFTERFALL P1.4.1 – physical cliff surface reconstruction.
 * Heightfield is authoritative and unchanged: LOD chooses extra regular
 * tessellation where the *measured* land gradient is high, and normal
 * vectors are continuous samples of the SAME analytical terrain surface.
 * No independent cliff walls, overhangs, rock colliders or altered water.
 */
export const CLIFF_SURFACE_REV='AF.CLIFF.P1.4.1';
const finite=v=>Number.isFinite(v);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)};
export function cliffTileMetrics(tile,heightAt,{samples=5}={}){
 if(!tile||![tile.x,tile.z,tile.size].every(finite)||tile.size<=0||
    typeof heightAt!=='function'||!Number.isInteger(samples)||samples<3||samples>9)
   throw RangeError('Invalid cliff region sampling');
 const grid=[],spacing=tile.size/(samples-1);
 let maxGradient=0,min=Infinity,max=-Infinity,curvature=0;
 for(let j=0;j<samples;j++){
   const row=[];
   for(let i=0;i<samples;i++){
     const h=heightAt(tile.x+i*spacing,tile.z+j*spacing);
     if(!finite(h))throw RangeError('Nonfinite physical cliff elevation');
     row.push(h);min=Math.min(min,h);max=Math.max(max,h);
     if(i)maxGradient=Math.max(maxGradient,Math.abs(h-row[i-1])/spacing);
     if(j)maxGradient=Math.max(maxGradient,Math.abs(h-grid[j-1][i])/spacing);
   }
   grid.push(row);
 }
 for(let j=1;j<samples-1;j++)for(let i=1;i<samples-1;i++){
   // Local second derivative estimate: a steep cliff is not identical to
   // uniform high altitude, so separate variation from absolute height.
   const interpolated=(grid[j][i-1]+grid[j][i+1]+
     grid[j-1][i]+grid[j+1][i])*.25;
   curvature=Math.max(curvature,Math.abs(grid[j][i]-interpolated));
 }
 return {maxGradient,elevationRangeMeters:max-min,
   maxCurvatureMeters:curvature,sampleCount:samples*samples};
}
/** Always return power-of-two segment counts. The existing P1.3.1 LOD seam
 * planner stitches actual geodetic edge samples whenever neighbors differ.
 * 64 m chunks retain their eight-segment collision mesh.
 */
export function refinedCliffSegments(tile,elevationMeters,metrics){
 if(!tile||![tile.x,tile.z,tile.size,elevationMeters].every(finite)||
    tile.size<64||!metrics||!finite(metrics.maxGradient)||
    !finite(metrics.maxCurvatureMeters)||!finite(metrics.elevationRangeMeters))
   throw RangeError('Invalid cliff LOD input');
 if(tile.size<=128)return 8;
 const cliff=metrics.maxGradient>.85||metrics.maxCurvatureMeters>165;
 const severe=metrics.maxGradient>1.35||metrics.maxCurvatureMeters>235;
 const rugged=metrics.maxGradient>.28||metrics.maxCurvatureMeters>65||
    metrics.elevationRangeMeters>tile.size*.36;
 const distant=Number.isFinite(tile.distance)&&tile.distance>13000;
 if(tile.size===256)return cliff?16:8;
 if(tile.size===512)return severe?32:rugged?16:8;
 if(tile.size===1024)return cliff?32:16;
 if(tile.size===2048)return cliff?64:rugged?32:elevationMeters>800?32:16;
 if(tile.size===4096)return severe&&!distant?64:rugged?32:elevationMeters>800?32:16;
 // 16 km distant horizon shell samples the SAME terrain, not a billboard.
 // 16–32 sections per tile keep real 8–17km ridges in silhouette.
 if(tile.size>=16384)return rugged?32:16;
 return rugged||elevationMeters>800?32:16;
}
/** Consistent (across chunks and LODs) unit normal sampled at a constant
 * world-space radius. This decouples lighting/slope colors from the
 * arbitrary position of triangles in the rendering mesh.
 */
export function physicalTerrainNormal(x,z,heightAt,radius=48){
 if(![x,z,radius].every(finite)||radius<1||radius>500||
    typeof heightAt!=='function')throw RangeError('Invalid cliff normal sample');
 const east=(heightAt(x+radius,z)-heightAt(x-radius,z))/(2*radius);
 const north=(heightAt(x,z+radius)-heightAt(x,z-radius))/(2*radius);
 if(!finite(east)||!finite(north))throw RangeError('Nonfinite cliff gradient');
 const scale=1/Math.hypot(east,1,north);
 return [-east*scale,scale,-north*scale];
}
/** Exposure is based on measured physical slope (not color, biome or tile).
 * Rock coloring is handled by the ordinary vertex-color render pipeline.
 */
export function exposedRockWeight(normalY,elevationMeters){
 if(![normalY,elevationMeters].every(finite))throw RangeError('Invalid rock exposure');
 const exposed=smooth((.91-clamp(normalY,-1,1))/.47);
 const alpine=smooth((elevationMeters-1850)/1850);
 return clamp(.94*exposed+.15*alpine);
}
