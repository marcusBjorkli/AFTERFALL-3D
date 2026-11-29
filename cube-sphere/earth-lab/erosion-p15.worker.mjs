/* AFTERFALL P1.5.4 – source-aware global Q + distributed terrain
 * pilot. H.5.2.1 produces the SAME 250m receiver graph and modelled
 * monthly discharge used to inspect rivers. Erosion only returns a preview
 * and a sediment ledger: production terrain is NOT modified until full
 * global boundary conditions and runoff feedback have been validated.
 */
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildGlobalRegionalHydrology} from './global-regional-hydrology-p152.mjs';
import {buildPlanetaryClimateHydrology} from './planetary-hydrology-h51.mjs';
import {buildGlobalHydrologyCoupling} from './global-hydrology-coupling-p151.mjs';
import {buildPlanetaryBoundaryGates}
 from './planetary-boundary-gates-p153.mjs';
import {auditRunoffSourceOwnership} from './runoff-ownership-p154.mjs';
import {buildH521ErosionPilot,erosionPilotSample}
  from './erosion-generator.mjs';
import {directionFromTangent,createTangentFrame,preErosionTerrainHeight}
  from './earth-model.mjs';
let calibratedGraph=null,planetaryCoupling=null,planetaryModel=null;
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
     planetaryModel=buildPlanetaryClimateHydrology(calibratedGraph);
     planetaryCoupling=buildGlobalHydrologyCoupling(calibratedGraph,planetaryModel);
   }
   const erosionAnchor=data.globalInletReference===true?
     calibratedGraph.graph.nodes[2939].direction:
     data.wetReference===true?
       calibratedGraph.graph.nodes[2973].direction:data.anchorDirection;
   if(data.wetReference===true&&
      calibratedGraph.graph.nodes[2973].elevation<=0)
     throw Error('Wet reference node must remain above sea level');
   self.postMessage({type:'erosionStage',
     stage:'P1.5.2: kobler 256 km → 128 km → 32 km med 250 m lokale mottakere'});
   const hierarchy=buildGlobalRegionalHydrology(calibratedGraph,{
     anchorDirection:erosionAnchor,
     heightAt:preErosionTerrainHeight,
     onStage:stage=>self.postMessage({type:'erosionStage',stage})
   });
   const h=hierarchy.inner;
   self.postMessage({type:'erosionStage',
     stage:'P1.5.3: kartlegger H.5.1 globale vannføringskanter til 256km rand'});
   const boundary=buildPlanetaryBoundaryGates(
     calibratedGraph,planetaryModel,planetaryCoupling,{
       anchorDirection:erosionAnchor,heightAt:preErosionTerrainHeight
     });
   self.postMessage({type:'erosionStage',
     stage:'P1.5.4: reviderer vannføringskilder uten regional dobbeltelling'});
   const ownership=auditRunoffSourceOwnership(
     calibratedGraph,planetaryModel,planetaryCoupling,boundary);
   self.postMessage({type:'erosionStage',
     stage:'Kobler månedsvannføring og D8 til fysisk erosjonsmodell'});
   const field=buildH521ErosionPilot(h,{month:data.month,
     globalCoupling:planetaryCoupling,hierarchicalHydrology:hierarchy});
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
   const frame=createTangentFrame(erosionAnchor),crossSection=[];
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
     runoffOwnership:{
       revision:ownership.summary.revision,
       coarseCellKm:ownership.summary.globalGraphNominalCellKm,
       exclusionDistanceKm:ownership.summary.exclusionDistanceKm,
       provenExternalLandNodes:ownership.summary.eligibleOutsideLandSourceNodes,
       ambiguousSourceNodes:ownership.summary.ambiguousLandSourceNodes,
       globalBoundaryGates:ownership.summary.geodeticGateCandidates,
       all12MonthsConserved:ownership.summary.all12MonthsConserved,
       externalSourceImportedAtMostOnce:ownership.summary.eachExternalSourceImportedAtMostOnce,
       sourceOwnershipDisjoint:ownership.summary.globalToRegionalFlowProvenanceAudited,
       coarseSourceCellsResolved:ownership.summary.coarseRainfallFootprintExactlyKnown,
       localPhysicalGateValidated:ownership.summary.highResolutionGateReceiverValidated,
       importedToRegionalRunoff:ownership.summary.globalRunoffInjectedIntoRegionalModel,
       globallyDownscaled:ownership.summary.authoritativeDownscalingComplete,
       month:ownership.atMonth(data.month),
       gates:ownership.gateReport(data.month).slice(0,50),
       warning:ownership.summary.warning
     },
     planetaryBoundary:{
       revision:boundary.summary.revision,
       coarseNodesInside:boundary.summary.canonicalGlobalNodesInside,
       enteringEdges:boundary.summary.canonicalGlobalIncomingEdges,
       outgoingEdges:boundary.summary.canonicalGlobalOutgoingEdges,
       overCubeFaceEdges:boundary.summary.crossCubeFaceIncomingEdges,
       candidateInletCount:boundary.summary.matchedCandidateInletCount,
       unmatchedEdges:boundary.summary.unmatchedCoarseCrossingCount,
       maxBudgetError:boundary.summary.maxCoarseRelativeBudgetError,
       mappedInto2KmCandidates:boundary.summary.globalCoarseQMappedToCandidateGates,
       sourceOwnershipResolved:boundary.summary.runoffSourceOwnershipReconciled,
       importedInto256KmModel:boundary.summary.importedIntoPhysical256kmModel,
       authoritative250mRivers:boundary.summary.globallyAuthoritative250mRiverLocations,
       month:boundary.atMonth(data.month),
       gates:boundary.matchedGateReport(data.month).slice(0,60),
       warning:boundary.summary.warning
     },
     regionalHandoff:{
       revision:hierarchy.summary.revision,
       outerSpanKm:hierarchy.summary.outerSpanKm,
       middleSpanKm:hierarchy.summary.middleSpanKm,
       childSpanKm:hierarchy.summary.childSpanKm,
       outerPerimeterGateCount:hierarchy.summary.outerPerimeterGateCount,
       inner32KmGateCount:hierarchy.summary.inner32KmGateCount,
       annual256To128M3:hierarchy.summary.annual256To128M3,
       annual128To32M3:hierarchy.summary.annual128To32M3,
       maxRelativeHandoffError:hierarchy.summary.maxRelativeHandoffError,
       maxRelativeNestedBudgetError:hierarchy.summary.maxRelativeNestedBudgetError,
       outer256KmInflowResolved:hierarchy.summary.outer256KmInflowResolved,
       outer128KmInflowFrom256KmResolved:hierarchy.summary.outer128KmInflowFrom256KmResolved,
       local32KmInflowFrom128KmResolved:hierarchy.summary.local32KmInflowFrom128KmResolved,
       waterFromGlobal313KmGraphInjected:hierarchy.summary.waterFromGlobal313KmGraphInjected,
       orographicForcingProvisional:hierarchy.summary.orographicForcingProvisional,
       month:hierarchy.atMonth(data.month),
       gates:hierarchy.gateReport(data.month).slice(0,40)
     },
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
     crossSection,anchorDirection:erosionAnchor,
     wetReference:Boolean(data.wetReference),
     globalInletReference:Boolean(data.globalInletReference),
     durationMs:Math.round(performance.now()-started)
   };
   self.postMessage({type:'erosionResult',...result});
 }catch(error){
   self.postMessage({type:'erosionError',message:error?.stack??String(error)});
 }
});
