/* Globe-preview radial displacement. This is NOT the physical planet.
 * The Earth-sized world remains R=6,371km; exaggeration is strictly
 * visual and limited to the separate 3D globe inspection mesh.
 */
import {MAX_TERRAIN_ELEVATION_METERS} from './terrain-generator.mjs';
export const GLOBE_REFERENCE_RADIUS=3;
export const GLOBE_RELIEF_VISUAL_EXAGGERATION=35;
export const PHYSICAL_EARTH_RADIUS=6371000;
export function globeDisplayRadius(heightMeters,{
  globeRadius=GLOBE_REFERENCE_RADIUS,
  exaggeration=GLOBE_RELIEF_VISUAL_EXAGGERATION
}={}){
 if(!Number.isFinite(heightMeters)||!(globeRadius>0)||
    !Number.isFinite(exaggeration)||exaggeration<0||exaggeration>100)
   throw RangeError('Invalid globe height/render factor');
 const elevation=Math.max(-4900,Math.min(MAX_TERRAIN_ELEVATION_METERS,heightMeters));
 return globeRadius*(1+elevation/PHYSICAL_EARTH_RADIUS*exaggeration);
}
export function globeDisplayPoint(direction,heightMeters){
 if(!Array.isArray(direction)||direction.length!==3||
   direction.some(v=>!Number.isFinite(v)))
   throw TypeError('Invalid geographic unit direction');
 const n=Math.hypot(...direction);
 if(n<=0)throw RangeError('Zero direction');
 const r=globeDisplayRadius(heightMeters);
 return direction.map(v=>v*r/n);
}
