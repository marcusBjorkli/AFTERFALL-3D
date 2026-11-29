/* AFTERFALL A.3.9.1.3.4.3.I2 — truthful 2-D topography/flow diagnostic.
 * Maps the ACTUAL sampled heights and receiver graph of the coupled pilot.
 * Elevation colors are normalized to a local range; no fabricated mountains,
 * hydraulic flux, physical water meshes, or global basin validation.
 */
export const HYDRO_MAP_REV='A.3.9.1.3.4.3.I2';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const DEFAULT_MAP_LAYERS=Object.freeze({
  topography:true,contours:true,basins:false,accumulation:true,rivers:true,
  directions:true,runoff:true,seams:true,clusterTransfers:true,lakes:true
});

export function buildHydrologyAnalysisMap(model,{contourIntervalMeters=null,connectivity=null}={}){
  if(!model?.nodes?.length||!model?.riverEdges||!model?.downstream||
      !model?.summary)throw TypeError('Coupled regional hydrology is required');
  const side=Math.round(Math.sqrt(model.nodes.length)),cells=side-1;
  if(side*side!==model.nodes.length||cells<2||
      model.downstream.length!==model.nodes.length)throw RangeError('Invalid drainage grid');
  const cellMeters=model.summary.cellMeters;
  const span=cells*cellMeters,half=span/2;
  const heights=model.nodes.map(n=>n.elevation);
  if(heights.some(h=>!Number.isFinite(h)))throw RangeError('Invalid terrain elevation');
  const minHeight=Math.min(...heights),maxHeight=Math.max(...heights);
  const reliefMeters=maxHeight-minHeight;
  const interval=contourIntervalMeters??Math.max(1,Math.ceil(reliefMeters/12));
  if(!Number.isFinite(interval)||interval<=0)throw RangeError('Invalid contour interval');
  const contourSegments=[];
  const idx=(col,row)=>row*side+col;
  // Marching squares, with independent edge intersections and no fabricated
  // elevation: segments always interpolate original sampled elevations.
  for(let level=Math.ceil(minHeight/interval)*interval;
    level<=maxHeight&&contourSegments.length<100000;level+=interval){
    for(let row=0;row<cells;row++)for(let col=0;col<cells;col++){
      const x=col*cellMeters-half,z=row*cellMeters-half;
      const p=[
        {x,z,h:heights[idx(col,row)]},
        {x:x+cellMeters,z,h:heights[idx(col+1,row)]},
        {x:x+cellMeters,z:z+cellMeters,h:heights[idx(col+1,row+1)]},
        {x,z:z+cellMeters,h:heights[idx(col,row+1)]}
      ];
      const crossings=[];
      for(let e=0;e<4;e++){
        const a=p[e],b=p[(e+1)%4];
        if((a.h<level)!==(b.h<level)){
          const t=(level-a.h)/(b.h-a.h);
          crossings.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
        }
      }
      if(crossings.length===2)contourSegments.push({from:crossings[0],to:crossings[1],height:level});
      else if(crossings.length===4){
        // Ambiguous saddle: choose diagonal using local mean, deterministic.
        if(p.reduce((a,b)=>a+b.h,0)/4>=level){
          contourSegments.push({from:crossings[0],to:crossings[1],height:level});
          contourSegments.push({from:crossings[2],to:crossings[3],height:level});
        }else{
          contourSegments.push({from:crossings[0],to:crossings[3],height:level});
          contourSegments.push({from:crossings[1],to:crossings[2],height:level});
        }
      }
    }
  }
  // Every node belongs to exactly one actual terminal receiver basin.
  // This distinguishes drainage partitions WITHOUT inventing a rainfall rate.
  const outlets=new Int32Array(model.nodes.length).fill(-2);
  let maxPath=0;
  for(let start=0;start<outlets.length;start++){
    if(outlets[start]!==-2)continue;
    let at=start,steps=0;const path=[];
    while(at>=0&&outlets[at]===-2){
      path.push(at);at=model.downstream[at];steps++;
      if(steps>outlets.length)throw Error('Cycle in regional receiver graph');
    }
    const terminal=at<0?path.at(-1):outlets[at];
    for(const id of path)outlets[id]=terminal;
    maxPath=Math.max(maxPath,path.length);
  }
  const terminalIds=[...new Set(outlets)].sort((a,b)=>a-b);
  const mapInteriorLimit=half-Math.min(2000,span*.125);
  const contributingAreaKm2=model.landAreaM2.map(v=>v/1e6);
  const maxInteriorContributingAreaKm2=Math.max(0,...model.nodes
    .filter(n=>Math.abs(n.local.x)<=mapInteriorLimit&&Math.abs(n.local.z)<=mapInteriorLimit)
    .map(n=>contributingAreaKm2[n.id]));
  const minMax={minElevationMeters:minHeight,maxElevationMeters:maxHeight,reliefMeters,
    contourIntervalMeters:interval,contourSegments:contourSegments.length,
    cellMeters,gridNodes:model.nodes.length,spanMeters:span,
    mappedReaches:model.riverEdges.length,
    rawStreamCandidates:model.summary.rawStreamCandidates??model.riverEdges.length,
    valleyRejectedCandidates:model.summary.valleyRejectedCandidates??0,
    minValleyDepthMeters:model.summary.minValleyDepthMeters??0,
    basins:terminalIds.length,
    maxInteriorContributingAreaKm2,
    openBoundaryOutlets:model.summary.openBoundaryOutlets,
    maxReceiverPathNodes:maxPath,physicalWaterMeshes:false,
    supercluster:connectivity?.summary??null,
    visualHeightNormalization:true};
  return {revision:HYDRO_MAP_REV,side,cells,cellMeters,span,half,
    heights,outlets,terminalIds,contourSegments,contributingAreaKm2,summary:minMax,
    riverEdges:model.riverEdges,lakeCandidates:model.lakeBasins,
    downstream:model.downstream,nodes:model.nodes,
    clusterTransfers:connectivity?.transfers??[],
    clusterCount:connectivity?.clusterCount??1,
    parentBasinCandidate:connectivity?.globalCatchmentCandidateId??null};
}
export function getHydrologyMapNode(map,x,z){
  if(!map?.heights)throw TypeError('Map required');
  const col=clamp(Math.round((x+map.half)/map.cellMeters),0,map.cells);
  const row=clamp(Math.round((z+map.half)/map.cellMeters),0,map.cells);
  const id=row*map.side+col;
  return {id,x:col*map.cellMeters-map.half,z:row*map.cellMeters-map.half,
    elevationMeters:map.heights[id],outletNodeId:map.outlets[id],
    withinMap:x>=-map.half&&x<=map.half&&z>=-map.half&&z<=map.half};
}
export function mapLayout(width,height,map,{x=0,z=0,altitude=1400}={}){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||
     !Number.isFinite(altitude)||altitude<=0)throw RangeError('Invalid viewport');
  const zoom=clamp(Math.pow(1400/altitude,.7),.35,3.5);
  const scale=Math.max(1,Math.min(width-48,height-48))/map.span*zoom;
  return {scale,zoom,
    project:(px,pz)=>({x:width/2+(px-x)*scale,y:height/2-(pz-z)*scale}),
    unproject:(sx,sy)=>({x:x+(sx-width/2)/scale,z:z-(sy-height/2)/scale})};
}
function topologyColor(normalized,shading){
  // Exaggerate ONLY color separation within the measured relief envelope.
  const t=clamp(normalized,0,1),shade=clamp(shading,.7,1.15);
  const low=[36,82,77],mid=[129,159,103],high=[203,183,143];
  const blend=t<.5?t*2:(t-.5)*2;
  const a=t<.5?low:mid,b=t<.5?mid:high;
  return 'rgb('+a.map((v,i)=>Math.round((v+(b[i]-v)*blend)*shade)).join(',')+')';
}
export function renderHydrologyAnalysisMap(ctx,width,height,map,view={},layers=DEFAULT_MAP_LAYERS,selected=null){
  if(!ctx||!map?.nodes)throw TypeError('Canvas and map required');
  const layout=mapLayout(width,height,map,view);
  const {project,scale}=layout;
  ctx.clearRect(0,0,width,height);
  ctx.fillStyle='#0a1b25';ctx.fillRect(0,0,width,height);
  const range=Math.max(1e-6,map.summary.reliefMeters);
  for(let row=0;row<map.cells;row++)for(let col=0;col<map.cells;col++){
    const a=row*map.side+col,h=map.heights[a];
    if(layers.topography){
      const dx=(map.heights[a+1]-h)/map.cellMeters;
      const dz=(map.heights[a+map.side]-h)/map.cellMeters;
      const shade=1-clamp(dx*.65+dz*.65,-.20,.20);
      ctx.fillStyle=topologyColor((h-map.summary.minElevationMeters)/range,shade);
    }else ctx.fillStyle='#1b3a3c';
    const p=project(col*map.cellMeters-map.half,(row+1)*map.cellMeters-map.half);
    const w=map.cellMeters*scale+1;
    ctx.fillRect(p.x,p.y,w,w);
    if(layers.basins){
      const k=map.terminalIds.indexOf(map.outlets[a]);
      ctx.fillStyle=['#eaa8a328','#93c6e52c','#eccb8c24','#c3a8ea2b'][k%4];
      ctx.fillRect(p.x,p.y,w,w);
    }
    if(layers.accumulation){
      // Log-scaled contributing area makes weak sheet runoff legible without
      // drawing an unverified river or claiming water discharge.
      const area=map.contributingAreaKm2[a];
      if(area>=.25){
        const alpha=clamp(Math.log1p(area)/Math.log1p(6)*.65,.08,.68);
        ctx.fillStyle='rgba(25,140,218,'+alpha.toFixed(3)+')';
        ctx.fillRect(p.x,p.y,w,w);
      }
    }
  }
  if(layers.contours){
    ctx.strokeStyle='#162c34b8';ctx.lineWidth=1;
    ctx.beginPath();
    for(const s of map.contourSegments){
      const a=project(s.from.x,s.from.z),b=project(s.to.x,s.to.z);
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    }
    ctx.stroke();
  }
  if(layers.lakes){
    ctx.fillStyle='#3287c899';
    const d=Math.max(3,scale*map.cellMeters*.8);
    for(const lake of map.lakeCandidates||[])
      for(const id of lake.cellIds||[]){
        const n=map.nodes[id],p=project(n.local.x,n.local.z);
        ctx.fillRect(p.x-d/2,p.y-d/2,d,d);
      }
  }
  if(layers.seams){
    ctx.lineWidth=2.5;ctx.strokeStyle='#a2ffee';
    ctx.setLineDash([9,6]);
    const lines=[-map.half,0,map.half];
    for(const coord of lines){
      const a=project(coord,-map.half),b=project(coord,map.half);
      const c=project(-map.half,coord),d=project(map.half,coord);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.moveTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  if(layers.clusterTransfers&&map.clusterTransfers.length){
    // Coupling arrows show actual ONE-NODE receiver links crossing an
    // internal 16km cluster seam. The source shares the same grid ID.
    // Do not interpret arrow thickness as discharge.
    const max=300,step=Math.max(1,Math.ceil(map.clusterTransfers.length/max));
    for(let i=0;i<map.clusterTransfers.length;i+=step){
      const edge=map.clusterTransfers[i],
        a=project(edge.fromLocal.x,edge.fromLocal.z),
        b=project(edge.toLocal.x,edge.toLocal.z);
      const vx=b.x-a.x,vy=b.y-a.y,n=Math.hypot(vx,vy);
      if(n<.05)continue;
      const ux=vx/n,uy=vy/n;
      ctx.strokeStyle=edge.selectedRiver?'#f8a0f9':'#f5fff2';
      ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=edge.selectedRiver?3:1.4;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      const tx=a.x+vx*.7,ty=a.y+vy*.7;
      ctx.beginPath();ctx.moveTo(tx+ux*3,ty+uy*3);
      ctx.lineTo(tx-ux*3-uy*2.1,ty-uy*3+ux*2.1);
      ctx.lineTo(tx-ux*3+uy*2.1,ty-uy*3-ux*2.1);
      ctx.closePath();ctx.fill();
    }
  }
  if(map.clusterCount===4){
    ctx.save();ctx.font='bold 13px system-ui';ctx.fillStyle='#f0fffd';
    ctx.textAlign='center';ctx.shadowColor='#132d2f';ctx.shadowBlur=4;
    for(let k=0;k<4;k++){
      const cx=(k%2?map.half*.5:-map.half*.5),
        cz=(k<2?-map.half*.5:map.half*.5);
      const c=project(cx,cz);
      ctx.fillText('K'+k,c.x,c.y);
    }
    ctx.restore();
  }
  if(layers.runoff){
    // Sparse receiver arrows expose sheet runoff even where the modeled
    // terrain does not justify a concentrated channel. These are NOT rivers.
    ctx.lineWidth=1.2;ctx.strokeStyle='#e5f7da9c';ctx.fillStyle='#e5f7da9c';
    for(let row=3;row<map.cells;row+=4)for(let col=3;col<map.cells;col+=4){
      const id=row*map.side+col,receiver=map.downstream[id];
      if(receiver<0)continue;
      const a=map.nodes[id],b=map.nodes[receiver];
      const p=project(a.local.x,a.local.z),
        q=project(b.local.x,b.local.z);
      const dx=q.x-p.x,dy=q.y-p.y,n=Math.hypot(dx,dy);
      if(n<1e-4)continue;
      const ux=dx/n,uy=dy/n,x=p.x,y=p.y;
      ctx.beginPath();ctx.moveTo(x-ux*4,y-uy*4);ctx.lineTo(x+ux*7,y+uy*7);
      ctx.stroke();
      ctx.beginPath();ctx.moveTo(x+ux*7,y+uy*7);
      ctx.lineTo(x+ux*1-uy*3,y+uy*1+ux*3);
      ctx.lineTo(x+ux*1+uy*3,y+uy*1-ux*3);
      ctx.closePath();ctx.fill();
    }
  }
  if(layers.rivers){
    ctx.lineCap='round';ctx.lineJoin='round';
    const classes=[
      ['minor','#ffb951',2.6],
      ['tributary','#52dcf6',3.8],
      ['mainstem','#f48df1',5]
    ];
    for(const [kind,color,lw] of classes){
      ctx.strokeStyle=color;ctx.lineWidth=lw;
      ctx.beginPath();
      for(const r of map.riverEdges){
        if(r.riverClass!==kind)continue;
        const a=project(r.fromLocal.x,r.fromLocal.z),
          b=project(r.toLocal.x,r.toLocal.z);
        ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      }
      ctx.stroke();
    }
    if(layers.directions){
      ctx.fillStyle='#fffbea';
      for(let i=0;i<map.riverEdges.length;i+=Math.max(1,Math.ceil(map.riverEdges.length/160))){
        const r=map.riverEdges[i],a=project(r.fromLocal.x,r.fromLocal.z),
          b=project(r.toLocal.x,r.toLocal.z);
        const vx=b.x-a.x,vy=b.y-a.y,n=Math.hypot(vx,vy);
        if(n<7)continue;
        const ux=vx/n,uy=vy/n,cx=a.x+vx*.62,cy=a.y+vy*.62;
        ctx.beginPath();ctx.moveTo(cx+ux*6,cy+uy*6);
        ctx.lineTo(cx-ux*6-uy*3,cy-uy*6+ux*3);
        ctx.lineTo(cx-ux*6+uy*3,cy-uy*6-ux*3);
        ctx.closePath();ctx.fill();
      }
    }
  }
  if(selected){
    const p=project(selected.x,selected.z);
    ctx.strokeStyle='#fff';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(p.x,p.y,9,0,Math.PI*2);ctx.stroke();
  }
  // Readable map ruler; measures XY distance, not an authoritative survey.
  const barMeters=2000,barPx=scale*barMeters;
  ctx.strokeStyle='#f5f5f3';ctx.fillStyle='#f5f5f3';ctx.lineWidth=3;
  const y=height-25,x=width-24-barPx;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+barPx,y);ctx.stroke();
  ctx.font='12px system-ui';ctx.textAlign='right';ctx.fillText('2 km (lokalt rutenett)',width-24,y-8);
  return layout;
}
