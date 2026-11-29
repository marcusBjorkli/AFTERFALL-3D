/* AFTERFALL P1.2 visual station: physical summit and safe close-up camera anchor.
 * Never creates a separate fake landmark, heightfield, platform or collision.
 */
import {MOUNTAIN_MASSIFS,EVEREST_REFERENCE_METERS} from './mountain-generator.mjs';
import {R,createTangentFrame,directionFromTangent,terrainSample,terrainHeight,
  worldToTangent} from './earth-model.mjs';

export const MOUNTAIN_VISUAL_REV='AF.MV.P1.2';
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const normalized=a=>{const n=Math.hypot(...a);return a.map(v=>v/n)};
const main=MOUNTAIN_MASSIFS[0];
function offsetAlongMassif(x,z){
 const v=main.center.map((c,i)=>c+main.axis[i]*x/R+main.normal[i]*z/R);
 return normalized(v);
}
let cachedPeak;
export function inspectHighestSummit(){
 if(cachedPeak)return {...cachedPeak,direction:[...cachedPeak.direction]};
 // Deterministic physical search around the M0 massif uplift peak.
 // The documented reference is not imposed by overwriting sampled heights.
 let highest={heightMeters:-Infinity,direction:main.center,alongMeters:0,acrossMeters:0};
 const examine=(x,z)=>{
   const d=offsetAlongMassif(x,z),sample=terrainSample(d);
   if(sample.land&&sample.heightMeters>highest.heightMeters)
     highest={direction:d,heightMeters:sample.heightMeters,alongMeters:x,acrossMeters:z};
 };
 for(let x=-15000;x<=15000;x+=750)
   for(let z=-15000;z<=15000;z+=750)examine(x,z);
 const coarse={...highest};
 for(let x=coarse.alongMeters-1500;x<=coarse.alongMeters+1500;x+=150)
   for(let z=coarse.acrossMeters-1500;z<=coarse.acrossMeters+1500;z+=150)
     examine(x,z);
 cachedPeak=Object.freeze({
   ...highest,referenceMeters:EVEREST_REFERENCE_METERS,mainMassifId:main.id,
   physical:true,seed:206414,method:'geodetic multi-resolution terrainSample'
 });
 return {...cachedPeak,direction:[...cachedPeak.direction]};
}
export function selectHighestSummitView(){
 const summit=inspectHighestSummit(),summitFrame=createTangentFrame(summit.direction);
 let best=null;
 for(const radius of [9000,11000,13000,15000,17000]){
   for(let i=0;i<36;i++){
     const bearing=i*Math.PI/18;
     const dir=directionFromTangent(summitFrame,Math.cos(bearing)*radius,
       Math.sin(bearing)*radius);
     const ground=terrainSample(dir);
     if(!ground.land||ground.heightMeters<500||ground.heightMeters>8500)continue;
     const frame=createTangentFrame(dir);
     const east=terrainHeight(directionFromTangent(frame,250,0));
     const north=terrainHeight(directionFromTangent(frame,0,250));
     const slope=Math.max(Math.abs(east-ground.heightMeters),
       Math.abs(north-ground.heightMeters))/250;
     if(slope>.25)continue;
     const target=worldToTangent(frame,summit.direction,summit.heightMeters);
     const distance=Math.hypot(target[0],target[2]);
     if(distance>18100)continue; // within the existing local quadtree visibility cap
     const yaw=Math.atan2(target[0],target[2]);
     const pitch=Math.atan2(target[1]-ground.heightMeters-1.72,distance);
     // Favor high-but-safe shoulders with the peak still above the observer,
     // then nearer terrain to preserve useful local LOD for visual review.
     const difference=summit.heightMeters-ground.heightMeters;
     if(difference<350||pitch<-.1)continue;
     const score=slope*4+radius/45000+Math.abs(difference-1500)/6000;
     if(!best||score<best.score)
       best={direction:dir,viewpointElevationMeters:ground.heightMeters,
         summitElevationMeters:summit.heightMeters,
         distanceToSummitMeters:distance,slope,yaw,pitch,score,
         referenceMeters:EVEREST_REFERENCE_METERS,mainMassifId:main.id,
         hasPhysicalTerrain:true,actualLineOfSightValidated:false};
   }
 }
 if(!best)return {success:false,reason:'Ingen trygg lokal fjellutsikt i dagens geometri'};
 const {score,...view}=best;
 return {success:true,...view};
}
