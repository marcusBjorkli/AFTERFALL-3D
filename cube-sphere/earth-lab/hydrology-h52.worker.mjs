/* H.5.2 worker: runs nested hydrology without blocking WebGL.
 * Messages contain real computed mass budgets, never fabricated progress.
 */
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildMultiscaleHydrology} from './multiscale-hydrology-h52.mjs';
let cached=null;
self.addEventListener('message',({data})=>{
  if(data?.type!=='start')return;
  if(cached){
    self.postMessage({type:'result',...cached});
    return;
  }
  try{
    const started=performance.now();
    self.postMessage({type:'stage',stage:'Kartlegger globalt nedbørfelt'});
    const graph=buildCalibratedEarthHydrology(32,{
      minUpstreamLandCells:8,minCatchmentKm2:28000,
      tributaryCells:20,mainstemCells:60
    });
    const h=buildMultiscaleHydrology(graph,{
      anchorDirection:data.anchorDirection,
      onStage:stage=>self.postMessage({type:'stage',stage})
    });
    cached={
      summary:h.summary,
      months:h.monthSummaries,
      gates:Array.from({length:12},(_,m)=>h.inspectorGates(m+1)),
      durationMs:Math.round(performance.now()-started)
    };
    self.postMessage({type:'result',...cached});
  }catch(error){
    self.postMessage({type:'error',message:error?.stack||String(error)});
  }
});
