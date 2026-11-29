/* AFTERFALL P1.5.2 – three-tier conservative local hydrology bridge.
 *
 * This stage introduces a real, boundary-node-preserving 256km / 2km
 * outer parent → 128km / 1km intermediate → 32km / 250m child
 * hand-off. The 128km/1km perimeter gates are the SAME geodesically
 * sampled nodes at both levels, with exact monthly modeled transfer Q.
 *
 * CRITICAL LIMITATION: the outer 256km raster still has an open perimeter,
 * and is not spatially constrained by the ~313km global H.5.1 graph.
 * Thus the data are a conserved triple-nested numerical PILOT, NOT an
 * authoritative global 250m river network or permanent erosional field.
 */
import {chooseSpawn,preErosionTerrainHeight,EARTH_SEED,R,createTangentFrame,
 directionFromTangent} from './earth-model.mjs';
import {climateSample} from './planet-climate-biomes.mjs';
import {buildMultiscaleHydrology} from './multiscale-hydrology-h52.mjs';
import {buildInterregionalHydrology} from './interregional-hydrology-h521.mjs';
import {MONTH_DAYS} from './climate-hydrology-h5.mjs';

export const GLOBAL_REGIONAL_HYDROLOGY_REV='AF.HYDRO.HIERARCHICAL.P1.5.2';
const abs=Math.abs,rel=(a,b)=>abs(a-b)/Math.max(1,abs(a),abs(b));
const sum=a=>a.reduce((x,y)=>x+y,0);

/** Identical geodetic climate forcing on every pilot grid. Full orographic
 * shadow calculation is not yet coupled at this three-level resolution:
 * metrics are labeled uncalibrated, and do not overwrite H.5.1 climatology.
 */
export function provisionalHierarchicalClimateAt(node,_month,midDay){
 return climateSample(node.direction,{
   dayOfYear:midDay,
   terrain:{heightMeters:node.elevation,land:node.elevation>0},
   orographic:false
 });
}

export function buildGlobalRegionalHydrology(calibrated,{
 anchorDirection=chooseSpawn().direction,
 heightAt=preErosionTerrainHeight,
 climateAt=provisionalHierarchicalClimateAt,
 spinupYears=0,onStage=null
}={}){
 if(!calibrated?.graph?.nodes||calibrated?.drainage?.calibrated!==true)
   throw TypeError('P1.5.2 requires calibrated global reference graph');
 if(typeof heightAt!=='function'||typeof climateAt!=='function'||
    !Number.isInteger(spinupYears)||spinupYears<0||spinupYears>8||
    (onStage!==null&&typeof onStage!=='function'))
   throw TypeError('Invalid hierarchical input');
 onStage?.('P1.5.2: 256 km ytre nedbørfelt / 2 km mottakergraf');
 const outer=buildMultiscaleHydrology(calibrated,{
   anchorDirection,heightAt,climateAt,spinupYears,
   parentSpanMeters:256000,parentCellMeters:2000,
   childSpanMeters:128000,childCellMeters:1000,
   onStage:s=>onStage?.('P1.5.2 256→128 km · '+s)
 });
 const active=outer.gateList.filter(g=>g.land);
 if(!active.length)
   throw Error('P1.5.2 256→128 km had no valid regional land inlets');
 onStage?.('P1.5.2: identiske 128 km geodetiske grenseporter');
 const inner=buildInterregionalHydrology(calibrated,{
   anchorDirection,heightAt,climateAt,spinupYears,
   externalParentGateFlows:active,
   onStage:s=>onStage?.('P1.5.2 128→32 km · '+s)
 });
 const parent=inner.nested.parent,outerChild=outer.child;
 if(parent.nodes.length!==outerChild.nodes.length||
    parent.summary.cellMeters!==outerChild.summary.cellMeters)
   throw Error('128km shared parent grid does not match donor child');
 const frame=createTangentFrame(anchorDirection);
 const matched=[];
 for(const gate of active){
   const a=outerChild.nodes[gate.id],b=parent.nodes[gate.id];
   const dir=directionFromTangent(frame,gate.local.x,gate.local.z);
   if(!a?.boundary||!b?.boundary||a.elevation<=0||b.elevation<=0||
      Math.hypot(a.local.x-b.local.x,a.local.z-b.local.z)>1e-7||
      Math.hypot(...a.direction.map((v,i)=>v-b.direction[i]))>1e-11||
      abs(a.elevation-b.elevation)>1e-7||
      abs(heightAt(dir,gate.local.x,gate.local.z)-a.elevation)>1e-7||
      parent.downstream[gate.id]<0||
      parent.nodes[parent.downstream[gate.id]].boundary)
     throw Error('Incompatible 128km gate geodesy or inward receiver: '+gate.id);
   matched.push({id:gate.id,x:gate.local.x,z:gate.local.z,
     direction:a.direction,receiver:parent.downstream[gate.id],
     elevationMeters:b.elevation,
     monthlyM3s:Array.from(gate.monthlyM3s)});
 }
 const months=[];
 for(let m=1;m<=12;m++){
   const outerMonth=outer.atMonth(m);
   const mid=inner.atMonth(m),innerMonth=inner.nested.atMonth(m);
   const incoming=sum(matched.map(g=>g.monthlyM3s[m-1]))*
     MONTH_DAYS[m-1]*86400;
   const received=mid.outerParentIncomingM3;
   const err=rel(incoming,received);
   if(err>1e-10||rel(received,outerMonth.externalInletM3)>1e-10)
     throw Error('256→128km perimeter handoff loses modeled water in month '+m);
   const outerLoss=outerMonth.relativeParentDonorError;
   const middleLoss=mid.relativeGlobalError;
   const childLoss=innerMonth.relativeChildBudgetError;
   if(Math.max(outerLoss,middleLoss,childLoss)>1e-9)
     throw Error('256→128→32km nested water budget failed in month '+m);
   months.push({month:m,outerSuppliedM3:outerMonth.externalInletM3,
     intermediateReceivedM3:received,
     intermediateOutgoingM3:mid.outerPerimeterOutflowM3,
     inner32KmReceivedM3:innerMonth.externalInletM3,
     inner32KmOutletM3:innerMonth.childTerminalM3,
     relativeHandoffError:err,
     relativeOuterBudgetError:outerLoss,
     relativeIntermediateBudgetError:middleLoss,
     relativeInnerBudgetError:childLoss,
     positiveOuterGates:matched.filter(g=>g.monthlyM3s[m-1]>0).length});
 }
 const summary={
   revision:GLOBAL_REGIONAL_HYDROLOGY_REV,seed:EARTH_SEED,earthRadiusMeters:R,
   outerSpanKm:256,outerCellMeters:2000,
   middleSpanKm:128,middleCellMeters:1000,
   childSpanKm:32,childCellMeters:250,
   trueCoarsePlanetGraphNodes:calibrated.graph.nodes.length,
   outerPerimeterGateCount:matched.length,
   middlePerimeterGatesMatched:matched.length,
   inner32KmGateCount:inner.nested.summary.inletGateCount,
   sharedGeodeticBoundaryIds:true,
   all12MonthsConserved:true,
   hydrologicReceiverDAGPreserved:true,
   waterFromGlobal313KmGraphInjected:false,
   outer256KmInflowResolved:false,
   outer128KmInflowFrom256KmResolved:true,
   local32KmInflowFrom128KmResolved:true,
   annual256To128M3:sum(months.map(m=>m.outerSuppliedM3)),
   annual128To32M3:sum(months.map(m=>m.inner32KmReceivedM3)),
   maxRelativeHandoffError:Math.max(...months.map(m=>m.relativeHandoffError)),
   maxRelativeNestedBudgetError:Math.max(...months.flatMap(m=>[
     m.relativeOuterBudgetError,m.relativeIntermediateBudgetError,
     m.relativeInnerBudgetError])),
   globalWaterBudgetCoarseOnly:true,
   globalErosionApplied:false,physicalRiverGeometryChanged:false,
   orographicForcingProvisional:climateAt===provisionalHierarchicalClimateAt,
   modeledNotMeasured:true,
   months,
   warning:'Lokale månedsvannmengder følger nå 256→128→32 km med eksakt geodetisk port-ID, men ytre 256 km tilsig fra den globale 313 km-grafen er ikke knyttet til 2 km/1 km portene. Ikke global erosjon.'
 };
 return {
   revision:GLOBAL_REGIONAL_HYDROLOGY_REV,summary,
   outer,inner,matchedGates:matched,
   gateReport:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1–12');
     return matched.map(g=>({...g,modeledDischargeM3s:g.monthlyM3s[month-1]}));
   },
   atMonth:(month)=>{
     if(!Number.isInteger(month)||month<1||month>12)
       throw RangeError('Month 1–12');
     return months[month-1];
   }
 };
}
