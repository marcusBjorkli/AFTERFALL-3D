import test from 'node:test';
import assert from 'node:assert/strict';
import {R,EARTH_SEED,terrainSample,directionAt} from './earth-model.mjs';
import {climateSample,ecotoneRGB,classifyBiome,biomeRGB,BIOME_REVISION}
  from './planet-climate-biomes.mjs';
const N=8192,phi=(1+Math.sqrt(5))/2;
const counts=new Map();
let coast=0;
for(let i=0;i<N;i++){
  const y=1-2*(i+.5)/N,theta=2*Math.PI*i/phi,r=Math.sqrt(1-y*y);
  const d=[r*Math.cos(theta),y,r*Math.sin(theta)];
  const c=climateSample(d,{dayOfYear:172,orographic:false});
  counts.set(c.biome,(counts.get(c.biome)||0)+1);
  coast+=!c.land;
}
const share=x=>(counts.get(x)||0)/N;
test('B211.01: climatic bands produce a variety of arid, humid and boreal environments without quotas',()=>{
  assert.equal(EARTH_SEED,206414);assert.equal(R,6371000);
  assert.ok(share('hot_desert')>.02,'hot desert effectively absent');
  assert.ok(share('hot_desert')<.12,'drylands occupy implausibly large portion');
  assert.ok(share('tropical_rainforest')>.008,'equatorial rainforests effectively absent');
  assert.ok(share('steppe')>.005,'semi-arid transition missing');
  assert.ok(share('boreal_forest')>.012,'cold forest missing');
  assert.ok(share('tundra')+share('polar_desert')>.007,'polar environments missing');
  assert.ok(counts.size>=11);
  assert.ok(Math.abs(coast/N-.5815)<.01,'terrain land-ocean unchanged');
  console.log('Deterministic 8192 equal-area biome share:',Object.fromEntries(
    [...counts].sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,Number((v/N*100).toFixed(2))])));
});
test('B211.02: biome calibration uses climate input instead of quotas or geography regions',()=>{
  const ocean=classifyBiome({land:false,meanAnnualTemperatureC:35,warmestMonthC:40,
    annualPrecipitationMm:0,elevationMeters:-100,continentality:0});
  assert.equal(ocean,'ocean');
  const desert={land:true,meanAnnualTemperatureC:27,warmestMonthC:36,
    annualPrecipitationMm:130,elevationMeters:250,continentality:.8};
  assert.equal(classifyBiome(desert),'hot_desert');
  assert.equal(classifyBiome({...desert,annualPrecipitationMm:2400}),'tropical_rainforest');
  assert.equal(classifyBiome({...desert,annualPrecipitationMm:870}),'savanna');
  assert.equal(BIOME_REVISION,'A.3.9.1.3.4.3.B.2.1');
});
test('B211.03: ecotone palette is continuous-ish at thresholds and does not change land or elevation',()=>{
  const base=climateSample(directionAt(27,18),{dayOfYear:172});
  const baseRgb=ecotoneRGB(base);
  for(const rgb of [baseRgb,biomeRGB(base),biomeRGB(base,{mode:'temperature'}),
    biomeRGB(base,{mode:'precipitation'})]){
    assert.equal(rgb.length,3);
    for(const v of rgb)assert.ok(Number.isFinite(v)&&v>=0&&v<=1);
  }
  assert.deepEqual(ecotoneRGB({...base,land:false}),[0x2d/255,0x70/255,0x8d/255]);
  const synthetic={...base,land:true,elevationMeters:100,continentality:.7,
    meanAnnualTemperatureC:22,warmestMonthC:31,
    annualPrecipitationMm:400};
  let former=null;
  for(let p=360;p<=450;p+=5){
    const rgb=ecotoneRGB({...synthetic,annualPrecipitationMm:p});
    if(former){
      assert.ok(Math.max(...rgb.map((v,i)=>Math.abs(v-former[i])))<.25);
    }
    former=rgb;
  }
  assert.equal(terrainSample(directionAt(27,18)).heightMeters,base.elevationMeters*
    (base.land?1:0)+(base.land?0:terrainSample(directionAt(27,18)).heightMeters));
});
test('B211.04: pole and cube-face edges remain deterministic and finite after calibration',()=>{
  for(const lat of [-90,-75,-30,0,30,75,90]){
    for(const day of [80,172,355]){
      const d=directionAt(lat,0),a=climateSample(d,{dayOfYear:day});
      const b=climateSample(d,{dayOfYear:day});
      assert.deepEqual(a,b);
      assert.ok(Number.isFinite(a.monthlyTemperatureC));
      assert.ok(Number.isFinite(a.annualPrecipitationMm));
      assert.ok(Number.isFinite(a.orographicFactor));
    }
  }
});
