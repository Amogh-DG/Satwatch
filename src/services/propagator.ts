import * as satellite from 'satellite.js';
import { Satellite, PropagatedPosition } from '../types/satellite';

export const EARTH_RADIUS_UNITS = 10.0;
export const REAL_EARTH_RADIUS_KM = 6371.0;

const UNAVAILABLE: PropagatedPosition = {
  latitude: null,
  longitude: null,
  altitudeKm: null,
  velocityKmS: null,
  orbitType: '—',
  worldPosition: null
};

// Cache the parsed satrec of each satellite's current TLE to avoid reparsing 60 times a second
const satrecCache = new Map<string, { tle: string; satrec: satellite.SatRec | null }>();

export function getSatRec(sat: Satellite): satellite.SatRec | null {
  const tle = `${sat.tleLine1}\n${sat.tleLine2}`;
  const cached = satrecCache.get(sat.id);
  if (cached && cached.tle === tle) return cached.satrec;

  let satrec: satellite.SatRec | null = null;
  if (sat.tleLine1 && sat.tleLine2) {
    try {
      satrec = satellite.twoline2satrec(sat.tleLine1.trim(), sat.tleLine2.trim());
    } catch (err) {
      console.warn(`Failed to parse TLE for ${sat.name}:`, err);
    }
  }
  satrecCache.set(sat.id, { tle, satrec });
  return satrec;
}

/** Orbital period from the TLE mean motion, or null if there is no usable TLE. */
export function getOrbitalPeriodMinutes(sat: Satellite): number | null {
  const satrec = getSatRec(sat);
  const period = satrec ? (2 * Math.PI) / satrec.no : NaN;
  return isFinite(period) ? period : null;
}

export function latLonAltToWorld(
  latDeg: number,
  lonDeg: number,
  altKm: number
): { x: number; y: number; z: number } {
  // True scale: altitude is proportional to Earth's radius
  const r = EARTH_RADIUS_UNITS * (1 + altKm / REAL_EARTH_RADIUS_KM);

  const phi = (latDeg * Math.PI) / 180;
  const theta = (lonDeg * Math.PI) / 180;

  // Cartesian coordinates where Y is up (North Pole)
  const x = r * Math.cos(phi) * Math.sin(theta);
  const y = r * Math.sin(phi);
  const z = r * Math.cos(phi) * Math.cos(theta);

  return { x, y, z };
}

/**
 * Classifies the orbit by its shape and period. The current altitude is not enough:
 * an eccentric orbit such as Meridian's passes through the MEO and GEO altitude bands.
 */
export function determineOrbitType(satrec: satellite.SatRec): string {
  const periodMinutes = (2 * Math.PI) / satrec.no;
  if (!isFinite(periodMinutes)) return '—';
  if (satrec.ecco > 0.25) return 'HEO';
  if (periodMinutes < 128) return 'LEO'; // circular orbit below ~2000 km
  if (periodMinutes < 1400) return 'MEO';
  if (periodMinutes <= 1480) return 'GEO'; // ~one sidereal day
  return 'HEO';
}

export function propagateSatellite(sat: Satellite, date: Date = new Date()): PropagatedPosition {
  const satrec = getSatRec(sat);

  if (!satrec) {
    return UNAVAILABLE;
  }

  try {
    const positionAndVelocity = satellite.propagate(satrec, date);

    if (!positionAndVelocity || !positionAndVelocity.position || typeof positionAndVelocity.position === 'boolean') {
      return UNAVAILABLE;
    }

    const posEci = positionAndVelocity.position as satellite.EciVec3<number>;
    const velEci = positionAndVelocity.velocity as satellite.EciVec3<number> | undefined;

    const gmst = satellite.gstime(date);
    const geodetic = satellite.eciToGeodetic(posEci, gmst);

    const latDeg = satellite.degreesLat(geodetic.latitude);
    const lonDeg = satellite.degreesLong(geodetic.longitude);
    const altKm = geodetic.height;
    if (!isFinite(latDeg) || !isFinite(lonDeg) || !isFinite(altKm)) {
      return UNAVAILABLE;
    }

    let velocityKmS: number | null = null;
    if (velEci && typeof velEci.x === 'number') {
      velocityKmS = Math.sqrt(velEci.x ** 2 + velEci.y ** 2 + velEci.z ** 2);
    }

    const worldPos = latLonAltToWorld(latDeg, lonDeg, altKm);

    return {
      latitude: latDeg,
      longitude: lonDeg,
      altitudeKm: altKm,
      velocityKmS,
      orbitType: determineOrbitType(satrec),
      worldPosition: worldPos
    };
  } catch (err) {
    console.warn(`Propagation error for ${sat.name}:`, err);
    return UNAVAILABLE;
  }
}

/**
 * Generates historical trajectory points tracing the orbit path traveled.
 */
export function generateTrailingOrbit(
  sat: Satellite,
  currentDate: Date = new Date(),
  durationMinutes: number = 90,
  steps: number = 60
): Array<{ x: number; y: number; z: number }> {
  const points: Array<{ x: number; y: number; z: number }> = [];
  const satrec = getSatRec(sat);
  if (!satrec) return points;

  const currentMs = currentDate.getTime();
  const stepMs = (durationMinutes * 60 * 1000) / steps;

  for (let i = steps; i >= 0; i--) {
    const sampleDate = new Date(currentMs - i * stepMs);
    try {
      const posAndVel = satellite.propagate(satrec, sampleDate);
      if (posAndVel && posAndVel.position && typeof posAndVel.position !== 'boolean') {
        const posEci = posAndVel.position as satellite.EciVec3<number>;
        const gmst = satellite.gstime(sampleDate);
        const geodetic = satellite.eciToGeodetic(posEci, gmst);
        const lat = satellite.degreesLat(geodetic.latitude);
        const lon = satellite.degreesLong(geodetic.longitude);
        const alt = geodetic.height;
        if (isFinite(lat) && isFinite(lon) && isFinite(alt)) {
          points.push(latLonAltToWorld(lat, lon, alt));
        }
      }
    } catch {
      // Ignore individual point computation errors
    }
  }

  return points;
}

