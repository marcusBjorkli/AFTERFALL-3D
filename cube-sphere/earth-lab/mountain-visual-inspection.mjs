/* AFTERFALL P1.2 visual station: physical summit and safe close-up camera anchor.
 * Never creates a separate fake landmark, heightfield, platform or collision.
 */
import {MOUNTAIN_MASSIFS,EVEREST_REFERENCE_METERS} from './mountain-generator.mjs';
import {R,createTangentFrame,directionFromTangent,terrainSample,terrainHeight,
  worldToTangent} from './earth-model.mjs';

export const MOUNTAIN_VISUAL_REV='AF.MV.P1.3';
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

let cachedVista;
/** Select a low mountain shoulder facing a genuinely taller nearby ridge.
 * Only existing heightfield is used. No painted mountains or fake valleys.
 * This is a deterministic photo-location finder, not a world edit.
 */
export function selectRuggedMountainVista(){
 if(cachedVista)return {...cachedVista,direction:[...cachedVista.direction],
   targetDirection:[...cachedVista.targetDirection]};
 let best=null,bestScore=-Infinity;
 const main=MOUNTAIN_MASSIFS[0];
 const across=[-145,-125,-110,-95,-80,-65,-50,50,65,80,95,110,125,145];
 const along=[-220,-160,-100,-40,20,80,140,200];
 for(const akm of along)for(const bkm of across){
  const v=main.center.map((c,i)=>c+
    main.axis[i]*akm*1000/R+main.normal[i]*bkm*1000/R);
  const dir=normalized(v),s=terrainSample(dir);
  if(!s.land||s.heightMeters<700||s.heightMeters>4900)continue;
  const f=createTangentFrame(dir);
  const slope=Math.max(
    Math.abs(terrainHeight(directionFromTangent(f,250,0))-s.heightMeters),
    Math.abs(terrainHeight(directionFromTangent(f,0,250))-s.heightMeters))/250;
  if(slope>.23)continue;
  for(const r of [4500,6500,9000,12500,18000,27000]){
   for(let k=0;k<24;k++){
    const angle=k*Math.PI/12,x=Math.sin(angle)*r,z=Math.cos(angle)*r;
    const targetDir=directionFromTangent(f,x,z);
    const t=terrainSample(targetDir);
    const rise=t.heightMeters-s.heightMeters;
    if(!t.land||rise<900)continue;
    const worldTarget=worldToTangent(f,targetDir,t.heightMeters);
    const distance=Math.hypot(worldTarget[0],worldTarget[2]);
    if(distance>28500)continue;
    const eye=s.heightMeters+1.72;
    let obstruct=0;
    for(const part of [.15,.3,.45,.6,.75,.90]){
      const sampleDir=directionFromTangent(f,x*part,z*part);
      const ground=worldToTangent(f,sampleDir,terrainHeight(sampleDir))[1];
      const ray=eye+(worldTarget[1]-eye)*part;
      obstruct=Math.max(obstruct,ground-ray);
    }
    const visible=obstruct<3;
    const pitch=Math.atan2(worldTarget[1]-eye,distance);
    // Vertical angular size, not just remote elevation, determines whether
    // a player perceives an actual cliff/ridge rather than a flat horizon.
    const score=16*rise/distance+rise/1600-slope*2-
      Math.abs(s.heightMeters-2600)/3500-
      r/50000-(visible?0:6)-Math.max(0,obstruct)/250;
    if(score>bestScore){
      bestScore=score;
      best={
        success:true,direction:dir,targetDirection:targetDir,
        viewpointElevationMeters:s.heightMeters,targetElevationMeters:t.heightMeters,
        distanceToRidgeMeters:distance,verticalReliefMeters:rise,slope,
        yaw:Math.atan2(worldTarget[0],worldTarget[2]),
        pitch:Math.max(-.1,Math.min(.56,pitch)),
        lineOfSightLikely:visible,obstructionMeters:obstruct,
        mainMassifId:main.id,physicalTerrain:true,
        hillAndValleyReference:'Himalaya-inspired P1.3 tectonic relief'
      };
    }
   }
  }
 }
 if(!best)return {success:false,reason:'Ingen sikker fjellutsikt funnet'};
 cachedVista=best;
 return {...best,direction:[...best.direction],
   targetDirection:[...best.targetDirection]};
}
