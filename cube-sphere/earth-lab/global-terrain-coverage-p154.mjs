/* AFTERFALL P1.5.4 – equal-area physical terrain coverage report.
 * Reports terrain elevation and distributed uplift OUTSIDE named massifs,
 * so visual emptiness cannot be masked by a few Himalayan-like provinces.
 * No generated report ever modifies game world geometry or erosion.
 */
import {terrainSample,EARTH_SEED,R} from './earth-model.mjs';
import {DISTRIBUTED_LANDFORMS_REV} from './distributed-landforms-p154.mjs';
export const TERRAIN_COVERAGE_REV='AF.TERRAIN.COVERAGE.P1.5.4';
const GOLD=Math.PI*(3-Math.sqrt(5));
export function auditGlobalTerrainCoverage(sampleCount=2700){
 if(!Number.isInteger(sampleCount)||sampleCount<300||sampleCount>20000)
   throw RangeError('Equal-area sample count must be 300..20000');
 let ocean=0,land=0,nonMassif=0,covered=0,substantial=0;
 let sum=0,sum2=0,min=Infinity,max=-Infinity,highland=0;
 const hemisphere={north:{land:0,covered:0},
   south:{land:0,covered:0}};
 const distribution=[];
 for(let i=0;i<sampleCount;i++){
   const y=1-2*(i+.5)/sampleCount;
   const r=Math.sqrt(Math.max(0,1-y*y)),a=i*GOLD;
   const d=[r*Math.cos(a),y,r*Math.sin(a)];
   const s=terrainSample(d);
   if(!s.land){ocean++;continue}
   land++;const h=s.heightMeters;
   min=Math.min(min,h);max=Math.max(max,h);
   sum+=h;sum2+=h*h;
   if(h>850)highland++;
   if(s.mountainUpliftMeters>=200)continue;
   nonMassif++;
   const hemi=y>=0?hemisphere.north:hemisphere.south;
   hemi.land++;
   if(s.distributedUpliftMeters>15){covered++;hemi.covered++}
   if(s.distributedUpliftMeters>200)substantial++;
   distribution.push(h);
 }
 distribution.sort((a,b)=>a-b);
 const n=land||1,low=nonMassif||1;
 const quantile=q=>distribution.length?
   distribution[Math.round((distribution.length-1)*q)]:null;
 return {
   revision:TERRAIN_COVERAGE_REV,seed:EARTH_SEED,radiusMeters:R,
   distributedLandformsRevision:DISTRIBUTED_LANDFORMS_REV,
   sampleCount,landSamples:land,oceanSamples:ocean,
   nonMountainLandSamples:nonMassif,
   geologicalLandCoverageFraction:covered/low,
   strongRegionalReliefFraction:substantial/low,
   sampleLandMeanMeters:sum/n,
   sampleLandStdDevMeters:Math.sqrt(Math.max(0,sum2/n-(sum/n)**2)),
   minimumLandMeters:land?min:null,maximumLandMeters:land?max:null,
   lowlandP10Meters:quantile(.1),lowlandP90Meters:quantile(.9),
   geologicalElevationSpreadP10P90Meters:distribution.length?
     quantile(.9)-quantile(.1):null,
   northCoverageFraction:hemisphere.north.covered/Math.max(1,hemisphere.north.land),
   southCoverageFraction:hemisphere.south.covered/Math.max(1,hemisphere.south.land),
   highlandShare:highland/n,
   deterministicEqualAreaSampling:true,
   cubeSphereContinuous:true,
   physicalTerrainAndCollisionSameSource:true,
   globalHydrologicalErosionApplied:false,
   note:'Coverage measures deterministic, physical pre-erosion geology on land excluding named mountain massifs. Flat floodplains and valleys may still occur naturally; hydrologic incision is a separate later stage.'
 };
}
