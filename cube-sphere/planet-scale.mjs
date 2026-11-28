/* AFTERFALL A.3.9.1.3.4.1 — planet-scale configuration.
 * Pure math and metadata: no Three.js, geography, shader, or save dependencies.
 * This revision does NOT activate the Earth-sized planet.
 */
export const PLANET_SCALE_REV = 'A.3.9.1.3.4.1';
export const GRAVITATIONAL_CONSTANT = 6.67430e-11; // SI: m³ / (kg · s²)
export const EARTH_REFERENCE_RADIUS_METERS = 6371000;

function finitePositive(value, name) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(name + ' must be finite and positive');
  return value;
}

/**
 * Builds an immutable planetary specification in SI units.
 * massKg=null explicitly means gravity is a gameplay parameter; do not
 * infer a fictitious planetary mass from that acceleration.
 * A physical mass, when supplied, determines surface gravity by GM/R².
 */
export function createPlanetProfile(input) {
  if (!input || typeof input !== 'object') throw new TypeError('Planet specification required');
  const {id, radiusMeters, massKg = null, surfaceGravityMps2 = null,
    nominalFaceSideMeters = null, rotationPeriodSeconds = 86164.0905,
    axialTiltDegrees = 23.44, classification = 'terrestrial'} = input;
  if (typeof id !== 'string' || !id.trim()) throw new RangeError('Planet id required');
  if (typeof classification !== 'string' || !classification.trim()) throw new RangeError('Planet classification required');
  const radius = finitePositive(radiusMeters, 'radiusMeters');
  const faceArc = Math.PI * radius / 2;
  const nominalFace = nominalFaceSideMeters === null ? faceArc :
    finitePositive(nominalFaceSideMeters, 'nominalFaceSideMeters');
  // In this radial cube projection, the centerline of a face is a quarter circle.
  if (Math.abs(nominalFace - faceArc) / faceArc > 1e-12) {
    throw new RangeError('nominalFaceSideMeters must equal π·radiusMeters/2');
  }
  const mass = massKg === null ? null : finitePositive(massKg, 'massKg');
  if (mass !== null && surfaceGravityMps2 !== null) {
    throw new RangeError('Set massKg OR surfaceGravityMps2, not both');
  }
  const gravity = mass !== null ? GRAVITATIONAL_CONSTANT * mass / (radius * radius) :
    finitePositive(surfaceGravityMps2, 'surfaceGravityMps2');
  finitePositive(gravity, 'computed surface gravity');
  finitePositive(rotationPeriodSeconds, 'rotationPeriodSeconds');
  if (!Number.isFinite(axialTiltDegrees) || axialTiltDegrees < 0 || axialTiltDegrees > 180) {
    throw new RangeError('axialTiltDegrees must be in [0, 180]');
  }
  return Object.freeze({
    id, classification, radiusMeters: radius, nominalFaceSideMeters: nominalFace,
    diameterMeters: 2 * radius, equatorialCircumferenceMeters: 2 * Math.PI * radius,
    surfaceAreaM2: 4 * Math.PI * radius * radius,
    massKg: mass, surfaceGravityMps2: gravity,
    gravitySource: mass === null ? 'gameplay-constant' : 'mass-derived',
    rotationPeriodSeconds, axialTiltDegrees
  });
}

// Preserve the original physical 16,384 m face arc, 10,430.378 m radius,
// gameplay gravity, and all seed-dependent procedural generation unchanged.
export const LEGACY_HOME_PLANET = createPlanetProfile({
  id: 'afterfall-home-legacy', classification: 'terrestrial-prototype',
  radiusMeters: 2 * 16384 / Math.PI, nominalFaceSideMeters: 16384,
  surfaceGravityMps2: 9.81
});

// Reference profile ONLY. Not selectable in the live game in A.3.9.1.3.4.1.
// Full-size terrain, climate, geodesy, rendering and saves require later gates.
export const EARTH_SIZE_REFERENCE = createPlanetProfile({
  id: 'afterfall-home-earth-reference', classification: 'terrestrial',
  radiusMeters: EARTH_REFERENCE_RADIUS_METERS, massKg: 5.9722e24
});

// Single active source of planet scale for the current Cube-Sphere world.
export const ACTIVE_HOME_PLANET = LEGACY_HOME_PLANET;
