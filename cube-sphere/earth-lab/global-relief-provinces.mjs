/* AFTERFALL TerrainGenerator P1.4 – planetary geological relief provinces.
 * Deterministic ECEF geography on the 6 371 km sphere. Provinces supplement
 * M0–M5 main massifs: they do not replace them, nor claim hydraulic erosion.
 * Existing Earth-seed (206414), polar coordinates, landmask and max physical
 * height remain authoritative in earth-model.mjs.
 */
import {coherentPlanetNoise} from './terrain-generator.mjs';
export const GLOBAL_RELIEF_REV='AF.RELIEF.GLOBAL.P1.4';
export const GLOBAL_RELIEF_SEED=206414;
const R=6371000,D=Math.PI/180;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const length=a=>Math.hypot(...a);
const unit=a=>a.map(v=>v/length(a));
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const at=(lat,lon)=>[Math.cos(lat*D)*Math.cos(lon*D),Math.sin(lat*D),
  Math.cos(lat*D)*Math.sin(lon*D)];
function makeProvince(id,continentId,lat,lon,bearing,lengthKm,widthKm,peakMeters,salt,kind){
 const center=at(lat,lon);
 const east=unit([-Math.sin(lon*D),0,Math.cos(lon*D)]);
 const north=unit([-Math.sin(lat*D)*Math.cos(lon*D),Math.cos(lat*D),-Math.sin(lat*D)*Math.sin(lon*D)]);
 const axis=unit(north.map((x,i)=>x*Math.cos(bearing*D)+east[i]*Math.sin(bearing*D)));
 const normal=unit([center[1]*axis[2]-center[2]*axis[1],
   center[2]*axis[0]-center[0]*axis[2],center[0]*axis[1]-center[1]*axis[0]]);
 const halfLengthMeters=lengthKm*500,halfWidthMeters=widthKm*1000;
 return Object.freeze({id,continentId,latitudeDeg:lat,longitudeDeg:lon,
   bearingDegrees:bearing,center,axis,normal,halfLengthMeters,halfWidthMeters,
   peakMeters,salt,kind,
   cullingDot:Math.cos((halfLengthMeters+halfWidthMeters*3+100000)/R)});
}
/** Deliberately geographically scattered and non-parallel uplift provinces.
 * Each continent contains six distinct structural regions. Values are
 * fictional tectonic parameters, not real Earth geological coordinates.
 */
export const GLOBAL_RELIEF_PROVINCES=Object.freeze([
 makeProvince('C0-P1','C0',51,-13,42,1110,170,2900,5101,'orogenic'),
 makeProvince('C0-P2','C0',8,-10,-57,1380,165,3150,5102,'orogenic'),
 makeProvince('C0-P3','C0',46,51,76,1060,148,1950,5103,'upland'),
 makeProvince('C0-P4','C0',4,47,-28,1480,190,2580,5104,'fault-belt'),
 makeProvince('C0-P5','C0',29,-20,16,960,133,1920,5105,'fault-belt'),
 makeProvince('C0-P6','C0',39,3,-52,720,118,1700,5106,'upland'),
 makeProvince('C1-P1','C1',-3,141,35,1360,170,2680,5201,'fault-belt'),
 makeProvince('C1-P2','C1',5,159,-62,980,140,2100,5202,'upland'),
 makeProvince('C1-P3','C1',-29,124,76,1290,193,3200,5203,'orogenic'),
 makeProvince('C1-P4','C1',-47,152,-23,1410,153,2400,5204,'orogenic'),
 makeProvince('C1-P5','C1',-24,-161,48,1290,185,2800,5205,'fault-belt'),
 makeProvince('C1-P6','C1',-6,-171,-46,1010,145,1900,5206,'upland'),
 makeProvince('C2-P1','C2',52,-148,-36,1340,168,3100,5301,'orogenic'),
 makeProvince('C2-P2','C2',20,-135,65,1200,162,2780,5302,'fault-belt'),
 makeProvince('C2-P3','C2',59,-104,21,990,152,2150,5303,'upland'),
 makeProvince('C2-P4','C2',34,-78,-47,1310,192,3150,5304,'orogenic'),
 makeProvince('C2-P5','C2',10,-97,15,1200,170,2300,5305,'fault-belt'),
 makeProvince('C2-P6','C2',21,-71,-73,980,132,1850,5306,'upland')
]);
export const GLOBAL_RELIEF_PROFILE=Object.freeze({
 revision:GLOBAL_RELIEF_REV,seed:GLOBAL_RELIEF_SEED,
 planetRadiusMeters:R,
 continents:3,provinces:GLOBAL_RELIEF_PROVINCES.length,
 provincesPerContinent:6,
 physicalHeightfield:true,tectonicValleys:true,physicalCliffs:true,
 hydraulicErosion:false,glacialErosion:false,
 countryOrCityGeography:false
});
function provinceHeight(d,p){
 if(dot(d,p.center)<p.cullingDot)return null;
 const origin=dot(d,p.center);
 const along=R*Math.atan2(dot(d,p.axis),origin);
 const across=R*Math.asin(Math.max(-1,Math.min(1,dot(d,p.normal))));
 if(Math.abs(along)>p.halfLengthMeters+165000||
    Math.abs(across)>p.halfWidthMeters*3.5)return null;
 const salt=p.salt;
 // Slowly warped main ridge, flanking heights and cross-cut subordinate
 // ridges, continuous across every Cube-Sphere seam and tile boundary.
 const bend=40000*coherentPlanetNoise(d,110,salt);
 const halfW=p.halfWidthMeters*(.86+.14*coherentPlanetNoise(d,58,salt+1));
 const x=(across+bend)/halfW;
 const edge=smooth((along+p.halfLengthMeters+130000)/260000)*
   smooth((p.halfLengthMeters+130000-along)/260000);
 const mask=edge*Math.exp(-.5*x*x);
 if(mask<.0001)return null;
 const shoulder=p.peakMeters*mask*(.84+.16*
   smooth((coherentPlanetNoise(d,76,salt+2)+1)*.5));
 const a=coherentPlanetNoise(d,195,salt+3);
 const b=coherentPlanetNoise(d,620,salt+4);
 const c=coherentPlanetNoise(d,1820,salt+5);
 const crest=mask*(310*Math.pow(Math.max(0,1-Math.abs(a)/.43),2.8)+
   230*Math.pow(Math.max(0,1-Math.abs(b)/.45),3.1)+
   85*Math.pow(Math.max(0,1-Math.abs(c)/.44),3.1));
 const hollow=mask*(440*Math.pow(Math.min(1,Math.abs(a)/.7),1.4)+
   310*Math.pow(Math.min(1,Math.abs(b)/.7),1.6));
 // Fault-bounded scarp: a narrow, continuous physical height transition,
 // NOT an independently rendered vertical plane or an overhang.
 const faultBelt=smooth((coherentPlanetNoise(d,185,salt+6)-.08)/.30);
 const faultCoord=coherentPlanetNoise(d,1530,salt+7);
 // A wider, gently warped transition prevents the renderer from turning
 // sub-100m vertical height steps into parallel zigzag triangles. The
 // escarpment remains a steep, physical heightfield slope (not a decal).
 const faultWarp=.034*coherentPlanetNoise(d,790,salt+8);
 const fault=mask*faultBelt*790*(smooth((faultCoord+faultWarp+.08)/.16)-.5);
 const ridgeMeters=crest+Math.max(0,fault);
 const valleyMeters=Math.min(hollow+Math.max(0,-fault),shoulder*.60);
 const upliftMeters=Math.max(0,shoulder+ridgeMeters-valleyMeters);
 return {id:p.id,continentId:p.continentId,kind:p.kind,upliftMeters,
   ridgeMeters,valleyMeters,baseMeters:shoulder,mask};
}
/** Tectonic hierarchy query, independent of the current player/LOD/camera.
 * MAX-combine overlapping regions to avoid stacked unphysical uplift.
 */
export function globalReliefSample(direction){
 if(!Array.isArray(direction)||direction.length!==3||
    direction.some(x=>!Number.isFinite(x))||Math.hypot(...direction)<.5)
   throw TypeError('Global relief requires finite planet direction');
 const norm=length(direction),d=norm===1?direction:direction.map(v=>v/norm);
 let best=null;
 for(const p of GLOBAL_RELIEF_PROVINCES){
   const s=provinceHeight(d,p);
   if(s&&(!best||s.upliftMeters>best.upliftMeters))best=s;
 }
 return best??{id:null,continentId:null,kind:null,upliftMeters:0,
   ridgeMeters:0,valleyMeters:0,baseMeters:0,mask:0};
}
export function globalReliefDiagnostics(){
 return {...GLOBAL_RELIEF_PROFILE,
   provinceList:GLOBAL_RELIEF_PROVINCES.map(p=>({
     id:p.id,continentId:p.continentId,latitudeDeg:p.latitudeDeg,
     longitudeDeg:p.longitudeDeg,bearingDegrees:p.bearingDegrees,
     lengthKm:p.halfLengthMeters/500,halfWidthKm:p.halfWidthMeters/1000,
     peakPotentialMeters:p.peakMeters,kind:p.kind
   }))};
}
