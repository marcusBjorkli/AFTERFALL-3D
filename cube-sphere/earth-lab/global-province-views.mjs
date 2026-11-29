/* AFTERFALL P1.4 – deterministic viewpoint for every geological province.
 * Navigates real planet terrain and leaves all camera/collision parameters
 * unchanged; used by the global ADM travel button.
 */
import {GLOBAL_RELIEF_PROVINCES} from './global-relief-provinces.mjs';
import {createTangentFrame,directionFromTangent,terrainHeight,
 terrainSample,worldToTangent} from './earth-model.mjs';
export const GLOBAL_PROVINCE_VIEWS_REV='AF.PROVINCES.VIEW.P1.4';
const cache=new Map();
export function globalProvinceView(index){
 if(!Number.isInteger(index)||index<0)throw RangeError('Invalid geological province index');
 const idx=index%GLOBAL_RELIEF_PROVINCES.length;
 if(cache.has(idx))return {...cache.get(idx),
   direction:cache.get(idx).direction.slice(),
   targetDirection:cache.get(idx).targetDirection.slice()};
 const p=GLOBAL_RELIEF_PROVINCES[idx];
 // A province's center is not necessarily its summit. A fixed regional
 // search locates the real tallest crest and then finds a lower shoulder
 // from which the player can clearly see the height difference.
 const region=createTangentFrame(p.center);
 let targetDirection=p.center,target=terrainSample(p.center);
 for(let x=-80000;x<=80000;x+=10000)for(let z=-80000;z<=80000;z+=10000){
   const d=directionFromTangent(region,x,z),s=terrainSample(d);
   if(s.land&&s.heightMeters>target.heightMeters){target=s;targetDirection=d}
 }
 const tangent=createTangentFrame(targetDirection);
 let best=null,bestScore=Infinity;
 for(const radius of [5000,8000,12000,18000,27000,34000]){
   for(let j=0;j<24;j++){
     const theta=j*Math.PI/12,x=radius*Math.cos(theta),z=radius*Math.sin(theta);
     const dir=directionFromTangent(tangent,x,z);
     const sample=terrainSample(dir);
     if(!sample.land||sample.heightMeters<100||sample.heightMeters>4500)continue;
     const f=createTangentFrame(dir);
     const ex=terrainHeight(directionFromTangent(f,250,0));
     const nz=terrainHeight(directionFromTangent(f,0,250));
     const slope=Math.max(Math.abs(ex-sample.heightMeters),
       Math.abs(nz-sample.heightMeters))/250;
     if(slope>.22)continue;
     const targetLocal=worldToTangent(f,targetDirection,target.heightMeters);
     const distance=Math.hypot(targetLocal[0],targetLocal[2]);
     const rise=targetLocal[1]-sample.heightMeters-1.72;
     if(distance>38000||distance<1000||Math.abs(rise)<300)continue;
     const pitch=Math.atan2(rise,distance);
     let obstruction=0;
     for(const part of [.15,.3,.5,.7,.85]){
       const d=directionFromTangent(f,targetLocal[0]*part,
         targetLocal[2]*part);
       const local=worldToTangent(f,d,terrainHeight(d))[1];
       const sight=sample.heightMeters+1.72+rise*part;
       obstruction=Math.max(obstruction,local-sight);
     }
     // Angular relief in the camera matters more than raw mountain height:
     // at 22 km a 500 m rise barely clears the horizon. Prefer real nearby
     // slopes, while retaining safe standing ground and tested line of sight.
     const score=slope*3+radius/32000-
       Math.min(5,Math.abs(rise)/distance*45)+(rise<0?2:0)+
       (obstruction>30?4+obstruction/250:0);
     if(score<bestScore){
       bestScore=score;
       best={success:true,provinceId:p.id,continentId:p.continentId,
         provinceKind:p.kind,direction:dir,targetDirection:targetDirection,
         viewpointElevationMeters:sample.heightMeters,
         targetElevationMeters:target.heightMeters,
         verticalReliefMeters:target.heightMeters-sample.heightMeters,
         distanceMeters:distance,yaw:Math.atan2(targetLocal[0],targetLocal[2]),
         pitch:Math.max(-.45,Math.min(.55,pitch)),
         slope,lineOfSightLikely:obstruction<30,
         physicalTerrain:true};
     }
   }
 }
 if(!best)return {success:false,provinceId:p.id,
   reason:'Ingen forsvarlig utkikksposisjon funnet i valgt provins'};
 cache.set(idx,best);
 return {...best,direction:best.direction.slice(),
   targetDirection:best.targetDirection.slice()};
}
