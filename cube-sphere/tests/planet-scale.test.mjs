import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPlanetProfile, ACTIVE_HOME_PLANET, LEGACY_HOME_PLANET,
  EARTH_SIZE_REFERENCE, GRAVITATIONAL_CONSTANT,
  EARTH_REFERENCE_RADIUS_METERS
} from '../planet-scale.mjs';

test('legacy profile preserves physical scale and gameplay gravity exactly', () => {
  const p = ACTIVE_HOME_PLANET;
  assert.strictEqual(p, LEGACY_HOME_PLANET);
  assert.equal(p.radiusMeters, 2 * 16384 / Math.PI);
  assert.equal(p.nominalFaceSideMeters, 16384);
  assert.equal(p.surfaceGravityMps2, 9.81);
  assert.equal(p.massKg, null);
  assert.equal(p.gravitySource, 'gameplay-constant');
  assert.ok(Object.isFrozen(p));
});

test('Earth-size is defined but not enabled in the current world', () => {
  assert.equal(EARTH_SIZE_REFERENCE.radiusMeters, EARTH_REFERENCE_RADIUS_METERS);
  assert.notStrictEqual(ACTIVE_HOME_PLANET, EARTH_SIZE_REFERENCE);
  assert.equal(EARTH_SIZE_REFERENCE.gravitySource, 'mass-derived');
  assert.ok(Math.abs(EARTH_SIZE_REFERENCE.surfaceGravityMps2 - 9.82) < 0.03);
});

test('planet profiles accept independent radius, mass, rotation and tilt', () => {
  const marsLike = createPlanetProfile({
    id: 'mars-test', radiusMeters: 3390000, massKg: 6.4171e23,
    rotationPeriodSeconds: 88642.7, axialTiltDegrees: 25.19
  });
  assert.equal(marsLike.nominalFaceSideMeters, Math.PI * marsLike.radiusMeters / 2);
  assert.equal(marsLike.surfaceGravityMps2,
    GRAVITATIONAL_CONSTANT * marsLike.massKg / marsLike.radiusMeters ** 2);
  assert.equal(marsLike.axialTiltDegrees, 25.19);
  assert.equal(marsLike.rotationPeriodSeconds, 88642.7);
  assert.notEqual(marsLike.nominalFaceSideMeters, ACTIVE_HOME_PLANET.nominalFaceSideMeters);
});

test('invalid profiles cannot silently change geometric or physical scale', () => {
  const base = {id: 'invalid', radiusMeters: 1000, surfaceGravityMps2: 2};
  for (const invalid of [
    {...base, radiusMeters: -1},
    {...base, radiusMeters: Infinity},
    {...base, id: ''},
    {...base, nominalFaceSideMeters: 1000},
    {...base, massKg: 123},
    {...base, rotationPeriodSeconds: 0},
    {...base, axialTiltDegrees: 181},
    {...base, surfaceGravityMps2: 0}
  ]) assert.throws(() => createPlanetProfile(invalid));
  assert.throws(() => createPlanetProfile(null));
});
