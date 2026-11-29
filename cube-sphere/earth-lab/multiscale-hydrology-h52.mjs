/* AFTERFALL H.5.2 — conservative parent→child catchment coupling.
 *
 * Stage 1: a shared 64km/1km continental-child parent receives internally
 * generated H.5 climatic runoff. Sources OUTSIDE its centered 32km child
 * are routed to first crossings of the child's perimeter. Their complete
 * MONTHLY flux is injected at explicitly constrained child inlet nodes.
 *
 * Every 16km cluster inside the 32km child shares a 250m receiver graph;
 * H.5 child runoff and external influx are routed together and audited.
 * This closes internal 32km hand-off for the modeled parent, but does NOT
 * invent unresolved upstream flux beyond the 64km parent, does not claim a
 * 313km Cube-Sphere guide maps to any 250m riverbed, and creates no water mesh.
 */
import {chooseSpawn,EARTH_SEED,directionFromTangent,terrainHeight} from './earth-model.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {buildWatershedSupercluster} from './watershed-supercluster.mjs';
import {buildClimateHydrology,MONTH_DAYS} from './climate-hydrology-h5.mjs';

export const MULTISCALE_HYDROLOGY_REV='A.3.9.1.3.4.3.H.5.2';
const SEC=86400;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const total=a=>a.reduce((x,y)=>x+y,0);
const abs=Math.abs;
const near=(a,b)=>abs(a-b)<=Math.max(1,abs(a),abs(b))*1e-10;
const within=(v,limit)=>abs(v)<limit-1e-7;
const isInside=(node,half)=>within(node.local.x,half)&&within(node.local.z,half);
function externalFraction(node,half){
  const weight=x=>abs(x)<half-1e-7?1:abs(abs(x)-half)<=1e-7?.5:0;
  return 1-weight(node.local.x)*weight(node.local.z);
}
function gateId(from,to,half,cell,side){
  // Edges on a regular shared tangent frame enter the child through one
  // bounding side. Tie-break corners deterministically without splitting
  // inflow between unrelated disconnected river channels.
  const a=from.local,b=to.local;
  let x=a.x,z=a.z;
  if(abs(a.x)>half+1e-7||abs(a.z)>half+1e-7){
    const cuts=[];
    for(const bound of [-half,half]){
      for(const axis of ['x','z']){
        const da=b[axis]-a[axis];
        if(abs(da)<1e-9)continue;
        const t=(bound-a[axis])/da;
        if(t>=-1e-8&&t<=1+1e-8){
          const pos={x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z)};
          if(abs(pos.x)<=half+1e-6&&abs(pos.z)<=half+1e-6)
            cuts.push({pos,t});
        }
      }
    }
    cuts.sort((l,r)=>l.t-r.t);
    if(!cuts.length)throw Error('Parent receiver entered child without a geometrical border crossing');
    ({x,z}=cuts[0].pos);
  }
  if(abs(x)>=abs(z)){
    x=x<0?-half:half;
  }else z=z<0?-half:half;
  const col=clamp(Math.round((x+half)/cell),0,side-1);
  const row=clamp(Math.round((z+half)/cell),0,side-1);
  if(!(col===0||col===side-1||row===0||row===side-1))
    throw Error('Flux gate is not on child perimeter');
  return {id:row*side+col,x,z,local:{x:col*cell-half,z:row*cell-half}};
}
function validate(calibrated,{parentSpanMeters,parentCellMeters,childSpanMeters,childCellMeters,
  spinupYears,climateAt,heightAt}){
  if(!calibrated?.drainage?.calibrated||!calibrated?.graph?.nodes)
    throw TypeError('H.5.2 requires unchanged globally calibrated Cube-Sphere graph');
  if(![parentSpanMeters,parentCellMeters,childSpanMeters,childCellMeters].every(v=>
    Number.isFinite(v)&&v>0)||parentSpanMeters<=childSpanMeters||
    parentSpanMeters/parentCellMeters>128||
    !Number.isInteger(parentSpanMeters/parentCellMeters)||
    !Number.isInteger(childSpanMeters/childCellMeters)||
    childSpanMeters/childCellMeters>128||
    !Number.isInteger(parentSpanMeters/childSpanMeters/2)||
    !Number.isInteger(childSpanMeters/4/childCellMeters))
    throw RangeError('Unsupported nested grid geometry');
  if(!Number.isInteger(spinupYears)||spinupYears<0||spinupYears>8)
    throw RangeError('Invalid climate spinup');
  if(climateAt!==null&&typeof climateAt!=='function')
    throw TypeError('Expected climate function');
  if(heightAt!==null&&typeof heightAt!=='function')
    throw TypeError('Expected terrain function');
}
export function buildMultiscaleHydrology(calibrated,{
  anchorDirection=chooseSpawn().direction,
  parentSpanMeters=64000,parentCellMeters=1000,
  childSpanMeters=32000,childCellMeters=250,
  climateAt=null,spinupYears=3,heightAt=null,
  externalParentGateFlows=[],onStage=null
}={}){
  validate(calibrated,{parentSpanMeters,parentCellMeters,childSpanMeters,childCellMeters,
    spinupYears,climateAt,heightAt});
  if(onStage!==null&&typeof onStage!=='function')throw TypeError('onStage must be a function');
  const stage=(name)=>onStage?.(name);
  if(!Array.isArray(externalParentGateFlows)||
      externalParentGateFlows.length>512||
      externalParentGateFlows.some(g=>!Number.isInteger(g?.id)||
        !g.monthlyM3s||g.monthlyM3s.length!==12||
        Array.from(g.monthlyM3s).some(q=>!Number.isFinite(q)||q<0)))
    throw TypeError('Monthly external parent boundary flow gates required');
  const parentInletIds=externalParentGateFlows.map(g=>g.id);
  if(new Set(parentInletIds).size!==parentInletIds.length)
    throw Error('Duplicate canonical outer parent gates');
  const sharedTerrain=heightAt??((dir)=>terrainHeight(dir));
  stage('Foreldreområde 64 km / mottakergraf');
  const parent=buildCoupledRegionalHydrology(calibrated,{
    anchorDirection,regionsPerSide:2,regionSizeMeters:parentSpanMeters/2,
    cellMeters:parentCellMeters,minStreamLandCells:4,
    minStreamCatchmentKm2:3,tributaryCells:24,mainstemCells:90,
    outletPolicy:'open-boundary',routingMode:'steepest-filled',
    minValleyDepthMeters:0,heightAt:sharedTerrain,
    exteriorInletNodeIds:parentInletIds
  });
  for(const gate of externalParentGateFlows){
    const node=parent.nodes[gate.id];
    if(!node?.boundary||node.elevation<=0||
      gate.local&&Math.hypot(node.local.x-gate.local.x,
        node.local.z-gate.local.z)>1e-5)
      throw Error('Outside-parent inflow must match a unique inland perimeter node');
    if(parent.downstream[gate.id]<0||
       parent.nodes[parent.downstream[gate.id]].boundary)
      throw Error('Outside-parent inlet must physically enter the parent DEM');
  }
  stage('Månedlig klimatisk avrenning i foreldreområdet');
  const pc=buildClimateHydrology(parent,{climateAt,spinupYears});
  const half=childSpanMeters/2,side=childSpanMeters/childCellMeters+1;
  const entries=new Map();
  const outside=parent.nodes.map(node=>externalFraction(node,half));
  const inside=parent.nodes.map(node=>isInside(node,half));
  for(const node of parent.nodes){
    const to=parent.downstream[node.id];
    if(to<0||inside[node.id]||!inside[to])continue;
    const crossing=gateId(node,parent.nodes[to],half,childCellMeters,side);
    const gate=entries.get(crossing.id)??{
      ...crossing,parentDonors:[],monthlyM3s:new Float64Array(12)};
    gate.parentDonors.push(node.id);
    entries.set(crossing.id,gate);
  }
  const allGates=[...entries.values()].sort((a,b)=>a.id-b.id);
  const activeGates=allGates.filter(g=>{
    const dir=directionFromTangent(parent.frame,g.local.x,g.local.z);
    g.terrainHeightMeters=sharedTerrain(dir,g.local.x,g.local.z);
    g.land=g.terrainHeightMeters>0;
    return g.land;
  });
  const excludedOceanGates=allGates.filter(g=>!g.land);
  stage('32 km barnenett med gjennomløpende innløpsporter');
  const childBundle=buildWatershedSupercluster(calibrated,{
    anchorDirection,regionSizeMeters:childSpanMeters/4,
    cellMeters:childCellMeters,
    minStreamLandCells:8,minStreamCatchmentKm2:.5,
    tributaryCells:32,mainstemCells:160,
    minValleyDepthMeters:0,
    exteriorInletNodeIds:activeGates.map(g=>g.id),
    heightAt:sharedTerrain
  });
  const child=childBundle.model;
  stage('Månedlig lokal avrenning i barnenettet');
  const cc=buildClimateHydrology(child,{climateAt,spinupYears});
  const summaries=[],discharge=[],monthlyParentDischargeM3s=[];
  for(let m=0;m<12;m++){
    const seconds=MONTH_DAYS[m]*SEC;
    const ext=new Float64Array(parent.nodes.length);
    let generatedOutsideM3=0,terminalOutsideM3=0,parentBoundaryInflowM3=0;
    const outerExtra=new Float64Array(parent.nodes.length);
    for(const gate of externalParentGateFlows){
      const q=gate.monthlyM3s[m];
      ext[gate.id]+=q;
      outerExtra[gate.id]+=q;
      parentBoundaryInflowM3+=q*seconds;
      generatedOutsideM3+=q*seconds;
    }
    for(let k=parent.visitOrder.length-1;k>=0;k--){
      const id=parent.visitOrder[k],to=parent.downstream[id];
      if(to>=0)outerExtra[to]+=outerExtra[id];
    }
    monthlyParentDischargeM3s.push(Float64Array.from(
      pc.monthlyDischargeM3s[m],(q,id)=>q+outerExtra[id]));
    const outsideFlows=new Map();
    // The external ledger uses only parent-grid runoff generated outside the
    // inner child. Child runoff is *never* supplied twice via parent rates.
    for(const node of parent.nodes){
      const f=outside[node.id];
      if(f<=0||node.elevation<=0)continue;
      const rate=pc.localRunoffMm[m][node.id]*node.areaM2*.001*f/seconds;
      if(rate>0){
        ext[node.id]+=rate;generatedOutsideM3+=rate*seconds;
      }
    }
    for(let k=parent.visitOrder.length-1;k>=0;k--){
      const id=parent.visitOrder[k],receiver=parent.downstream[id],rate=ext[id];
      if(rate<=0)continue;
      if(receiver<0){
        terminalOutsideM3+=rate*seconds;
      }else if(!inside[id]&&inside[receiver]){
        const g=gateId(parent.nodes[id],parent.nodes[receiver],
          half,childCellMeters,side);
        outsideFlows.set(g.id,(outsideFlows.get(g.id)??0)+rate);
      }else if(!inside[receiver]){
        ext[receiver]+=rate;
      }else{
        throw Error('H.5.2 external source illegally crossed child without an inlet gate');
      }
    }
    let incomingM3=0,coastalM3=0;
    const added=new Float64Array(child.nodes.length);
    for(const gate of allGates){
      const q=outsideFlows.get(gate.id)??0;
      gate.monthlyM3s[m]=q;
      if(gate.land){added[gate.id]+=q;incomingM3+=q*seconds;}
      else coastalM3+=q*seconds;
    }
    // The receiver order is the same DAG used by the local climate model.
    // Overlay the external input on local runoff without altering H.5 states.
    for(let k=child.visitOrder.length-1;k>=0;k--){
      const id=child.visitOrder[k],receiver=child.downstream[id];
      if(receiver>=0)added[receiver]+=added[id];
    }
    const rate=Float64Array.from(cc.monthlyDischargeM3s[m],
      (v,i)=>v+added[i]);
    const terminalM3=total(child.terminalIds.map(id=>rate[id]*seconds));
    const expectedM3=cc.monthlyLocalRunoffM3[m]+incomingM3;
    if(!near(terminalM3,expectedM3))
      throw Error('H.5.2 local water conservation failed: '+m);
    if(!near(generatedOutsideM3,
      incomingM3+coastalM3+terminalOutsideM3))
      throw Error('H.5.2 exterior donor mass was lost or duplicated: '+m);
    summaries.push({
      month:m+1,
      internallyGeneratedM3:cc.monthlyLocalRunoffM3[m],
      externalInletM3:incomingM3,
      directCoastalTransferM3:coastalM3,
      externalRunoffFromParentM3:generatedOutsideM3,
      externalParentBoundaryInflowM3:parentBoundaryInflowM3,
      externalRunoffExitingParentM3:terminalOutsideM3,
      childTerminalM3:terminalM3,
      relativeChildBudgetError:abs(expectedM3-terminalM3)/Math.max(1,expectedM3),
      relativeParentDonorError:abs(generatedOutsideM3-
        incomingM3-coastalM3-terminalOutsideM3)/
        Math.max(1,generatedOutsideM3),
      positiveInletGates:allGates.filter(g=>g.land&&g.monthlyM3s[m]>0).length
    });
    discharge.push(rate);
  }
  const annualExternalM3=total(summaries.map(s=>s.externalInletM3));
  const annualChildTerminalM3=total(summaries.map(s=>s.childTerminalM3));
  const summary={
    revision:MULTISCALE_HYDROLOGY_REV,seed:EARTH_SEED,
    anchorDirection:parent.anchor,
    parentSpanKm:parentSpanMeters/1000,childSpanKm:childSpanMeters/1000,
    parentCellMeters,childCellMeters,parentNodes:parent.nodes.length,
    childNodes:child.nodes.length,childClusters:4,childRegions:16,
    inletGateCount:activeGates.length,coastalGateCount:excludedOceanGates.length,
    mappedCrossingSources:allGates.reduce((n,g)=>n+g.parentDonors.length,0),
    annualParentToChildM3:annualExternalM3,annualChildTerminalM3,
    parentBoundaryInletGates:externalParentGateFlows.length,
    parentBoundaryInflowFromOuterModeled:externalParentGateFlows.length>0,
    annualOutsideParentSuppliedM3:total(summaries.map(m=>
      m.externalParentBoundaryInflowM3)),
    maxChildBudgetRelativeError:Math.max(...summaries.map(s=>s.relativeChildBudgetError)),
    maxExternalBudgetRelativeError:Math.max(...summaries.map(s=>s.relativeParentDonorError)),
    externalParentBoundaryFluxKnown:false,
    globalGuideIsNotLocalRiver:true,
    childRiverGeometryChanged:false,physicalWaterMeshes:false,
    caveat:'Conservative 64km→32km modeled runoff; local inlets remain a coarse-to-fine approximation. Unknown inflow beyond the 64km parent is never invented.'
  };
  return {
    revision:MULTISCALE_HYDROLOGY_REV,summary,
    monthSummaries:summaries,
    parent,child,connectivity:childBundle.connectivity,
    parentClimate:pc,childClimate:cc,gateList:allGates,
    externalParentGateFlows,
    monthlyParentDischargeM3s,
    monthlyDischargeM3s:discharge,
    atNode:(id,month)=>{
      if(!Number.isInteger(id)||id<0||id>=child.nodes.length||
         !Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid H.5.2 local node/month');
      return {id,month,
        localOnlyM3s:cc.monthlyDischargeM3s[month-1][id],
        withExternalM3s:discharge[month-1][id],
        externalContributionM3s:discharge[month-1][id]-
          cc.monthlyDischargeM3s[month-1][id],
        externalParentBoundaryStillUnknown:true
      };
    },
    atMonth:month=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid H.5.2 month');
      return summaries[month-1];
    },
    inspectorGates:month=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid H.5.2 month');
      return allGates.map(g=>({
        nodeId:g.id,local:g.local,land:g.land,
        parentDonorCount:g.parentDonors.length,
        modeledInflowM3s:g.monthlyM3s[month-1],
        constrainedReceiver:g.land?child.downstream[g.id]:-1
      }));
    }
  };
}
