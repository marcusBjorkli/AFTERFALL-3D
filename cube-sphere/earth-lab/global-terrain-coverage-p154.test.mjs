import test from 'node:test';
import assert from 'node:assert/strict';
import {auditGlobalTerrainCoverage,TERRAIN_COVERAGE_REV}
 from './global-terrain-coverage-p154.mjs';
test('TC154-01: measured equal-area planet land coverage outside mountain provinces',()=>{
 const s=auditGlobalTerrainCoverage(2700);
 assert.equal(s.revision,TERRAIN_COVERAGE_REV);
 assert.equal(s.seed,206414);assert.equal(s.radiusMeters,6371000);
 assert.ok(s.landSamples>750);
 assert.ok(s.nonMountainLandSamples>600);
 assert.ok(s.geologicalLandCoverageFraction>.90);
 assert.ok(s.strongRegionalReliefFraction>.55);
 assert.ok(s.geologicalElevationSpreadP10P90Meters>250);
 assert.ok(s.northCoverageFraction>.80);
 assert.ok(s.southCoverageFraction>.80);
 assert.equal(s.globalHydrologicalErosionApplied,false);
 assert.equal(s.physicalTerrainAndCollisionSameSource,true);
 console.log('P1.5.4 TERRAIN COVERAGE',JSON.stringify({
   land:s.landSamples,nonMountain:s.nonMountainLandSamples,
   coveragePct:100*s.geologicalLandCoverageFraction,
   strongReliefPct:100*s.strongRegionalReliefFraction,
   nonMountainElevationSpread:s.geologicalElevationSpreadP10P90Meters,
   highlandShare:s.highlandShare
 }));
});
test('TC154-02: deterministic global sampling and numerical guardrails',()=>{
 const a=auditGlobalTerrainCoverage(1080),b=auditGlobalTerrainCoverage(1080);
 assert.deepEqual(a,b);
 assert.throws(()=>auditGlobalTerrainCoverage(21),RangeError);
 assert.throws(()=>auditGlobalTerrainCoverage(20001),RangeError);
});
