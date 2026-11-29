/* H.5.1 — diagnostic continental runoff visualization on the globe.
 * Coarse receiver links are geodesically subdivided, then masked against the
 * real procedural sea/land mask. This avoids straight line chords through the
 * sea, without pretending the coarse paths are surveyed riverbeds.
 */
import {R,terrainHeight} from './earth-model.mjs';
const norm=a=>{const m=Math.hypot(...a);return a.map(v=>v/m)};
const mix=(a,b,t)=>norm(a.map((v,i)=>v+(b[i]-v)*t));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function planetaryFlowLineData(hydrology,month,{
  radius=3.058,maxStepKm=24,
  heightAt=terrainHeight
}={}){
  if(!hydrology?.guides)throw TypeError('Planetary hydrology model required');
  if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(maxStepKm)||
     maxStepKm<3||maxStepKm>150||typeof heightAt!=='function')
    throw RangeError('Invalid globe sampling settings');
  const guides=hydrology.guides(month);
  const positions=[],colors=[];
  let minFlow=Infinity,maxFlow=0,guideCount=0,segmentCount=0;
  for(const edge of guides){
    const q=edge.modeledMonthlyMeanM3s;
    if(!(q>0)||!Number.isFinite(q))continue;
    const a=edge.fromDirection,b=edge.toDirection;
    const dot=clamp(a.reduce((s,v,i)=>s+v*b[i],0),-1,1);
    const spanKm=Math.acos(dot)*R/1000;
    const steps=clamp(Math.ceil(spanKm/maxStepKm),2,96);
    const strength=clamp(Math.log10(1+q)/6,0,1);
    const rgb=[.16+.45*strength,.34+.60*strength,.45+.52*strength];
    let visible=false;
    let previous=mix(a,b,0);
    let dry=heightAt(previous)>0;
    for(let i=1;i<=steps;i++){
      const next=mix(a,b,i/steps),nextDry=heightAt(next)>0;
      // Do not paint coarse routes over ocean or connect disconnected land
      // through a sea body. Shoreline resolution is a guide only.
      if(dry&&nextDry){
        for(const d of [previous,next]){
          for(let k=0;k<3;k++){
            positions.push(d[k]*radius);
            colors.push(rgb[k]);
          }
        }
        visible=true;segmentCount++;
      }
      previous=next;dry=nextDry;
    }
    if(visible){
      guideCount++;
      minFlow=Math.min(minFlow,q);maxFlow=Math.max(maxFlow,q);
    }
  }
  return {
    positions:Float32Array.from(positions),
    colors:Float32Array.from(colors),
    guideCount,visibleSegments:segmentCount,
    activeOnly:true,landMaskApplied:true,geodesicInterpolation:true,
    minModeledM3s:Number.isFinite(minFlow)?minFlow:0,
    maxModeledM3s:maxFlow,
    note:'Geodesically interpolated land-only guide. No physical river geometry, shorelines, bank widths or water meshes.'
  };
}
