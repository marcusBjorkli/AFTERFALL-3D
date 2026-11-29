/* AFTERFALL H.5.1 — full Cube-Sphere climate-driven drainage reference.
 * The existing planetary 6-face receiver DAG routes conservative monthly
 * land runoff to real ocean terminals. Cube seams and both poles use canonical
 * shared graph nodes; this avoids 32km parent's missing external input.
 *
 * This is a continental (roughly 300km sample pitch) routing *reference*,
 * NOT a replacement for local 250m thalweg resolution, stream geometry,
 * lake volumes, erosion, water meshes, or measured discharge.
 */
import {EARTH_SEED,R} from './earth-model.mjs';
import {buildClimateHydrology,MONTH_DAYS} from './climate-hydrology-h5.mjs';
export const PLANETARY_HYDROLOGY_REV='A.3.9.1.3.4.3.H.5.1';
const SEC=86400;
const sum=a=>a.reduce((x,y)=>x+y,0);
function requireCalibrated(calibrated){
  if(!calibrated?.graph?.nodes||!calibrated?.drainage?.calibrated)
    throw TypeError('H.5.1 requires the unchanged calibrated planet drainage graph');
  const {graph,drainage}=calibrated,n=graph.nodes.length;
  if(drainage.downstream.length!==n||drainage.visitOrder.length!==n)
    throw RangeError('Planetary node count mismatch');
  if(!graph.nodes.every((node,i)=>node.id===i&&Number.isFinite(node.areaM2)&&
    node.areaM2>0&&Array.isArray(node.direction)&&node.direction.length===3))
    throw RangeError('Planetary grid requires canonical sampled node IDs');
  const expected=4*Math.PI*R*R;
  const area=graph.nodes.reduce((a,node)=>a+node.areaM2,0);
  if(Math.abs(area-expected)/expected>.01)
    throw Error('Cube-Sphere surface quadrature is not conservative');
}
export function buildPlanetaryClimateHydrology(calibrated,settings={}){
  requireCalibrated(calibrated);
  const {graph,drainage}=calibrated;
  const terminalIds=graph.nodes.filter(node=>drainage.downstream[node.id]<0)
    .map(node=>node.id);
  if(!terminalIds.length||terminalIds.some(id=>graph.nodes[id].elevation>0))
    throw Error('Planetary drainage must terminate only at ocean nodes');
  const monthly=buildClimateHydrology({
    nodes:graph.nodes,downstream:drainage.downstream,
    visitOrder:drainage.visitOrder,terminalIds,
    riverEdges:drainage.riverEdges,
    summary:{seed:EARTH_SEED,regionSizeMeters:0,regionsPerSide:0,
      cellMeters:graph.nominalCellMeters}
  },settings);
  const allMonths=Array.from({length:12},(_,m)=>{
    const selected=drainage.riverEdges.map(edge=>
      monthly.monthlyDischargeM3s[m][edge.from]);
    return {
      month:m+1,
      meanFreshwaterToOceanM3s:monthly.monthSummaries[m].openBoundaryDischargeM3s,
      maxRoutedNodeM3s:monthly.monthSummaries[m].maxNodeDischargeM3s,
      activeSelectedGuides:selected.filter(q=>q>1e-8).length,
      selectedGuides:selected.length
    };
  });
  const aliases=graph.nodes.filter(node=>node.aliases>1);
  const faceCorners=graph.nodes.filter(node=>node.aliases===3);
  const northPole=graph.nodes.reduce((a,b)=>
    b.direction[1]>a.direction[1]?b:a);
  const southPole=graph.nodes.reduce((a,b)=>
    b.direction[1]<a.direction[1]?b:a);
  const summary={
    revision:PLANETARY_HYDROLOGY_REV,
    seed:EARTH_SEED,earthRadiusMeters:R,
    cubeFaces:6,
    spatialScale:'coarse 6-face planetary receiver graph; not local channel geometry',
    nominalCellKm:graph.nominalCellMeters/1000,
    nodes:graph.nodes.length,sharedFaceBoundaryNodes:aliases.length,
    sharedFaceCorners:faceCorners.length,
    northPoleNode:northPole.id,southPoleNode:southPole.id,
    oceanTerminals:terminalIds.length,
    landAreaKm2:monthly.landAreaM2/1e6,
    annualPrecipitationMm:monthly.summary.annualRainMm,
    annualEffectiveRunoffMm:monthly.summary.annualRunoffMm,
    annualOceanFreshwaterM3:monthly.summary.terminalRunoffM3,
    annualEvaporationM3:monthly.summary.evapotranspirationM3,
    annualStorageDeltaM3:monthly.summary.deltaStorageM3,
    waterBudgetRelativeError:monthly.summary.relativeBudgetError,
    externalBoundaryFluxUnknown:false,
    closedGlobalWaterAccounting:true,
    physicalWaterMeshes:false,riverGeometryChanged:false,
    modeledNotMeasured:true,
    monthSummaries:allMonths,
    warning:'Continental scale mean monthly model flux; no local 32km inflow is inferred from these coarse paths.'
  };
  return {
    revision:PLANETARY_HYDROLOGY_REV,summary,
    monthlyDischargeM3s:monthly.monthlyDischargeM3s,
    monthlyLocalRunoffMm:monthly.localRunoffMm,
    monthSummaries:allMonths,
    freshwaterOutlets:terminalIds,
    // By default return only genuinely positive modeled discharge, never
    // turn a dry geomorphic river guide into a colored water line.
    guides:(month,{includeDry=false}={})=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Month must be 1..12');
      const flow=monthly.monthlyDischargeM3s[month-1];
      return drainage.riverEdges.filter(edge=>includeDry||flow[edge.from]>1e-8)
        .map(edge=>({
          from:edge.from,to:edge.to,
          riverClass:edge.riverClass,
          fromDirection:edge.fromDirection,
          toDirection:edge.toDirection,
          modeledMonthlyMeanM3s:flow[edge.from],
          diagnosticOnly:true
        }));
    },
    atNode:(id,month)=>{
      if(!Number.isInteger(id)||id<0||id>=graph.nodes.length||
         !Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid planetary node/month');
      const n=graph.nodes[id];
      return {...monthly.atNode(id,month),elevationMeters:n.elevation,
        aliases:n.aliases,faceCoordinates:n.faceCoordinates,
        worldDirection:n.direction};
    },
    oceanFluxAudit:month=>{
      if(!Number.isInteger(month)||month<1||month>12)
        throw RangeError('Invalid month');
      const seconds=MONTH_DAYS[month-1]*SEC;
      const ocean=terminalIds.reduce((a,id)=>
        a+monthly.monthlyDischargeM3s[month-1][id]*seconds,0);
      const source=monthly.monthlyLocalRunoffM3[month-1];
      return {month,sourceRunoffM3:source,oceanRunoffM3:ocean,
        relativeError:Math.abs(ocean-source)/Math.max(1,source)};
    }
  };
}
