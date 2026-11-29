import test from 'node:test';
import assert from 'node:assert/strict';
import {directionAt,faceDirection,terrainSample,chooseSpawn,EARTH_SEED,R} from './earth-model.mjs';
import {solarDay,globalWind,classifyBiome,climateSample,biomeRGB,
  BIOME_PALETTE,BIOME_REVISION,CLIMATE_REVISION,AXIAL_TILT_DEGREES} from './planet-climate-biomes.mjs';
const eps=1e-8;
const near=(a,b,tol=eps)=>assert.ok(Math.abs(a-b)<tol, a+' != '+b);
test('BC01: solstices, equinoxes and polar day/night both hemispheres',()=>{
  near(AXIAL_TILT_DEGREES,23.44);
  near(solarDay(0,80).daylightHours,12);
  near(solarDay(0,172).daylightHours,12);
  near(solarDay(90,172).daylightHours,24);
  near(solarDay(90,355).daylightHours,0);
  near(solarDay(-90,172).daylightHours,0);
  near(solarDay(-90,355).daylightHours,24);
  assert.equal(solarDay(89,172).polarDay,true);
  assert.equal(solarDay(-89,172).polarNight,true);
  near(solarDay(90,80).daylightHours,12,1e-4);
  for(const day of [0,30,80,172,264,355])
    for(const lat of [-90,-60,-24,0,24,60,90]){
      const sol=solarDay(lat,day);
      assert.ok(sol.daylightHours>=0&&sol.daylightHours<=24);
      assert.ok(sol.dailyMeanInsolationWattsM2>=0);
    }
  assert.throws(()=>solarDay(91,100));
  assert.throws(()=>solarDay(-90,365));
});
test('BC02: seeded Earth pole continuity, seasonal reversals and no forced Antarctic continent',()=>{
  assert.equal(R,6371000);
  assert.equal(EARTH_SEED,206414);
  for(const lat of [90,-90]){
    const a=climateSample(directionAt(lat,0),{dayOfYear:172});
    const b=climateSample(directionAt(lat,120),{dayOfYear:172});
    const c=climateSample(directionAt(lat,-120),{dayOfYear:172});
    near(a.monthlyTemperatureC,b.monthlyTemperatureC,1e-7);
    near(a.annualPrecipitationMm,b.annualPrecipitationMm,1e-5);
    near(a.annualPrecipitationMm,c.annualPrecipitationMm,1e-5);
    assert.equal(a.land,terrainSample(directionAt(lat,0)).land);
    const opposingSolstice=climateSample(directionAt(lat,0),{dayOfYear:355});
    assert.ok(a.solar.daylightHours!==opposingSolstice.solar.daylightHours);
  }
  const north=climateSample(directionAt(60,20),{dayOfYear:172});
  const northWinter=climateSample(directionAt(60,20),{dayOfYear:355});
  const south=climateSample(directionAt(-60,20),{dayOfYear:172});
  const southSummer=climateSample(directionAt(-60,20),{dayOfYear:355});
  assert.ok(north.monthlyTemperatureC>northWinter.monthlyTemperatureC);
  assert.ok(south.monthlyTemperatureC<southSummer.monthlyTemperatureC);
  assert.equal(north.physicalSnow,false);
  assert.equal(north.physicalSeaIce,false);
});
test('BC03: all six cube faces share identical climate and biome values on matching seam directions',()=>{
  const seamVectors=[
    [1,1,0],[1,-1,0],[1,0,1],[-1,0,1],
    [0,1,1],[0,-1,-1],[-1,-1,-1],[1,1,1]
  ];
  for(const vector of seamVectors){
    const a=climateSample(vector,{dayOfYear:355});
    const normalized=vector.map(v=>v/Math.hypot(...vector));
    const b=climateSample(normalized,{dayOfYear:355});
    near(a.meanAnnualTemperatureC,b.meanAnnualTemperatureC,1e-7);
    near(a.annualPrecipitationMm,b.annualPrecipitationMm,1e-7);
    assert.equal(a.biome,b.biome);
  }
  // Explicitly compare independently generated UVs on adjacent cube faces.
  for(const u of [-1,-.7,-.1,.4,1]){
    for(const [a,b] of [
      [faceDirection('+X',u,1),faceDirection('+Y',1,u)],
      [faceDirection('+X',u,-1),faceDirection('-Y',1,-u)],
      [faceDirection('+X',1,u),faceDirection('-Z',-1,u)],
      [faceDirection('+X',-1,u),faceDirection('+Z',1,u)],
      [faceDirection('+Y',u,1),faceDirection('-Z',-u,1)],
      [faceDirection('+Y',u,-1),faceDirection('+Z',u,1)]
    ]){
      for(let i=0;i<3;i++)near(a[i],b[i]);
      const ac=climateSample(a,{dayOfYear:355});
      const bc=climateSample(b,{dayOfYear:355});
      near(ac.monthlyTemperatureC,bc.monthlyTemperatureC,1e-7);
      near(ac.annualPrecipitationMm,bc.annualPrecipitationMm,1e-7);
      assert.equal(ac.biome,bc.biome);
    }
  }
  for(const face of ['+Y','-Y']){
    const pole=climateSample(faceDirection(face,0,0));
    assert.ok(Math.abs(pole.latitudeDeg)===90);
    assert.ok(pole.solar.polarDay||pole.solar.polarNight);
  }
});
test('BC04: biome classes are climate-driven, winter surface colors are PREVIEW, RGB values finite',()=>{
  const biomes=[
    classifyBiome({land:true,meanAnnualTemperatureC:25,warmestMonthC:29,annualPrecipitationMm:2400,elevationMeters:50,continentality:.4}),
    classifyBiome({land:true,meanAnnualTemperatureC:28,warmestMonthC:38,annualPrecipitationMm:140,elevationMeters:50,continentality:.9}),
    classifyBiome({land:true,meanAnnualTemperatureC:-14,warmestMonthC:-3,annualPrecipitationMm:450,elevationMeters:2600,continentality:1}),
    classifyBiome({land:true,meanAnnualTemperatureC:-10,warmestMonthC:7,annualPrecipitationMm:130,elevationMeters:200,continentality:.8})
  ];
  assert.deepEqual(biomes,['tropical_rainforest','hot_desert','ice_sheet','polar_desert']);
  const places=[[0,0],[20,20],[47,0],[68,60],[-80,0],[90,0],[-90,0]];
  for(const [lat,lon] of places){
    const climate=climateSample(directionAt(lat,lon),{dayOfYear:355});
    assert.ok(BIOME_PALETTE[climate.biome]);
    assert.equal(climate.biomeRevision,BIOME_REVISION);
    assert.equal(climate.revision,CLIMATE_REVISION);
    assert.ok(climate.annualPrecipitationMm>=55);
    assert.ok(climate.monthlyPrecipitationMm>=0);
    assert.ok(climate.orographicFactor>=.42);
    assert.ok(climate.nominalRunoffMm>=0);
    for(const mode of ['biome','temperature','precipitation','elevation']){
      const rgb=biomeRGB(climate,{mode});
      assert.equal(rgb.length,3);for(const c of rgb)assert.ok(c>=0&&c<=1);
    }
  }
});
test('BC05: global landscape has plausible main biomes, wind bands and deterministic repeat',()=>{
  const found=new Set();
  for(let lat=-85;lat<=85;lat+=10)for(let lon=-175;lon<=175;lon+=10){
    const direction=directionAt(lat,lon);
    const a=climateSample(direction,{dayOfYear:172});
    const b=climateSample(direction,{dayOfYear:172});
    assert.deepEqual(a,b);
    if(a.land)found.add(a.biome);
  }
  assert.ok(found.has('tropical_rainforest')||found.has('tropical_seasonal_forest'));
  assert.ok(found.has('hot_desert')||found.has('savanna'));
  assert.ok(found.has('temperate_forest')||found.has('temperate_rainforest'));
  assert.ok(found.has('tundra')||found.has('polar_desert')||found.has('ice_sheet'));
  assert.equal(globalWind(20).band,'trade-easterlies');
  assert.equal(globalWind(45).band,'midlatitude-westerlies');
  assert.equal(globalWind(74).band,'polar-easterlies');
  assert.throws(()=>globalWind(-100));
});
