/* AFTERFALL globe navigation: candidate validation and metadata.
 * The scene's raycaster supplies a globe-local unit vector; this module
 * never modifies terrain, topological coordinates or player physics.
 */
export function normalizeGlobeDirection(value){
  if(!Array.isArray(value)||value.length!==3||
     value.some(v=>typeof v!=='number'||!Number.isFinite(v)))
    throw new TypeError('Expected finite 3-component globe direction');
  const n=Math.hypot(...value);
  if(n<1e-12)throw new RangeError('Zero-length globe direction');
  return value.map(v=>v/n);
}
export function globeCoordinates(value){
  const d=normalizeGlobeDirection(value);
  return {
    latitudeDegrees:Math.asin(Math.max(-1,Math.min(1,d[1])))*180/Math.PI,
    longitudeDegrees:Math.atan2(d[2],d[0])*180/Math.PI
  };
}
export function pickGlobeTravelDestination(value,terrainSample){
  if(typeof terrainSample!=='function')throw TypeError('terrainSample must be a function');
  const direction=normalizeGlobeDirection(value);
  const terrain=terrainSample(direction);
  if(!terrain||!Number.isFinite(terrain.heightMeters))
    throw Error('Terrain elevation unavailable at selected location');
  const land=Boolean(terrain.land)&&terrain.heightMeters>0;
  const coordinates=globeCoordinates(direction);
  return {
    direction,
    ...coordinates,
    elevationMeters:terrain.heightMeters,
    land,
    valid:land,
    reason:land?'Klar for hurtigreise':'Havområde – velg et punkt på land'
  };
}
export function clickVsDrag(start,end,maxDistance=6){
  if(!Array.isArray(start)||!Array.isArray(end)||start.length!==2||
     end.length!==2||[...start,...end].some(v=>!Number.isFinite(v)))
    throw TypeError('Expected 2D screen points');
  return Math.hypot(start[0]-end[0],start[1]-end[1])<=maxDistance;
}
