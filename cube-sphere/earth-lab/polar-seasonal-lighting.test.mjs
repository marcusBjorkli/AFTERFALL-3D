import test from 'node:test';
import assert from 'node:assert/strict';
import {directionAt,R,EARTH_SEED,terrainSample} from './earth-model.mjs';
import {solarDay,climateSample,seaIceClimateProxy,AXIAL_TILT_DEGREES}
 from './planet-climate-biomes.mjs';
import {solarDirection,solarElevation,localLightEnvelope,globalHourForLocalNoon,POLAR_LIGHT_REVISION}
 from './polar-seasonal-lighting.mjs';

test('PL01 solar vector uses actual axial tilt, globe north and south illumination reverse',()=>{
  assert.equal(AXIAL_TILT_DEGREES,23.44);
  assert.equal(R,6371000);assert.equal(EARTH_SEED,206414);
  const n=directionAt(90,0),s=directionAt(-90,0);
  const jun=solarDirection(172,12),dec=solarDirection(355,12);
  assert.ok(jun.declinationDeg>23&&dec.declinationDeg< -23);
  assert.ok(Math.abs(Math.hypot(...jun.direction)-1)<1e-12);
  assert.ok(solarElevation(n,172,12).directlyIlluminated);
  assert.ok(!solarElevation(s,172,12).directlyIlluminated);
  assert.ok(!solarElevation(n,355,12).directlyIlluminated);
  assert.ok(solarElevation(s,355,12).directlyIlluminated);
  assert.ok(solarElevation(n,172,0).altitudeDeg>0);
  assert.ok(solarElevation(n,355,0).altitudeDeg<0);
  assert.equal(POLAR_LIGHT_REVISION,'A.3.9.1.3.4.3.B.1.1');
});
test('PL02 correct sunrise/noon/sunset at reference meridian and explicit polar night',()=>{
  const equator=directionAt(0,90);
  assert.ok(solarElevation(equator,80,12).altitudeDeg>85);
  assert.ok(Math.abs(solarElevation(equator,80,6).altitudeDeg)<2);
  assert.ok(solarElevation(equator,80,0).altitudeDeg< -85);
  assert.ok(solarElevation(directionAt(80,0),355,12).altitudeDeg<0);
  assert.equal(solarDay(80,355).daylightHours,0);
  const dark=localLightEnvelope(directionAt(80,0),355,12);
  assert.equal(dark.directLightIntensity,0);
  assert.ok(dark.skyFillIntensity<.07);
  const day=localLightEnvelope(directionAt(80,0),172,12);
  assert.ok(day.directLightIntensity>0);
  assert.ok(day.skyFillIntensity>dark.skyFillIntensity);
  assert.throws(()=>solarDirection(172,-1));
  assert.throws(()=>solarDirection(172,25));
  assert.throws(()=>solarDirection(365,12));
});
test('PL03 ocean temperature inertia and spatial modulation constrain polar sea-ice climate proxy',()=>{
  const winter=seaIceClimateProxy({land:false,latitudeDeg:78,
    monthlyTemperatureC:-24,meanAnnualTemperatureC:-12,regionalVariation:0});
  const summer=seaIceClimateProxy({land:false,latitudeDeg:78,
    monthlyTemperatureC:1,meanAnnualTemperatureC:-12,regionalVariation:0});
  assert.ok(winter.seaIceFraction>summer.seaIceFraction);
  assert.ok(winter.seaIceFraction>.85);
  assert.ok(summer.seaIceFraction>=0&&summer.seaIceFraction<=1);
  const temperate=seaIceClimateProxy({land:false,latitudeDeg:35,
    monthlyTemperatureC:-8,meanAnnualTemperatureC:5,regionalVariation:0});
  assert.equal(temperate.seaIceFraction,0);
  assert.equal(seaIceClimateProxy({land:true,latitudeDeg:90,
    monthlyTemperatureC:-30,meanAnnualTemperatureC:-15}).seaIceFraction,0);
  assert.throws(()=>seaIceClimateProxy({land:false,latitudeDeg:95,
    monthlyTemperatureC:-24,meanAnnualTemperatureC:-12}));
});
test('PL04 actual procedural poles keep their land/ocean mask, seasonal ice indicator and surface fixed',()=>{
  for(const lat of [90,-90,75,-75]){
    const dir=directionAt(lat,0),ref=terrainSample(dir);
    const june=climateSample(dir,{dayOfYear:172});
    const december=climateSample(dir,{dayOfYear:355});
    assert.equal(june.land,ref.land);
    assert.equal(december.land,ref.land);
    assert.equal(june.elevationMeters,ref.land?ref.heightMeters:0);
    assert.equal(june.physicalSeaIce,false);
    assert.equal(june.physicalSnow,false);
    assert.equal(june.seaIceClimatic,true);
    for(const c of [june,december]){
      assert.ok(c.seaIceFraction>=0&&c.seaIceFraction<=1);
      assert.ok(Number.isFinite(c.monthlyTemperatureC));
    }
  }
  const northWinter=climateSample(directionAt(90,0),{dayOfYear:355});
  const northSummer=climateSample(directionAt(90,0),{dayOfYear:172});
  assert.ok(northWinter.seaIceFraction>=northSummer.seaIceFraction);
  const southWinter=climateSample(directionAt(-90,0),{dayOfYear:172});
  const southSummer=climateSample(directionAt(-90,0),{dayOfYear:355});
  assert.ok(southWinter.seaIceFraction>=southSummer.seaIceFraction);
});

test('PL05 P1.5.4A.1: every globe travel direction gets local noon regardless of the 90E clock reference',()=>{
 for(const [lat,lon,day] of [
   [48.034,-18.254,172],[-.867,7.031,172],[49.595,56.613,172],
   [3,150,172],[-35,-170,355],[23,179.999,80],[0,-179.999,80],
   [75,0,172],[-75,0,355]]){
   const d=directionAt(lat,lon);
   const hour=globalHourForLocalNoon(d);
   assert.ok(hour>=0&&hour<24);
   const solar=solarElevation(d,day,hour);
   const expected=90-Math.abs(lat-solar.declinationDeg);
   assert.ok(Math.abs(solar.altitudeDeg-expected)<1e-9,
      JSON.stringify({lat,lon,day,hour,alt:solar.altitudeDeg,expected}));
   assert.ok(solar.altitudeDeg>5);
 }
 const southWinter=directionAt(-85,60),polarWinterHour=globalHourForLocalNoon(southWinter);
 assert.ok(solarElevation(southWinter,172,polarWinterHour).altitudeDeg<0,
   'Do not suppress actual polar night');
 assert.throws(()=>globalHourForLocalNoon([NaN,0,1]),TypeError);
 assert.throws(()=>globalHourForLocalNoon([0,0,0]),RangeError);
});