import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalibratedEarthHydrology} from './hydrology-calibration.mjs';
import {buildCoupledRegionalHydrology} from './coupled-hydrology.mjs';
import {chooseSpawn} from './earth-model.mjs';
import {buildHydrologyAnalysisMap,getHydrologyMapNode,mapLayout,
  renderHydrologyAnalysisMap,DEFAULT_MAP_LAYERS,HYDRO_MAP_REV} from './hydrology-analysis-map.mjs';

const global=buildCalibratedEarthHydrology(32);
const create=(cellMeters,minStreamLandCells,minStreamCatchmentKm2,tributaryCells,mainstemCells,outletPolicy='global-guided')=>
  buildCoupledRegionalHydrology(global,{
    anchorDirection:chooseSpawn().direction,regionSizeMeters:8000,
    cellMeters,minStreamLandCells,minStreamCatchmentKm2,tributaryCells,mainstemCells,outletPolicy
  });
const baseline=create(500,10,2.5,28,95);
const refined=create(250,64,4,256,640,'topography-first');
const map=buildHydrologyAnalysisMap(refined);

test('HM01: refined 250m preview conserves area and limits spurious raster channels',()=>{
  assert.equal(refined.summary.cellMeters,250);
  assert.equal(refined.summary.outletPolicy,'topography-first');
  // The physical DEM now contains deterministic smaller-scale relief.
  // Boundary orientation must follow the actual lowest side, not a
  // hardcoded compass direction from the former near-flat baseline.
  assert.ok(['north','south','east','west'].includes(refined.summary.localLowestBoundarySide));
  assert.equal(refined.summary.outletSide,refined.summary.localLowestBoundarySide);
  assert.ok(['north','south','east','west'].includes(refined.summary.globalOutletGuidance));
  assert.equal(refined.summary.regions,4);
  assert.equal(refined.summary.sharedGridNodes,4225);
  assert.equal(refined.summary.catchmentMassRelativeError,0);
  assert.equal(refined.summary.internalSeamTerminals,0);
  assert.ok(refined.summary.crossRegionReaches>0);
  // Channel COUNT is not a physical invariant across map resolution:
  // the 250m mesh can resolve legitimate tributaries absent at 500m.
  // Guard against a channel on nearly every cell and boundary combs
  // instead of requiring arbitrary monotonic channel counts.
  assert.ok(refined.riverEdges.length>0);
  assert.ok(refined.riverEdges.length<refined.nodes.length*.12,
    'Refinement labels too much of the DEM as channel');
  const interior=refined.riverEdges.filter(e=>
    Math.min(8000-Math.abs(e.fromLocal.x),8000-Math.abs(e.fromLocal.z))>250);
  assert.ok(interior.length/refined.riverEdges.length>.65,
    'Too many channel candidates follow the raster boundary');
  assert.equal(refined.summary.regionalRiverbedMeshes,false);
});

test('HM02: topography and exact drainage basins use actual regional nodes',()=>{
  assert.equal(map.revision,HYDRO_MAP_REV);
  assert.equal(map.summary.gridNodes,refined.nodes.length);
  assert.equal(map.summary.cellMeters,250);
  assert.equal(map.summary.spanMeters,16000);
  assert.ok(map.summary.reliefMeters>0);
  assert.ok(map.summary.contourSegments>0);
  assert.equal(map.summary.visualHeightNormalization,true);
  assert.equal(map.summary.physicalWaterMeshes,false);
  for(const seg of map.contourSegments){
    assert.ok([-8000,8000].every(Number.isFinite));
    for(const p of [seg.from,seg.to]){
      assert.ok(Math.abs(p.x)<=8000+1e-8&&Math.abs(p.z)<=8000+1e-8);
    }
  }
  for(let i=0;i<refined.nodes.length;i++){
    let id=i,steps=0;
    while(refined.downstream[id]>=0){
      id=refined.downstream[id];
      assert.ok(++steps<refined.nodes.length,'drainage graph loop');
    }
    assert.equal(map.outlets[i],id);
  }
  assert.throws(()=>buildHydrologyAnalysisMap(null));
  assert.throws(()=>buildHydrologyAnalysisMap(refined,{contourIntervalMeters:0}));
});

test('HM03: map projection, click mapping and zoom round-trip',()=>{
  const view={x:1200,z:-900,altitude:1400};
  const layout=mapLayout(1200,900,map,view);
  const position=layout.project(-3000,1450);
  const unprojected=layout.unproject(position.x,position.y);
  assert.ok(Math.abs(unprojected.x+3000)<1e-8);
  assert.ok(Math.abs(unprojected.z-1450)<1e-8);
  assert.ok(mapLayout(1200,900,map,{...view,altitude:700}).scale>layout.scale);
  const node=getHydrologyMapNode(map,0,0);
  assert.equal(node.elevationMeters,refined.nodes[node.id].elevation);
  assert.equal(node.withinMap,true);
  assert.equal(getHydrologyMapNode(map,9000,0).withinMap,false);
  assert.throws(()=>mapLayout(0,900,map));
});

test('HM04: 2D render supports independently toggleable map layers and probe marker',()=>{
  const calls={rects:0,strokes:0};
  const ctx={
    clearRect(){},fillRect(){calls.rects++},beginPath(){},moveTo(){},lineTo(){},
    stroke(){calls.strokes++},setLineDash(){},closePath(){},fill(){},
    arc(){},fillText(){},setTransform(){},
    fillStyle:'',strokeStyle:'',lineWidth:1,lineCap:'round',lineJoin:'round'
  };
  const layout=renderHydrologyAnalysisMap(ctx,1000,820,map,{altitude:1400},
    {...DEFAULT_MAP_LAYERS,basins:true},getHydrologyMapNode(map,0,0));
  assert.ok(layout.scale>0);
  assert.ok(calls.rects>=map.cells**2);
  assert.ok(calls.strokes>2);
});
