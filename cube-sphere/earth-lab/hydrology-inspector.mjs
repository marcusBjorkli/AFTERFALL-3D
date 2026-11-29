/* AFTERFALL A.3.9.1.3.4.3.3.I1 — diagnostic hydrology overlay.
 * Generates broad, terrain-draped THREE-independent geometry arrays for
 * viewing from above. ALL strips/arrows indicate provisional drainage ONLY.
 * No riverbank mesh, channel cutting, water plane, or hydraulic collision.
 */
import {directionFromTangent,worldToTangent,terrainHeight} from './earth-model.mjs';

export const INSPECTION_REV='A.3.9.1.3.4.3.3.I1';
const CLASSES=['minor','tributary','mainstem'];
export const GUIDE_WIDTH_METERS=Object.freeze({minor:9,tributary:16,mainstem:28});
const MAX_STREAM_SEGMENTS=40000;
const MAX_ARROWS=200;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function buildHydrologyInspectionGeometry(model,{
  sampleStepMeters=110,
  arrowEvery=4,
  elevationOffsetMeters=2.4
}={}){
  if(!model?.riverEdges||!model?.frame||!model?.summary)throw TypeError('Coupled hydrology required');
  if(!Number.isFinite(sampleStepMeters)||sampleStepMeters<20||sampleStepMeters>500)
    throw RangeError('Invalid overlay sampling step');
  if(!Number.isInteger(arrowEvery)||arrowEvery<1||arrowEvery>100)
    throw RangeError('Invalid arrow spacing');
  if(!Number.isFinite(elevationOffsetMeters)||elevationOffsetMeters<.5||elevationOffsetMeters>20)
    throw RangeError('Invalid height offset');

  const groups=Object.fromEntries(CLASSES.map(k=>[k,{fill:[],outline:[],edges:0,segments:0}]));
  const arrows=[],boundaries=[];
  let segments=0,arrowCount=0;
  const point=(x,z,h)=> {
    const direction=directionFromTangent(model.frame,x,z);
    return worldToTangent(model.frame,direction,terrainHeight(direction)+h);
  };
  const tri=(buffer,a,b,c)=>buffer.push(...a,...b,...c);
  const quad=(buffer,a,b,c,d)=>{tri(buffer,a,b,c);tri(buffer,b,d,c)};

  for(let i=0;i<model.riverEdges.length;i++){
    const edge=model.riverEdges[i],group=groups[edge.riverClass];
    if(!group)throw Error('Unrecognized stream class');
    const a=edge.fromLocal,b=edge.toLocal;
    const distance=Math.hypot(b.x-a.x,b.z-a.z);
    if(distance<.01)continue;
    const steps=Math.max(1,Math.ceil(distance/sampleStepMeters));
    if(segments+steps>MAX_STREAM_SEGMENTS)
      throw RangeError('Diagnostic stream geometry is too large');
    const dx=(b.x-a.x)/distance,dz=(b.z-a.z)/distance;
    const nx=-dz,nz=dx,width=GUIDE_WIDTH_METERS[edge.riverClass];
    for(let k=0;k<steps;k++){
      const t0=k/steps,t1=(k+1)/steps;
      const x0=a.x+(b.x-a.x)*t0,z0=a.z+(b.z-a.z)*t0;
      const x1=a.x+(b.x-a.x)*t1,z1=a.z+(b.z-a.z)*t1;
      const sides=(halfWidth,height)=>{
        const left0=point(x0-nx*halfWidth,z0-nz*halfWidth,height);
        const right0=point(x0+nx*halfWidth,z0+nz*halfWidth,height);
        const left1=point(x1-nx*halfWidth,z1-nz*halfWidth,height);
        const right1=point(x1+nx*halfWidth,z1+nz*halfWidth,height);
        return [left0,right0,left1,right1];
      };
      quad(group.outline,...sides(width*.78,elevationOffsetMeters));
      quad(group.fill,...sides(width*.5,elevationOffsetMeters+.35));
    }
    group.edges++;group.segments+=steps;segments+=steps;

    // Only a sparse subset of centerlines gets arrowheads, avoiding the
    // ~500 glyphs that would cover the entire 16 km diagnostic region.
    if(i%arrowEvery===0&&arrowCount<MAX_ARROWS){
      const t=.55,cx=a.x+(b.x-a.x)*t,cz=a.z+(b.z-a.z)*t;
      const h=elevationOffsetMeters+2,alen=clamp(width*1.35,16,38);
      const wing=clamp(width*.68,8,22);
      const tip=point(cx+dx*alen*.5,cz+dz*alen*.5,h);
      const left=point(cx-dx*alen*.5-nx*wing,cz-dz*alen*.5-nz*wing,h);
      const right=point(cx-dx*alen*.5+nx*wing,cz-dz*alen*.5+nz*wing,h);
      tri(arrows,left,right,tip);arrowCount++;
    }
  }

  // Region boundaries use exactly the four-region shared grid. Show the
  // internal x=0 and z=0 seam AND the outer 16×16 km cluster perimeter.
  const size=model.summary.regionSizeMeters;
  const n=model.summary.regionsPerSide;
  const full=size*n,half=full/2;
  for(let line=0;line<=n;line++){
    const c=-half+size*line;
    const inner=line>0&&line<n;
    const step=inner?100:200;
    const width=inner?7:4;
    for(let k=0;k<Math.ceil(full/step);k++){
      const a=-half+full*k/Math.ceil(full/step);
      const b=-half+full*(k+1)/Math.ceil(full/step);
      // Show the boundaries a little higher than the stream ribbons so the
      // four physical drainage sampling domains remain unmistakable.
      const h=elevationOffsetMeters+3.5;
      quad(boundaries,
        point(c-width/2,a,h),point(c+width/2,a,h),
        point(c-width/2,b,h),point(c+width/2,b,h));
      quad(boundaries,
        point(a,c-width/2,h),point(a,c+width/2,h),
        point(b,c-width/2,h),point(b,c+width/2,h));
    }
  }

  return {
    revision:INSPECTION_REV,groups,arrows,boundaries,
    stats:{
      totalRiverReaches:model.riverEdges.length,
      drapedSegments:segments,arrows:arrowCount,
      boundaryTriangles:boundaries.length/9,
      classes:Object.fromEntries(CLASSES.map(k=>[k,groups[k].edges])),
      physicalWaterMeshes:false
    }
  };
}

/** Independent camera navigation maths; does not mutate player position. */
export function panInspection(center,yaw,strafe,forward,altitude,dt,{
  fast=false,maxOffsetMeters=6900
}={}){
  if([center.x,center.z,yaw,strafe,forward,altitude,dt,maxOffsetMeters]
      .some(v=>!Number.isFinite(v))||altitude<=0||dt<0||maxOffsetMeters<=0)
    throw RangeError('Invalid inspection navigation input');
  const magnitude=Math.hypot(strafe,forward);
  if(magnitude<1e-8)return {x:center.x,z:center.z};
  const speed=clamp(altitude*.65,75,1800)*(fast?2:1);
  const scale=dt*speed/Math.max(1,magnitude);
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const x=center.x+(strafe*cos+forward*sin)*scale;
  const z=center.z+(forward*cos-strafe*sin)*scale;
  return {x:clamp(x,-maxOffsetMeters,maxOffsetMeters),
    z:clamp(z,-maxOffsetMeters,maxOffsetMeters)};
}

export function zoomInspection(altitude,wheelSteps){
  if(!Number.isFinite(altitude)||altitude<=0||!Number.isFinite(wheelSteps))
    throw RangeError('Invalid inspection zoom');
  return clamp(altitude*Math.pow(1.22,wheelSteps),180,6800);
}
