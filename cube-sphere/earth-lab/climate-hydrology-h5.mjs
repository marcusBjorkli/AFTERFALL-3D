/* AFTERFALL H.5 — preliminary climate-driven freshwater budget on a
 * shared receiver tree. H.5.1 adds optional separately tracked inflows from
 * hierarchically nested larger catchments; no changes to stream geometry.
 * Climate values are heuristics: NO observed rainfall, measured discharge,
 * calibrated groundwater, global complete inflow, or dynamic ocean model.
 */
import {climateSample} from './planet-climate-biomes.mjs';
export const CLIMATE_HYDROLOGY_REV='A.3.9.1.3.4.3.H.5';
export const MONTH_DAYS=Object.freeze([31,28,31,30,31,30,31,31,30,31,30,31]);
const SEC=86400;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const total=a=>a.reduce((x,y)=>x+y,0);
const CM=[...MONTH_DAYS];
const midDays=CM.map((_,i)=>MONTH_DAYS.slice(0,i).reduce((a,b)=>a+b,0)+Math.floor(MONTH_DAYS[i]/2));
function requireModel(model){
  if(!model?.nodes||!model.downstream||!model.visitOrder||!model.terminalIds||
    !model.summary||!model.nodes.length)
    throw TypeError('H5 requires the unchanged I4 connected receiver model');
  const n=model.nodes.length;
  if(model.downstream.length!==n||model.visitOrder.length!==n)
    throw RangeError('H5 received an incomplete receiver graph');
  const seen=new Uint8Array(n);
  for(const id of model.visitOrder){
    if(!Number.isInteger(id)||id<0||id>=n||seen[id]++)throw Error('Invalid or repeated receiver order');
  }
  for(const node of model.nodes){
    if(!Number.isFinite(node.areaM2)||node.areaM2<0||
      !Number.isFinite(node.elevation)||!Array.isArray(node.direction))
      throw RangeError('Invalid shared vertex or physical sample');
  }
  for(let k=0;k<n;k++){
    const to=model.downstream[k];
    if(to!==-1&&(!Number.isInteger(to)||to<0||to>=n))
      throw RangeError('Invalid receiver');
  }
}
function climateToMonthly(weather){
  const p=weather.monthlyPrecipitationMm,t=weather.monthlyTemperatureC;
  const pet=weather.potentialEvapotranspirationMm;
  if(![p,t,pet].every(v=>Number.isFinite(v))||p<0||pet<0)
    throw RangeError('Invalid monthly climate forcing');
  return {p,t,pet:pet/12};
}
export function buildClimateHydrology(model,{
  climateAt=null,spinupYears=3,
  fastRunoffFraction=.40,soilReleaseFraction=.21,
  meltFactorMmPerDegreeMonth=23,
  monthlyExternalInflowM3s=null,
  // real catchment can have seasonal abstractions; these are declared
  // provisional reservoir coefficients, not field-measured estimates.
}={}){
  requireModel(model);
  if(climateAt!==null&&typeof climateAt!=='function')
    throw TypeError('climateAt must be a function or null');
  if(!Number.isInteger(spinupYears)||spinupYears<0||spinupYears>8)
    throw RangeError('Invalid spinupYears');
  if(!Number.isFinite(fastRunoffFraction)||fastRunoffFraction<0||fastRunoffFraction>1||
     !Number.isFinite(soilReleaseFraction)||soilReleaseFraction<0||soilReleaseFraction>1||
     !Number.isFinite(meltFactorMmPerDegreeMonth)||meltFactorMmPerDegreeMonth<0)
    throw RangeError('Invalid reservoir coefficients');

  const nodes=model.nodes,n=nodes.length,land=new Uint8Array(n);
  if(monthlyExternalInflowM3s!==null){
    if(!Array.isArray(monthlyExternalInflowM3s)||monthlyExternalInflowM3s.length!==12)
      throw RangeError('External input must have exactly twelve monthly grids');
    for(const rates of monthlyExternalInflowM3s){
      if(!rates||rates.length!==n)throw RangeError('External grid does not match node count');
      for(const rate of rates)if(!Number.isFinite(rate)||rate<0)
        throw RangeError('Negative or nonfinite external water input');
    }
  }
  const precip=Array.from({length:12},()=>new Float64Array(n));
  const temp=Array.from({length:12},()=>new Float64Array(n));
  const pet=Array.from({length:12},()=>new Float64Array(n));
  const snowPack=new Float64Array(n),soilStore=new Float64Array(n);
  let landAreaM2=0;
  for(const node of nodes){
    const id=node.id,landNode=node.elevation>0;
    if(!landNode)continue;
    land[id]=1;landAreaM2+=node.areaM2;
    const terrain={heightMeters:node.elevation,land:true};
    // Sample the approximate upwind rain-shadow once per grid vertex.
    // Its annual factor is invariant to month in B.1, so further climate
    // calls omit the ~85km terrain lookup and reuse the factor.
    const orography=climateAt?1:climateSample(node.direction,{
      dayOfYear:midDays[5],terrain,orographic:true}).orographicFactor;
    for(let m=0;m<12;m++){
      const weather=climateAt?
        climateAt(node,m,midDays[m]):
        climateSample(node.direction,{dayOfYear:midDays[m],
          terrain,orographic:false});
      const x=climateToMonthly(weather);
      precip[m][id]=x.p*orography;
      temp[m][id]=x.t;
      pet[m][id]=x.pet;
    }
  }
  const localRunoffMm=Array.from({length:12},()=>new Float64Array(n));
  const monthlyDischargeM3s=Array.from({length:12},()=>new Float64Array(n));
  const monthlyPrecipitationM3=new Float64Array(12),
    monthlyEvapM3=new Float64Array(12),
    monthlyLocalRunoffM3=new Float64Array(12),
    monthlyExternalInflowM3=new Float64Array(12),
    monthlyTerminalRunoffM3=new Float64Array(12),
    monthlySnowStorageM3=new Float64Array(12),
    monthlySoilStorageM3=new Float64Array(12);
  let initialSnowM3=0,initialSoilM3=0;
  // Three warm-up climatological years provide nonzero winter snowpack and
  // groundwater carryover at Jan 1 without claiming a real historical epoch.
  for(let y=0;y<=spinupYears;y++){
    const final=y===spinupYears;
    if(final)for(const node of nodes){
      const i=node.id;if(!land[i])continue;
      initialSnowM3+=snowPack[i]*node.areaM2*.001;
      initialSoilM3+=soilStore[i]*node.areaM2*.001;
    }
    for(let m=0;m<12;m++){
      const rates=final?monthlyDischargeM3s[m]:null;
      const seconds=MONTH_DAYS[m]*SEC;
      for(const node of nodes){
        const i=node.id;if(!land[i])continue;
        const p=precip[m][i],t=temp[m][i],areaM3perMm=node.areaM2*.001;
        // Snow vs rain partition varies continuously between -2°C and 2°C.
        const freeze=clamp((2-t)/4,0,1);
        snowPack[i]+=p*freeze;
        const melt=Math.min(snowPack[i],Math.max(0,t)*meltFactorMmPerDegreeMonth);
        snowPack[i]-=melt;
        const liquid=p*(1-freeze)+melt;
        // Seasonal PET attenuates in cold months. It is an upper bound,
        // never an independently imposed water sink beyond liquid input.
        const evap=Math.min(liquid,pet[m][i]*clamp((t+5)/25,0,1.5));
        const remaining=liquid-evap;
        const quick=remaining*fastRunoffFraction;
        soilStore[i]+=remaining-quick;
        const base=soilStore[i]*soilReleaseFraction;
        soilStore[i]-=base;
        const out=quick+base;
        if(!final)continue;
        localRunoffMm[m][i]=out;
        rates[i]=out*areaM3perMm/seconds;
        monthlyPrecipitationM3[m]+=p*areaM3perMm;
        monthlyEvapM3[m]+=evap*areaM3perMm;
        monthlyLocalRunoffM3[m]+=out*areaM3perMm;
        monthlySnowStorageM3[m]+=snowPack[i]*areaM3perMm;
        monthlySoilStorageM3[m]+=soilStore[i]*areaM3perMm;
      }
      if(!final)continue;
      if(monthlyExternalInflowM3s){
        for(let i=0;i<n;i++){
          rates[i]+=monthlyExternalInflowM3s[m][i];
          monthlyExternalInflowM3[m]+=monthlyExternalInflowM3s[m][i]*seconds;
        }
      }
      // Visit order in I4 is ascending hydraulic spill elevation;
      // a receiver always comes before its source. Reverse to accumulate
      // local source runoff into continuous downstream flow.
      for(let k=model.visitOrder.length-1;k>=0;k--){
        const i=model.visitOrder[k],next=model.downstream[i];
        if(next>=0)rates[next]+=rates[i];
      }
      for(const id of model.terminalIds)
        monthlyTerminalRunoffM3[m]+=rates[id]*seconds;
      const due=monthlyLocalRunoffM3[m]+monthlyExternalInflowM3[m];
      const error=Math.abs(monthlyTerminalRunoffM3[m]-due);
      if(error>Math.max(1e-6,due*1e-10))
        throw Error('H5 receiver-graph water conservation failed');
    }
  }
  const precipitationM3=total(monthlyPrecipitationM3),
    evapotranspirationM3=total(monthlyEvapM3),
    annualRunoffM3=total(monthlyLocalRunoffM3),
    terminalRunoffM3=total(monthlyTerminalRunoffM3),
    externalInflowM3=total(monthlyExternalInflowM3),
    finalSnowM3=monthlySnowStorageM3[11],
    finalSoilM3=monthlySoilStorageM3[11],
    deltaStorageM3=finalSnowM3+finalSoilM3-initialSnowM3-initialSoilM3;
  const storageResidualM3=precipitationM3+externalInflowM3-evapotranspirationM3-
    terminalRunoffM3-deltaStorageM3;
  const relativeBudgetError=Math.abs(storageResidualM3)/
    Math.max(1,precipitationM3+externalInflowM3);
  if(relativeBudgetError>1e-10)
    throw Error('H5 catchment climate water budget not conserved');
  const monthSummaries=MONTH_DAYS.map((days,m)=>{
    const rate=monthlyDischargeM3s[m];
    const maxNodeDischargeM3s=Math.max(...rate);
    return {
      month:m+1,days,
      precipitationM3:monthlyPrecipitationM3[m],
      evaporationM3:monthlyEvapM3[m],
      generatedRunoffM3:monthlyLocalRunoffM3[m],
      incomingExternalM3:monthlyExternalInflowM3[m],
      terminalRunoffM3:monthlyTerminalRunoffM3[m],
      openBoundaryDischargeM3s:monthlyTerminalRunoffM3[m]/(days*SEC),
      maxNodeDischargeM3s,
      meanEffectiveRunoffMm:landAreaM2?
        monthlyLocalRunoffM3[m]/(landAreaM2*.001):0
    };
  });
  const summary={
    revision:CLIMATE_HYDROLOGY_REV,
    seed:model.summary.seed,
    sharedGridNodes:n,spanKm:model.summary.regionSizeMeters*
      model.summary.regionsPerSide/1000,
    cellMeters:model.summary.cellMeters,
    openBoundary:true,externalIncomingFluxKnown:false,
    externalInflowFromNestedParentModeled:monthlyExternalInflowM3s!==null,
    areaContributingKm2:landAreaM2/1e6,
    spinupYears,fastRunoffFraction,soilReleaseFraction,
    meltFactorMmPerDegreeMonth,
    precipitationM3,evapotranspirationM3,annualRunoffM3,
    terminalRunoffM3,externalInflowM3,deltaStorageM3,relativeBudgetError,
    annualRainMm:landAreaM2?precipitationM3/(landAreaM2*.001):0,
    annualRunoffMm:landAreaM2?annualRunoffM3/(landAreaM2*.001):0,
    monthSummaries,
    classifiedRiverReaches:model.riverEdges.length,
    physicalWaterSurfaces:false,
    flowIsModeledNotMeasured:true,
    caveat:'Modelled monthly runoff plus optional nested-parent incoming flux. Exterior beyond largest computed parent remains unknown; no measured discharge, riverbed or water meshes.'
  };
  return {revision:CLIMATE_HYDROLOGY_REV,summary,
    monthSummaries,localRunoffMm,monthlyDischargeM3s,
    monthlyPrecipitationM3,monthlyEvapM3,
    monthlyLocalRunoffM3,monthlyExternalInflowM3,monthlyTerminalRunoffM3,
    snowStorageM3:monthlySnowStorageM3,soilStorageM3:monthlySoilStorageM3,
    precipitationMm:precip,temperatureC:temp,
    sourceNodes:n,landAreaM2,
    // Transfers refer to *existing* shared I4 node IDs, not fabricated
    // across-border channels. River-class selection is still an I4 decision.
    transferDischarge:(connectivity,month)=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Month must be 1..12');
      if(!connectivity?.transfers)throw TypeError('I4 connectivity required');
      return connectivity.transfers.map(t=>({
        fromNode:t.fromNode,toNode:t.toNode,
        fromCluster:t.fromCluster,toCluster:t.toCluster,
        selectedRiver:t.selectedRiver,
        modeledDischargeM3s:monthlyDischargeM3s[month-1][t.fromNode]
      }));
    },
    atNode:(nodeId,month)=>{
      if(!Number.isInteger(nodeId)||nodeId<0||nodeId>=n||
         !Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid hydrological probe');
      const m=month-1;
      return {
        nodeId,month,
        precipitationMm:precip[m][nodeId],
        temperatureC:temp[m][nodeId],
        localEffectiveRunoffMm:localRunoffMm[m][nodeId],
        routedDischargeM3s:monthlyDischargeM3s[m][nodeId],
        modeledExternalInflowM3s:monthlyExternalInflowM3s?.[m]?.[nodeId]??0,
        contributionFromOutsideParentKnown:false,
        physicalWaterMeshes:false
      };
    }
  };
}
