/* H.5.2 / H.5.2.1 worker — hydrology computation off WebGL thread. */
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildMultiscaleHydrology} from './multiscale-hydrology-h52.mjs';
import {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
import {buildLocalRiverCorridors} from './local-river-corridors-h522.mjs';
let graph=null;
const cache=new Map();
self.addEventListener('message',({data})=>{
  if(!['start','regional','corridors'].includes(data?.type))return;
  const regional=data.type==='regional',corridor=data.type==='corridors';
  const resultType=corridor?'corridorResult':regional?'regionalResult':'result';
  const errorType=corridor?'corridorError':regional?'regionalError':'error';
  const stageType=corridor?'corridorStage':regional?'regionalStage':'stage';
  const identity=(Array.isArray(data.anchorDirection)?data.anchorDirection:[0,0,1])
    .map(v=>Number(v).toFixed(9)).join(':');
  const key=data.type+':'+identity+(corridor?':'+(data.month??6):'');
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
    if(regional||corridor){
      self.postMessage({type:stageType,stage:'Kobler fire 64 km regioner på ett felles 128 km nett'});
      const h=buildInterregionalHydrology(graph,opts);
      if(corridor){
        self.postMessage({type:stageType,stage:'Nedskalerer konservativ vannføring til 250 m mottakere'});
        const river=buildLocalRiverCorridors(h,{month:data.month??6,
          minDischargeM3s:.08,maxEdges:1800,subdivision:4});
        const payload={summary:river.summary,
          corridors:river.corridors,anchorDirection:river.anchorDirection,
          durationMs:Math.round(performance.now()-start)};
        cache.set(key,payload);
        self.postMessage({type:resultType,...payload});
        return;
      }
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
