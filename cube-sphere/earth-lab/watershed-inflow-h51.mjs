/* AFTERFALL H.5.1 — nested continental-to-regional runoff boundary forcing.
 * 2048 km (16 km grid) -> 512 km (4 km grid) -> 128 km (1 km grid)
 * -> I4 32 km (250 m grid).
 * ALL domains are same tangent-frame anchor on physical Cube-Sphere.
 * This is NOT a fully planet-wide 250 m solver: exterior of 2048 km open.
 * Coarse DEM samples cannot resolve exact river mouths or real discharges.
 */
import {chooseSpawn,EARTH_SEED} from './earth-model.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {buildClimateHydrology,MONTH_DAYS} from './climate-hydrology-h5.mjs';

export const WATERSHED_INFLOW_REV='A.3.9.1.3.4.3.H.5.1';
const EPS=1e-7,SECONDS_PER_DAY=86400;
export const NESTED_LEVELS=Object.freeze([
  Object.freeze({spanMeters:2048000,cellMeters:16000,label:'large-catchment-envelope'}),
  Object.freeze({spanMeters:512000,cellMeters:4000,label:'continental-envelope'}),
  Object.freeze({spanMeters:128000,cellMeters:1000,label:'regional-envelope'}),
  Object.freeze({spanMeters:32000,cellMeters:250,label:'local-I4'})
]);
const sum=values=>Array.from(values).reduce((a,b)=>a+b,0);
const inside=(node,half)=>
  Math.abs(node.local.x)<=half+EPS&&Math.abs(node.local.z)<=half+EPS;
const key=p=>Math.round(p.local.x*1000)+':'+Math.round(p.local.z*1000);
function requireParentAndChild(parent,parentFlux,child){
  if(!parent?.summary||!parent?.nodes||!parent?.visitOrder||!parent?.downstream||
    !child?.summary||!child?.nodes||!parentFlux?.localRunoffMm)
    throw TypeError('Nested boundary coupling requires routed parent and child');
  const parentSpan=parent.summary.regionSizeMeters*parent.summary.regionsPerSide;
  const childSpan=child.summary.regionSizeMeters*child.summary.regionsPerSide;
  if(!(parentSpan>childSpan&&parent.summary.cellMeters>child.summary.cellMeters&&
     childSpan%parent.summary.cellMeters===0&&
     parent.summary.cellMeters%child.summary.cellMeters===0))
    throw RangeError('Coarser parent and finer child must have aligned nested grids');
  if(parent.nodes.length!==parent.downstream.length||
    parent.visitOrder.length!==parent.nodes.length)
    throw RangeError('Incomplete parent graph');
  if(parentFlux.localRunoffMm.length!==12)
    throw RangeError('Parent needs twelve monthly climate fields');
  return {parentSpan,childSpan,childHalf:childSpan/2};
}

/** Capture ONLY flows arriving at a child's boundary from terrain outside it.
 * Route all parent local runoff sources outside the child, plus flows entering
 * this parent from its own larger envelope. Stop each flow on its FIRST entry
 * to the child to prevent counting interior rainfall twice. Never trace a
 * coarse river through the child then add it a second time on re-entry.
 *
 * Because 128/32 km child corners lie on the parent 1/4 km grid,
 * every coarse receiver crossing has an EXACT matching child border ID.
 * No guessed "nearest river" or long-distance teleport of Q.
 */
export function deriveBoundaryInflow(parent,parentFlux,child,{
  parentExternalInflowM3s=null
}={}){
  const {parentSpan,childSpan,childHalf}=requireParentAndChild(parent,parentFlux,child);
  const n=parent.nodes.length,cn=child.nodes.length;
  if(parentExternalInflowM3s!==null){
    if(!Array.isArray(parentExternalInflowM3s)||
       parentExternalInflowM3s.length!==12||
       parentExternalInflowM3s.some(a=>a?.length!==n))
      throw RangeError('Parent external inflow dimensions mismatch');
  }
  const coords=new Map();
  for(const p of child.nodes)coords.set(key(p),p.id);
  const outside=new Uint8Array(n);
  for(const node of parent.nodes)outside[node.id]=inside(node,childHalf)?0:1;
  const externalInflowByMonth=Array.from({length:12},()=>new Float64Array(cn));
  const entries=new Map();
  const months=[];
  for(let m=0;m<12;m++){
    const seconds=MONTH_DAYS[m]*SECONDS_PER_DAY;
    const source=new Float64Array(n),passing=new Float64Array(n);
    let allSource=0;
    for(const node of parent.nodes){
      const i=node.id;
      if(!outside[i])continue;
      const local=node.elevation>0?
        parentFlux.localRunoffMm[m][i]*node.areaM2*.001/seconds:0;
      const extra=parentExternalInflowM3s?.[m]?.[i]??0;
      if(!Number.isFinite(local+extra)||extra<0)
        throw RangeError('Nonfinite or negative external forcing');
      source[i]=local+extra;allSource+=source[i];
      passing[i]=source[i];
    }
    let entering=0,exiting=0;
    for(let k=parent.visitOrder.length-1;k>=0;k--){
      const i=parent.visitOrder[k];
      if(!outside[i])continue;
      const rate=passing[i],down=parent.downstream[i];
      if(rate<0||!Number.isFinite(rate))throw Error('Invalid routed external flux');
      if(down<0){exiting+=rate;continue}
      if(outside[down]){passing[down]+=rate;continue}
      const target=parent.nodes[down];
      if(!inside(target,childHalf))
        throw Error('Nested inflow crossed to wrong receiver');
      if(Math.abs(target.local.x)<childHalf-EPS&&
         Math.abs(target.local.z)<childHalf-EPS)
        throw Error('Parent inflow enters child without touching shared boundary');
      const childId=coords.get(key(target));
      if(childId===undefined)
        throw Error('Coarse incoming receiver has no exact shared child node');
      externalInflowByMonth[m][childId]+=rate;
      entering+=rate;
      const label=i+':'+down;
      let e=entries.get(label);
      if(!e){
        e={fromParentNode:i,toParentNode:down,
          childBoundaryNode:childId,
          fromLocal:parent.nodes[i].local,toLocal:target.local,
          monthlyModeledDischargeM3s:new Float64Array(12)};
        entries.set(label,e);
      }
      e.monthlyModeledDischargeM3s[m]=rate;
    }
    const error=Math.abs(allSource-entering-exiting);
    if(error>Math.max(1e-8,allSource*1e-10))
      throw Error('Nested outer-source budget did not conserve water');
    months.push({
      month:m+1,sourceFromOutsideChildM3:allSource*seconds,
      incomingIntoChildM3:entering*seconds,
      leavingParentWithoutEnteringChildM3:exiting*seconds,
      waterBudgetRelativeError:error/Math.max(1,allSource),
      incomingM3s:entering,
      mappedIncomingNodeCount:externalInflowByMonth[m].filter(v=>v>0).length
    });
  }
  const incomingPorts=[...entries.values()].sort((a,b)=>
    a.childBoundaryNode-b.childBoundaryNode||
    a.fromParentNode-b.fromParentNode);
  const averageIncomingM3s=months.reduce((v,m,i)=>v+m.incomingM3s*
    MONTH_DAYS[i],0)/365;
  return {
    revision:WATERSHED_INFLOW_REV,parentSpanKm:parentSpan/1000,
    childSpanKm:childSpan/1000,
    parentCellMeters:parent.summary.cellMeters,
    childCellMeters:child.summary.cellMeters,
    mappedEntries:incomingPorts.length,
    activeAnnualIncomingPorts:incomingPorts.filter(e=>
      e.monthlyModeledDischargeM3s.some(v=>v>0)).length,
    incomingPorts,externalInflowByMonth,
    monthSummaries:months,
    averageIncomingM3s,
    annualIncomingM3:sum(months.map(m=>m.incomingIntoChildM3)),
    budgetRelativeError:Math.max(...months.map(m=>m.waterBudgetRelativeError)),
    exactSharedBorderNodeIDs:true,
    physicallyVerifiedRivers:false,
    caveat:'Only extra-child provenance enters the child. Coarse first-contact routing; not an observed river or full-planet hydraulic discharge.'
  };
}
function ensureLevelModel(globalModel,anchorDirection,level,heightAt){
  const cfg={
    anchorDirection,regionsPerSide:4,
    regionSizeMeters:level.spanMeters/4,
    cellMeters:level.cellMeters,
    outletPolicy:'open-boundary',routingMode:'steepest-filled',
    minStreamLandCells:64,minStreamCatchmentKm2:4,
    tributaryCells:256,mainstemCells:640,
    minValleyDepthMeters:.6,valleyHalfWidthCells:3
  };
  if(heightAt)cfg.heightAt=heightAt;
  return buildCoupledRegionalHydrology(globalModel,cfg);
}
export function buildNestedWatershedInflow(globalModel,{
  localModel,anchorDirection=chooseSpawn().direction,
  climateAt=null,heightAt=null
}={}){
  if(!globalModel?.graph||!globalModel?.drainage||!localModel)
    throw TypeError('Calibrated global graph and existing local I4 model required');
  if(climateAt!==null&&typeof climateAt!=='function')
    throw TypeError('Invalid climate forcing');
  if(heightAt!==null&&typeof heightAt!=='function')
    throw TypeError('Invalid terrain forcing');
  const localSpan=localModel.summary.regionSizeMeters*localModel.summary.regionsPerSide;
  if(localSpan!==32000||localModel.summary.cellMeters!==250)
    throw RangeError('H5.1 needs unchanged I4 32km / 250m local parent');
  const parent2048=ensureLevelModel(globalModel,anchorDirection,NESTED_LEVELS[0],heightAt);
  const parent512=ensureLevelModel(globalModel,anchorDirection,NESTED_LEVELS[1],heightAt);
  const parent128=ensureLevelModel(globalModel,anchorDirection,NESTED_LEVELS[2],heightAt);
  const outside2048=buildClimateHydrology(parent2048,{climateAt});
  const incoming512=deriveBoundaryInflow(parent2048,outside2048,parent512);
  const climate512=buildClimateHydrology(parent512,{
    climateAt,monthlyExternalInflowM3s:incoming512.externalInflowByMonth
  });
  const incoming128=deriveBoundaryInflow(parent512,climate512,parent128,{
    parentExternalInflowM3s:incoming512.externalInflowByMonth
  });
  const climate128=buildClimateHydrology(parent128,{
    climateAt,monthlyExternalInflowM3s:incoming128.externalInflowByMonth
  });
  const incoming32=deriveBoundaryInflow(parent128,climate128,localModel,{
    parentExternalInflowM3s:incoming128.externalInflowByMonth
  });
  const climate32=buildClimateHydrology(localModel,{
    climateAt,monthlyExternalInflowM3s:incoming32.externalInflowByMonth
  });
  const summary={
    revision:WATERSHED_INFLOW_REV,
    seed:EARTH_SEED,
    levels:NESTED_LEVELS.map(l=>({...l,
      gridNodes:129*129})),
    largestComputedSpanKm:2048,
    localSpanKm:32,
    globalCatchmentCandidateId:localModel.summary.globalCatchment.basinId,
    globalCatchmentGuidanceOnly:true,
    externalBeyond2048KmUnknown:true,
    physicalRiverMeshes:false,
    outerToContinental:{
      fromSpanKm:2048,toSpanKm:512,
      annualInflowM3:incoming512.annualIncomingM3,
      averageInflowM3s:incoming512.averageIncomingM3s,
      candidateCrossingLinks:incoming512.mappedEntries,
      activeCrossingLinks:incoming512.activeAnnualIncomingPorts,
      relativeBalanceError:incoming512.budgetRelativeError
    },
    continentalToRegional:{
      fromSpanKm:512,toSpanKm:128,
      annualInflowM3:incoming128.annualIncomingM3,
      averageInflowM3s:incoming128.averageIncomingM3s,
      candidateCrossingLinks:incoming128.mappedEntries,
      activeCrossingLinks:incoming128.activeAnnualIncomingPorts,
      relativeBalanceError:incoming128.budgetRelativeError
    },
    regionalToLocal:{
      fromSpanKm:128,toSpanKm:32,
      annualInflowM3:incoming32.annualIncomingM3,
      averageInflowM3s:incoming32.averageIncomingM3s,
      candidateCrossingLinks:incoming32.mappedEntries,
      activeCrossingLinks:incoming32.activeAnnualIncomingPorts,
      relativeBalanceError:incoming32.budgetRelativeError
    },
    local:{
      annualPrecipitationMm:climate32.summary.annualRainMm,
      effectiveLocalRunoffMm:climate32.summary.annualRunoffMm,
      annualExternalInflowM3:climate32.summary.externalInflowM3,
      annualTerminalRunoffM3:climate32.summary.terminalRunoffM3,
      relativeBudgetError:climate32.summary.relativeBudgetError,
      selectedRivers:localModel.riverEdges.length
    },
    caveat:'Conservative nested first-entry runoff transfers (2048→512→128→32km). 2048km OPEN outer boundary; coarse tangent grids have projection limitations, not planet-wide water completeness or physical rivers.'
  };
  return {revision:WATERSHED_INFLOW_REV,summary,
    parent2048:{model:parent2048,climate:outside2048},
    parent512:{model:parent512,climate:climate512},
    parent128:{model:parent128,climate:climate128},
    incoming512,incoming128,incoming32,
    localClimate:climate32,
    getMonthlyBoundaryPorts:(month,level='local')=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Month must be 1..12');
      if(!['local','regional','continental'].includes(level))
        throw RangeError('Expected local, regional or continental level');
      const boundary=level==='local'?incoming32:
        level==='regional'?incoming128:incoming512;
      return boundary.incomingPorts.map(p=>({
        fromParentNode:p.fromParentNode,
        toParentNode:p.toParentNode,
        childBoundaryNode:p.childBoundaryNode,
        fromLocal:p.fromLocal,toLocal:p.toLocal,
        modeledInflowM3s:p.monthlyModeledDischargeM3s[month-1]
      }));
    }
  };
}
