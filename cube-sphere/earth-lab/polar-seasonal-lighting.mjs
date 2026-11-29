/* B.1.1 — Solar geometry for whole Cube-Sphere globe and local tangent light.
 * Valid physical solar day, declination, day/night geometry; NOT a sky,
 * atmosphere, radiative transfer, thermal ocean or ice dynamics solver.
 */
import {solarDay} from './planet-climate-biomes.mjs';
export const POLAR_LIGHT_REVISION='A.3.9.1.3.4.3.B.1.1';
/** Global clock time when a destination is at local solar noon.
 * The globe clock's meridian is +90° E, not the player's longitude.
 * Only a VIEW/arrival clock adjustment; solar vector, axial tilt and
 * polar day/night mechanics remain unchanged.
 */
export function globalHourForLocalNoon(direction){
 const d=unit(direction);
 const lon=Math.atan2(d[2],d[0])*180/Math.PI;
 const globalHour=12+(90-lon)/15;
 return ((globalHour%24)+24)%24;
}
const RAD=Math.PI/180,TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function unit(vec){
  if(!Array.isArray(vec)||vec.length!==3||vec.some(v=>!Number.isFinite(v)))throw TypeError('Invalid world direction');
  const n=Math.hypot(...vec);
  if(n<1e-12)throw RangeError('Zero world direction');
  return vec.map(v=>v/n);
}
export function solarDirection(dayOfYear,solarHour=12){
  if(!Number.isFinite(solarHour)||solarHour<0||solarHour>24)
    throw RangeError('Solar hour must be in 0..24');
  const {declinationDeg}=solarDay(0,dayOfYear);
  const declination=declinationDeg*RAD;
  // By convention +Z (90°E) is subsolar at local reference hour 12.
  // At the poles the noon-hour azimuth does not affect the sign of sunlight.
  const angle=TAU*(solarHour-12)/24;
  const cos=Math.cos(declination);
  const vector=[cos*Math.sin(angle),Math.sin(declination),cos*Math.cos(angle)];
  return {dayOfYear,solarHour,declinationDeg,direction:vector,
    referenceMeridianDegrees:90};
}
export function solarElevation(direction,dayOfYear,solarHour=12){
  const d=unit(direction);
  const sun=solarDirection(dayOfYear,solarHour);
  const cosine=d.reduce((a,v,i)=>a+v*sun.direction[i],0);
  return {
    ...sun,
    altitudeDeg:Math.asin(clamp(cosine,-1,1))/RAD,
    directlyIlluminated:cosine>0,
    solarDot:cosine
  };
}
export function localLightEnvelope(direction,dayOfYear,solarHour=12){
  const sun=solarElevation(direction,dayOfYear,solarHour);
  const a=sun.altitudeDeg;
  const daylight=clamp((a+7)/19,0,1);
  return {...sun,daylightFactor:daylight,
    directLightIntensity:2.3*clamp(a/16,0,1),
    skyFillIntensity:.025+.95*daylight,
    skyBackgroundBlend:clamp((a+10)/24,0,1)};
}
