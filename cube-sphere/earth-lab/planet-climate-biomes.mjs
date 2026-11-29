/* AFTERFALL B.1 + B.2: deterministic first-order Earth-like climate/biome model.
 * Pure data and colors, no terrain changes, climate physics solver, water,
 * vegetation meshes, real snow depths, atmosphere simulation, or rainfall
 * transfer yet. All terms are SI units except temperatures in Celsius.
 */
import {R,terrainSample,climateContinentality,createTangentFrame} from './earth-model.mjs';
import {MAX_TERRAIN_ELEVATION_METERS} from './terrain-generator.mjs';

export const CLIMATE_REVISION='A.3.9.1.3.4.3.B.1.1';
export const BIOME_REVISION='A.3.9.1.3.4.3.B.2.1';
export const AXIAL_TILT_DEGREES=23.44;
const RAD=Math.PI/180,TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const gauss=(x,c,w)=>Math.exp(-.5*((x-c)/w)**2);
const blend=(a,b,t)=>a+(b-a)*t;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const n=Math.hypot(...a);if(!Number.isFinite(n)||n<1e-12)throw RangeError('Invalid spherical direction');return a.map(x=>x/n)};
const DAY_PER_YEAR=365;
export const BIOME_PALETTE=Object.freeze({
  ocean:'#2d708d',tropical_rainforest:'#145c36',
  tropical_seasonal_forest:'#4e8b45',savanna:'#a5ad58',
  hot_desert:'#d4bb7d',cold_desert:'#b7aa86',
  temperate_rainforest:'#287256',temperate_forest:'#5b8848',
  steppe:'#a4ad6d',grassland:'#83a76b',
  boreal_forest:'#406c5d',tundra:'#a2b49c',
  polar_desert:'#c2beb0',ice_sheet:'#e0edf4',
  alpine:'#868f88',alpine_tundra:'#b3b9aa'
});
export const BIOME_NAMES_NO=Object.freeze({
  ocean:'Hav',tropical_rainforest:'Tropisk regnskog',
  tropical_seasonal_forest:'Tropisk sesongskog',savanna:'Savanne',
  hot_desert:'Varm ørken',cold_desert:'Kald ørken',
  temperate_rainforest:'Temperert regnskog',temperate_forest:'Temperert skog',
  steppe:'Steppe',grassland:'Gressland',
  boreal_forest:'Boreal skog',tundra:'Tundra',
  polar_desert:'Polarørken',ice_sheet:'Permanent isklima',
  alpine:'Alpint høyland',alpine_tundra:'Alpin tundra'
});
export function solarDay(latitudeDeg,dayOfYear){
  if(!Number.isFinite(latitudeDeg)||Math.abs(latitudeDeg)>90||
     !Number.isFinite(dayOfYear)||dayOfYear<0||dayOfYear>=DAY_PER_YEAR)
    throw RangeError('Latitude must be -90..90; day of year 0..364');
  const lat=latitudeDeg*RAD;
  // Vernal equinox ~ day 80; N solstice ~ day 172; S solstice ~ day 355.
  const declinationRad=Math.asin(Math.sin(AXIAL_TILT_DEGREES*RAD)*
    Math.sin(TAU*(dayOfYear-80)/DAY_PER_YEAR));
  const cosHour= -Math.tan(lat)*Math.tan(declinationRad);
  let h;
  if(cosHour>=1)h=0;
  else if(cosHour<=-1)h=Math.PI;
  else h=Math.acos(cosHour);
  const daylightHours=24*h/Math.PI;
  const solarWattsM2=1361/Math.PI*
    Math.max(0,h*Math.sin(lat)*Math.sin(declinationRad)+
      Math.cos(lat)*Math.cos(declinationRad)*Math.sin(h));
  return {declinationDeg:declinationRad/RAD,daylightHours,
    dailyMeanInsolationWattsM2:solarWattsM2,
    polarDay:h===Math.PI,polarNight:h===0};
}
export function globalWind(latitudeDeg){
  if(!Number.isFinite(latitudeDeg)||Math.abs(latitudeDeg)>90)
    throw RangeError('Invalid latitude');
  const absLat=Math.abs(latitudeDeg),hemi=Math.sign(latitudeDeg)||1;
  // Trade easterlies, midlatitude westerlies, polar easterlies.
  if(absLat<30)return {band:'trade-easterlies',east:-1,north:-hemi*.27};
  if(absLat<60)return {band:'midlatitude-westerlies',east:1,north:hemi*.25};
  return {band:'polar-easterlies',east:-.8,north:-hemi*.45};
}
export function classifyBiome({
  land,meanAnnualTemperatureC,warmestMonthC,annualPrecipitationMm,
  elevationMeters,continentality
}){
  if(!land)return 'ocean';
  const t=meanAnnualTemperatureC,p=annualPrecipitationMm,w=warmestMonthC;
  if(w<=0&&p>=160)return 'ice_sheet'; // Climate class, not an ice thickness.
  if(w<8)return p<190?'polar_desert':'tundra';
  if(elevationMeters>=2800&&t<6)return w<11?'alpine_tundra':'alpine';
  // First-order ecologically motivated dryness: evaporative demand rises
  // with warmth. This is NOT a Köppen climate observation or rainfall gauge.
  const demand=clamp(400+36*Math.max(0,t+5),300,1900);
  const dryness=p/demand;
  if(t< -6)return p<230?'polar_desert':w<15?'tundra':'boreal_forest';
  if(t<3){
    if(dryness<.22)return 'cold_desert';
    if(w<13)return p<280?'polar_desert':'tundra';
    return dryness<.44?'steppe':'boreal_forest';
  }
  if(t<12){
    if(dryness<.24)return 'cold_desert';
    if(dryness<.57)return 'steppe';
    if(t<5&&w<19)return 'boreal_forest';
    return p>1300&&continentality<.55?'temperate_rainforest':'temperate_forest';
  }
  if(t<20){
    if(dryness<.26)return w>=25?'hot_desert':'cold_desert';
    if(dryness<.48)return 'steppe';
    if(dryness<.72)return 'grassland';
    return p>1550?'temperate_rainforest':'temperate_forest';
  }
  if(dryness<.27)return 'hot_desert';
  if(dryness<.48)return 'steppe';
  if(dryness<.72)return 'savanna';
  if(p<1650)return 'tropical_seasonal_forest';
  return 'tropical_rainforest';
}
function stableClimateNoise(d){
  // Spherical harmonics remain continuous at pole and cube-face seams.
  return .58*Math.sin(7*d[0]+9*d[2]-1.7*d[1])*
    Math.cos(5*d[2]-4*d[1])+.42*Math.sin(13*d[0]+4*d[1]+8*d[2]);
}
function upstreamTerrainElevation(direction,latDeg,wind){
  if(Math.abs(latDeg)>89.8)return null; // No arbitrary longitude at a pole.
  const local=createTangentFrame(direction);
  const len=Math.hypot(wind.east,wind.north);
  const bearing=wind.east/len,north=wind.north/len;
  const theta=85000/R; // 85 km directional terrain gradient proxy.
  const d=norm(direction.map((x,i)=>
    x*Math.cos(theta)-(local.east[i]*bearing+local.north[i]*north)*Math.sin(theta)));
  return Math.max(0,terrainSample(d).heightMeters);
}
export function seaIceClimateProxy({
  land,monthlyTemperatureC,meanAnnualTemperatureC,
  latitudeDeg,regionalVariation=0
}){
  if(land)return {seaIceFraction:0,oceanSkinTemperatureC:null,seaIceClimatic:true};
  if(![monthlyTemperatureC,meanAnnualTemperatureC,latitudeDeg,regionalVariation]
    .every(Number.isFinite)||Math.abs(latitudeDeg)>90)
    throw RangeError('Invalid sea-ice climate inputs');
  // Smooth ocean thermal inertia and large-scale heat-transport/ice-edge
  // perturbations. Annual ice is NOT reconstructed from a single 2m air temp.
  const oceanSkinTemperatureC=.62*monthlyTemperatureC+
    .38*meanAnnualTemperatureC+2.2*regionalVariation;
  const polarWeight=clamp((Math.abs(latitudeDeg)-48)/17,0,1);
  const seaIceFraction=polarWeight*clamp(
    (-1.3-oceanSkinTemperatureC)/7.8,0,1);
  return {seaIceFraction,oceanSkinTemperatureC,seaIceClimatic:true};
}
export function climateSample(direction,{
  dayOfYear=172,terrain=null,orographic=true
}={}){
  const d=norm(direction);
  const year=solarDay(Math.asin(d[1])/RAD,dayOfYear);
  const latitudeDeg=Math.asin(d[1])/RAD;
  const h=terrain??terrainSample(d);
  if(!Number.isFinite(h.heightMeters)||typeof h.land!=='boolean')
    throw TypeError('Invalid terrain sample');
  const land=h.land,elevationMeters=land?Math.max(0,h.heightMeters):0;
  const continentality=land?climateContinentality(d):0;
  const absLat=Math.abs(latitudeDeg);
  // Calibrated meridional ocean temperature + continental daytime heating.
  // Dry subtropical interiors are hotter than neighboring ocean at the
  // same latitude; boreal/wet inland areas receive a smaller correction.
  const tempSea=29-.425*absLat-2.2*gauss(absLat,78,17)-.20*Math.max(0,absLat-50);
  const cooling=land?.0063*elevationMeters:0;
  const subtropicalHeating=gauss(absLat,28,17);
  const continentalHeating=land?
    2.5*continentality+5.5*subtropicalHeating*(.35+.65*continentality):0;
  const meanAnnualTemperatureC=tempSea-cooling+continentalHeating;
  const solarSeason=Math.sin(TAU*(dayOfYear-80)/DAY_PER_YEAR);
  const seasonalAmplitudeC=(land?8+20*continentality:5+9*absLat/90);
  // Sign (north/south) ensures opposite solstices. Smooth across equator.
  const monthlyTemperatureC=meanAnnualTemperatureC+
    seasonalAmplitudeC*solarSeason*Math.sin(latitudeDeg*RAD);
  const summerMax=meanAnnualTemperatureC+seasonalAmplitudeC*Math.abs(Math.sin(latitudeDeg*RAD));
  const winterMin=meanAnnualTemperatureC-seasonalAmplitudeC*Math.abs(Math.sin(latitudeDeg*RAD));
  const wind=globalWind(latitudeDeg);
  const latBand=absLat;
  // Broad first-order zones: equatorial convection, subtropical subsidence,
  // midlatitude storm tracks and drier polar air. Not a solved atmosphere.
  let p=260+2200*gauss(latBand,0,16)+930*gauss(latBand,50,13)-
    450*gauss(latBand,28,9)-220*gauss(latBand,84,14);
  // More persistent interior drying; no target biome quotas anywhere.
  p*=land?(1-.42*continentality):1.32;
  p*=1+.24*stableClimateNoise(d);
  let orographicFactor=1;
  if(land&&orographic){
    const hUp=upstreamTerrainElevation(d,latitudeDeg,wind);
    if(hUp!==null){
      const rise=elevationMeters-hUp;
      // Upslope enhancement / lee drying approximation; no climate dynamics.
      orographicFactor=clamp(1+rise/1400,.42,1.7);
    }
  }
  p=clamp(p*orographicFactor,55,3400);
  const annualPrecipitationMm=p;
  // Climate-month precipitation modulation: ITCZ shifts with solar declination.
  const wetSeason=land&&absLat<27?
    .45*Math.sin(TAU*(dayOfYear-80)/DAY_PER_YEAR)*Math.sin(latitudeDeg*RAD):
    .18*Math.sin(TAU*(dayOfYear-80)/DAY_PER_YEAR)*Math.sin(latitudeDeg*RAD);
  const monthlyPrecipitationMm=annualPrecipitationMm/12*(1+wetSeason);
  const petMm=clamp(180+Math.max(0,meanAnnualTemperatureC+9)*53,70,1800);
  const aridityRatio=annualPrecipitationMm/petMm;
  const biome=classifyBiome({land,meanAnnualTemperatureC,
    warmestMonthC:summerMax,annualPrecipitationMm,elevationMeters,continentality});
  const isFreezing=monthlyTemperatureC<0;
  const snowCoverFraction=land?clamp(
    (0.5-monthlyTemperatureC)/5,0,1):0;
  const seaIce=seaIceClimateProxy({land,monthlyTemperatureC,
    meanAnnualTemperatureC,latitudeDeg,regionalVariation:stableClimateNoise(d)});
  const seaIceFraction=seaIce.seaIceFraction;
  const permanentIceClimate=land&&biome==='ice_sheet';
  const permafrostPotential=land&&meanAnnualTemperatureC< -2&&summerMax<14;
  const nominalRunoffMm=Math.max(0,annualPrecipitationMm-
    Math.min(annualPrecipitationMm,petMm*.6)); // Diagnostic only!
  return {
    revision:CLIMATE_REVISION,biomeRevision:BIOME_REVISION,
    latitudeDeg,dayOfYear,axialTiltDeg:AXIAL_TILT_DEGREES,
    solar:year,wind,land,elevationMeters,continentality,
    meanAnnualTemperatureC,monthlyTemperatureC,
    warmestMonthC:summerMax,coldestMonthC:winterMin,
    annualPrecipitationMm,monthlyPrecipitationMm,
    potentialEvapotranspirationMm:petMm,aridityRatio,
    orographicFactor,biome,biomeName:BIOME_NAMES_NO[biome],
    snowCoverFraction,seaIceFraction,
    oceanSkinTemperatureC:seaIce.oceanSkinTemperatureC,
    seaIceClimatic:true,permanentIceClimate,
    permafrostPotential,nominalRunoffMm,
    physicalSnow:false,physicalSeaIce:false,
    physicallySimulatedDischarge:false
  };
}
// Soft climatic ecotones, not blended geometry: interpolate multiple nearby
// possible biome classifications in (temperature, precipitation) phase space.
// No forced biome area quotas and no arbitrary square-world boundaries.
export function ecotoneRGB(climate){
  if(!climate.land)return [0x2d/255,0x70/255,0x8d/255];
  const centerT=climate.meanAnnualTemperatureC,
    centerP=climate.annualPrecipitationMm;
  const spreadP=Math.max(55,centerP*.11),spreadT=1.4;
  const weights=[1,2,1],channels=[0,0,0];
  let total=0;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const biome=classifyBiome({
      land:true,
      meanAnnualTemperatureC:centerT+i*spreadT,
      warmestMonthC:climate.warmestMonthC+i*spreadT,
      annualPrecipitationMm:Math.max(0,centerP+j*spreadP),
      elevationMeters:climate.elevationMeters,
      continentality:climate.continentality
    });
    const hex=BIOME_PALETTE[biome],w=weights[i+1]*weights[j+1];
    for(let k=0;k<3;k++)channels[k]+=w*parseInt(hex.slice(1+2*k,3+2*k),16)/255;
    total+=w;
  }
  return channels.map(v=>v/total);
}
export function biomeRGB(climate,{
  mode='biome',seasonal=true
}={}){
  const t=climate;
  if(!['biome','temperature','precipitation','elevation'].includes(mode))
    throw RangeError('Invalid map color mode');
  function hexToRGB(hex){
    return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  }
  let rgb;
  if(mode==='temperature'){
    const a=clamp((t.monthlyTemperatureC+35)/75,0,1);
    rgb=[blend(.12,.93,a),blend(.32,.39,a),blend(.88,.19,a)];
  }else if(mode==='precipitation'){
    const a=clamp(t.annualPrecipitationMm/2500,0,1);
    rgb=[blend(.74,.1,a),blend(.63,.47,a),blend(.31,.87,a)];
  }else if(mode==='elevation'){
    if(!t.land)rgb=[.1,.3,.43];
    else{
      const a=clamp(t.elevationMeters/MAX_TERRAIN_ELEVATION_METERS,0,1);
      rgb=[blend(.21,.86,a),blend(.39,.91,a),blend(.19,.95,a)];
    }
  }else rgb=ecotoneRGB(t);
  if(seasonal&&mode==='biome'){
    // This is a COLOR PREVIEW only; actual snow/ice meshes come later.
    const a=t.land?Math.max(t.snowCoverFraction,t.permanentIceClimate?.92:0):
      t.seaIceFraction;
    const snow=[.88,.94,.98];
    rgb=rgb.map((v,i)=>blend(v,snow[i],a*.9));
  }
  return rgb;
}
export function climateSummaryAt(direction,dayOfYear=172){
  const c=climateSample(direction,{dayOfYear});
  return {biome:c.biome,latitudeDeg:c.latitudeDeg,
    meanTemperatureC:c.meanAnnualTemperatureC,
    temperatureC:c.monthlyTemperatureC,
    annualPrecipitationMm:c.annualPrecipitationMm,
    daylightHours:c.solar.daylightHours,
    snowCoverFraction:c.snowCoverFraction,
    seaIceFraction:c.seaIceFraction,
    windBand:c.wind.band};
}
