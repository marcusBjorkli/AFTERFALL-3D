/* H.5.2 / H.5.2.1 worker — hydrology computation off WebGL thread. */
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildMultiscaleHydrology} from './multiscale-hydrology-h52.mjs';
import {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
let graph=null;
const cache=new Map();
self.addEventListener('message',({data})=>{
  if(!['start','regional'].includes(data?.type))return;
  const regional=data.type==='regional';
  const resultType=regional?'regionalResult':'result';
  const errorType=regional?'regionalError':'error';
  const stageType=regional?'regionalStage':'stage';
  const identity=(Array.isArray(data.anchorDirection)?data.anchorDirection:[0,0,1])
    .map(v=>Number(v).toFixed(9)).join(':');
  const key=data.type+':'+identity;
  if(cache.has(key)){
    self.postMessage({type:resultType,...cache.get(key)});
    return;
  }
  try{
    const start=performance.now();
    if(!graph){
      self.postMessage({type:stageType,stage:'Kartlegger globalt nedbørfelt'});
      graph=buildCalibratedEarthHydrology(32,{
        minUpstreamLandCells:8,minCatchmentKm2:28000,
        tributaryCells:20,mainstemCells:60
      });
    }
    const opts={anchorDirection:data.anchorDirection,
      onStage:stage=>self.postMessage({type:stageType,stage})};
    if(regional){
      self.postMessage({type:stageType,stage:'Kobler fire 64 km regioner på ett felles 128 km nett'});
      const h=buildInterregionalHydrology(graph,opts);
      const payload={
        summary:h.summary,
        months:h.months,
        // Only report positive-flow cross seam paths as diagnostic lines.
        seams:Array.from({length:12},(_,m)=>h.seamFlows(m+1)
          .filter(link=>link.modeledDischargeM3s>0)),
        durationMs:Math.round(performance.now()-start)
      };
      cache.set(key,payload);
      self.postMessage({type:resultType,...payload});
    }else{
      const h=buildMultiscaleHydrology(graph,opts);
      const payload={
        summary:h.summary,
        months:h.monthSummaries,
        gates:Array.from({length:12},(_,m)=>h.inspectorGates(m+1)),
        durationMs:Math.round(performance.now()-start)
      };
      cache.set(key,payload);
      self.postMessage({type:resultType,...payload});
    }
  }catch(error){
    self.postMessage({type:errorType,message:error?.stack||String(error)});
  }
});
