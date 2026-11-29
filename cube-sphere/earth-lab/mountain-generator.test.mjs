import test from 'node:test';
import assert from 'node:assert/strict';
import {
 MOUNTAIN_MASSIFS,MOUNTAIN_SIDE_CHAINS,MOUNTAIN_STRUCTURE,
 mountainReliefSample,mountainStructureDiagnostics,MOUNTAIN_GENERATOR_REV,
 EVEREST_CLASS_SUMMIT,EVEREST_REFERENCE_METERS,MAX_MOUNTAIN_ELEVATION_METERS
} from './mountain-generator.mjs';
import {
 terrainSample,terrainHeight,faceCoords,faceDirection,
 createTangentFrame,directionFromTangent,tileMesh,meshGroundY,
 R,EARTH_SEED,continentalReliefSurvey
} from './earth-model.mjs';

const dot=(a,b)=>a.reduce((acc,v,i)=>acc+v*b[i],0);
const unit=a=>{const n=Math.hypot(...a);return a.map(v=>v/n)};
function atArc(center,axis,meters){
 const angle=meters/R;
 return unit(center.map((v,i)=>v*Math.cos(angle)+axis[i]*Math.sin(angle)));
}
function compare(actual,expected,tol=1e-8){
 assert.ok(Math.abs(actual-expected)<tol,actual+' != '+expected);
}
test('MG01: six nonparallel main systems, 17 divergent side chains',()=>{
 const diag=mountainStructureDiagnostics();
 assert.equal(diag.revision,MOUNTAIN_GENERATOR_REV);
 assert.equal(diag.mainMassifs,6);
 assert.equal(diag.sideChains,17);
 assert.equal(MOUNTAIN_MASSIFS.length,6);
 assert.equal(MOUNTAIN_SIDE_CHAINS.length,17);
 assert.ok(new Set(MOUNTAIN_MASSIFS.map(m=>m.bearingDegrees)).size>=5);
 for(const m of MOUNTAIN_MASSIFS){
   assert.ok(m.sides.length>=2);
   assert.ok(m.lengthMeters>1500e3&&m.lengthMeters<5000e3);
   assert.ok(m.sides.some(s=>s.angleFromParentDegrees>35));
   assert.ok(m.sides.some(s=>s.angleFromParentDegrees< -35));
   assert.ok(Math.abs(dot(m.center,m.axis))<1e-12);
   for(const side of m.sides){
     assert.ok(Math.abs(dot(side.center,side.axis))<1e-12);
     assert.ok(Math.abs(dot(side.center,side.normal))<1e-12);
     assert.ok(side.lengthMeters>=450e3);
     assert.equal(side.parentId,m.id);
   }
 }
});
test('MG02: physical massif heights are present in main ridges',()=>{
 for(const m of MOUNTAIN_MASSIFS){
   const h=terrainSample(m.center);
   assert.equal(h.land,true,'Main massif center must be land: '+m.id);
   assert.ok(h.heightMeters>=1500,'Massif '+m.id+' has no physical high terrain: '+h.heightMeters);
   assert.ok(h.heightMeters<=9000);
   assert.ok(h.mountainUpliftMeters>1400);
   assert.equal(h.mountainStructure,m.id);
   assert.ok(h.mainMassifUpliftMeters>0);
   compare(h.heightMeters,terrainHeight(m.center));
 }
});
test('MG03: side ranges form real highland relief away from the primary axes',()=>{
 const samples=MOUNTAIN_SIDE_CHAINS.map(s=>{
   const center=atArc(s.center,s.axis,s.lengthMeters*.50);
   const r=mountainReliefSample(center),t=terrainSample(center);
   return {s,relief:r,height:t.heightMeters,land:t.land};
 });
 const distinct=samples.filter(s=>s.land&&s.relief.sideChainMeters>250);
 assert.ok(distinct.length>=10,'Not enough actual dry side chains: '+distinct.length);
 for(const v of distinct){
   assert.ok(v.relief.totalMeters+v.relief.tectonicTroughMeters>=v.relief.sideChainMeters);
   assert.ok(v.height>150);
 }
});
test('MG04: localized summit shapes create peak and saddle contrasts',()=>{
 let prominent=0;
 for(const m of MOUNTAIN_MASSIFS){
   const peaks=[];
   for(let i=0;i<=30;i++){
     const center=atArc(m.center,m.axis,
       m.lengthMeters*(i/30-.5));
     const sample=mountainReliefSample(center);
     peaks.push(sample.summitMeters);
   }
   if(Math.max(...peaks)>90&&Math.max(...peaks)-Math.min(...peaks)>80)prominent++;
 }
 assert.ok(prominent>=4,'Too few pronounced summits: '+prominent);
});
test('MG05: mountains are deterministic and continuous at cube face boundaries',()=>{
 const dir=unit([1,0.332,1]),face=faceCoords(dir);
 const same=faceDirection(face.face,face.u,face.v);
 compare(terrainHeight(dir),terrainHeight(same),1e-5);
 const perturb=unit([dir[0]+1e-9,dir[1],dir[2]-1e-9]);
 assert.ok(Math.abs(terrainHeight(perturb)-terrainHeight(dir))<.02);
 assert.deepEqual(mountainReliefSample(dir),mountainReliefSample(dir));
 assert.equal(EARTH_SEED,206414);
 assert.equal(R,6371000);
});
test('MG06: mountain tile render shares exact source with terrain collision',()=>{
 const frame=createTangentFrame(MOUNTAIN_MASSIFS[4].center);
 const tile={x:-32,z:-32,size:64,id:'64:-32:-32'};
 const mesh=tileMesh(frame,tile,8);
 const actual=meshGroundY(mesh,0,0),expected=terrainHeight(frame.direction);
 assert.ok(Math.abs(actual-expected)<1.5,'Physical collision diverged '+actual+' / '+expected);
});
test('MG07: global high mountain share stays bounded, coast remains dry',()=>{
 const survey=continentalReliefSurvey(2048);
 assert.ok(survey.globalHighMountainFraction>.005);
 assert.ok(survey.globalHighMountainFraction<.35);
 assert.ok(survey.globalMountainFootprintFraction<.35);
 assert.equal(MOUNTAIN_STRUCTURE.physicalElevation,true);
 assert.equal(MOUNTAIN_STRUCTURE.geomorphologicalErosion,false);
});
test('MG08: invalid geography and unit inputs fail deterministically',()=>{
 assert.throws(()=>mountainReliefSample([0,0,0]),TypeError);
 assert.throws(()=>mountainReliefSample([NaN,0,0]),TypeError);
 assert.throws(()=>mountainReliefSample([1,0]),TypeError);
});

test('MG09: Everest-class summit is physical, localized and not height-clipped',()=>{
 const massif=MOUNTAIN_MASSIFS[0],diag=mountainStructureDiagnostics();
 assert.equal(diag.highestSummit.id,'M0-APEX');
 assert.equal(diag.highestSummit.referenceMeters,EVEREST_REFERENCE_METERS);
 assert.equal(MAX_MOUNTAIN_ELEVATION_METERS,9000);
 let max=-Infinity,minimumNear=Infinity;
 // Real-world 2 km horizontal spacing, independent of cube-face cells.
 for(let a=-10;a<=10;a++)for(let b=-10;b<=10;b++){
   const x=2000*a,z=2000*b;
   const v=massif.center.map((c,i)=>c+massif.axis[i]*x/R+massif.normal[i]*z/R);
   const d=unit(v),h=terrainSample(d);
   assert.equal(h.land,true);
   assert.ok(h.heightMeters>0&&h.heightMeters<MAX_MOUNTAIN_ELEVATION_METERS);
   max=Math.max(max,h.heightMeters);minimumNear=Math.min(minimumNear,h.heightMeters);
 }
 assert.ok(Math.abs(max-EVEREST_REFERENCE_METERS)<120,'Highest sampled summit: '+max);
 assert.ok(max-minimumNear>700,'Insufficient summit relief: '+(max-minimumNear));
 const flank=terrainSample(atArc(massif.center,massif.axis,80000));
 assert.ok(max-flank.heightMeters>1100,'No elevated summit over mountain shoulders');
 const atPeak=terrainSample(EVEREST_CLASS_SUMMIT.direction);
 assert.equal(atPeak.mountainStructure,'M0');
 assert.ok(atPeak.summitBoostMeters>2000);
 const frame=createTangentFrame(EVEREST_CLASS_SUMMIT.direction);
 const mesh=tileMesh(frame,{x:-32,z:-32,size:64,id:'summit'},8);
 assert.ok(Math.abs(meshGroundY(mesh,0,0)-atPeak.heightMeters)<1.5,
   'Summit collision and rendered terrain must agree');
});
