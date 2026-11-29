/* AFTERFALL P1.5.1 – off-main-thread planet-audited erosion
 * pilot. H.5.2.1 produces the SAME 250m receiver graph and modelled
 * monthly discharge used to inspect rivers. Erosion only returns a preview
 * and a sediment ledger: production terrain is NOT modified until full
 * global boundary conditions and runoff feedback have been validated.
 */
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
import {buildPlanetaryClimateHydrology} from './planetary-hydrology-h51.mjs';
import {buildGlobalHydrologyCoupling} from './global-hydrology-coupling-p151.mjs';
import {buildH521ErosionPilot,erosionPilotSample}
  from './erosion-generator.mjs';
import {directionFromTangent,createTangentFrame,preErosionTerrainHeight}
  from './earth-model.mjs';
let calibratedGraph=null,planetaryCoupling=null;
self.addEventListener('message',({data})=>{
 if(data?.type!=='erosion')return;
 try{
   if(!Array.isArray(data.anchorDirection)||data.anchorDirection.length!==3||
      data.anchorDirection.some(v=>!Number.isFinite(v))||
      !Number.isInteger(data.month)||data.month<1||data.month>12)
     throw RangeError('Invalid regional hydrologic erosion anchor/month');
   const started=performance.now();
   if(!calibratedGraph){
     self.postMessage({type:'erosionStage',
       stage:'Validerer global Cube-Sphere mottakergraf'});
     calibratedGraph=buildCalibratedEarthHydrology(32,{
       minUpstreamLandCells:8,minCatchmentKm2:28000,
       tributaryCells:20,mainstemCells:60,
       heightAt:preErosionTerrainHeight
     });
   }
   if(!planetaryCoupling){
     self.postMessage({type:'erosionStage',
       stage:'P1.5.1: sammenkobler hele planetens seks Cube-Sphere-sider'});
     const planetary=buildPlanetaryClimateHydrology(calibratedGraph);
     planetaryCoupling=buildGlobalHydrologyCoupling(calibratedGraph,planetary);
   }
   self.postMessage({type:'erosionStage',
     stage:'Beregner H.5.2.1: fire regioner, 128 km med 32 km barnenett'});
   const h=buildInterregionalHydrology(calibratedGraph,{
     anchorDirection:data.anchorDirection,
     heightAt:preErosionTerrainHeight,
     onStage:stage=>self.postMessage({type:'erosionStage',stage})
   });
   self.postMessage({type:'erosionStage',
     stage:'Kobler månedsvannføring og D8 til fysisk erosjonsmodell'});
   const field=buildH521ErosionPilot(h,{month:data.month,
     globalCoupling:planetaryCoupling});
   // A numerical before/after profile is intentionally independent from
   // the live mesh. Store enough data for later reproducible validation.
   const focus=field.segments.reduce((best,s)=>
     !best||s.incisionMeters>best.incisionMeters?s:best,null);
   const width=focus?.widthMeters??150;
   const cx=focus?(focus.fromLocal.x+focus.toLocal.x)/2:0;
   const cz=focus?(focus.fromLocal.z+focus.toLocal.z)/2:0;
   const along=focus?[focus.toLocal.x-focus.fromLocal.x,
     focus.toLocal.z-focus.fromLocal.z]:[0,1];
   const len=Math.max(1,Math.hypot(...along));
   const perp=[-along[1]/len,along[0]/len];
   const frame=createTangentFrame(data.anchorDirection),crossSection=[];
   for(let k=-8;k<=8;k++){
     const offset=k*width/5,x=cx+perp[0]*offset,z=cz+perp[1]*offset;
     const dir=directionFromTangent(frame,x,z),base=preErosionTerrainHeight(dir);
     const eroded=erosionPilotSample(field,x,z,base);
     crossSection.push({offsetMeters:offset,baselineMeters:base,
       proposedBedMeters:eroded.heightMeters,
       incisionMeters:eroded.incisionMeters});
   }
   const audit=planetaryCoupling.summary;
   const result={
     summary:field.summary,
     globalCoupling:{
       revision:audit.revision,regionCount:audit.regionCount,
       crossRegionEdges:audit.crossRegionEdges,
       crossCubeFaceEdges:audit.crossCubeFaceEdges,
       interiorBoundaryTerminals:audit.interiorBoundaryTerminals,
       oceanTerminalNodes:audit.oceanTerminalNodes,
       globalWaterBudgetClosed:audit.globalWaterBudgetClosed,
       fullPlanetCatchmentRouting:audit.fullPlanetCatchmentRouting,
       external128KmInflowRemappedTo250m:audit.external128KmInflowRemappedTo250m,
       globalErosionApplied:audit.globalErosionApplied,
       nominalCellKm:audit.nominalCellKm,
       month:audit.monthly[data.month-1]
     },
     coupledHydrology:{
       revision:h.summary.revision,
       crossRegionLinks:h.summary.crossRegionLinks,
       internalSeamTerminals:h.summary.internalSeamTerminals,
       maxRelativeBudgetError:h.summary.monthlyMaxGlobalRelativeError,
       outer128kmBoundaryOpen:h.summary.enclosingParentBoundaryStillOpen,
       childInflowM3:h.summary.annualChildInflowM3
     },
     crossSection,anchorDirection:data.anchorDirection,
     durationMs:Math.round(performance.now()-started)
   };
   self.postMessage({type:'erosionResult',...result});
 }catch(error){
   self.postMessage({type:'erosionError',message:error?.stack??String(error)});
 }
});
