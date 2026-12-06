import type { Waypoint } from './types';

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function toRadians(deg: number): number {
  return deg * DEG_TO_RAD;
}

export function toDegrees(rad: number): number {
  return rad * RAD_TO_DEG;
}

/**
 * Computes the great-circle distance in kilometers between two lat/lon waypoints.
 */
export function haversineKm(a: Waypoint, b: Waypoint): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLat = lat2 - lat1;
  const dLon = toRadians(b.lon - a.lon);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return EARTH_RADIUS_KM * c;
}

/**
 * Computes the initial forward azimuth (bearing) in degrees [0, 360) from a to b.
 */
export function bearingDeg(a: Waypoint, b: Waypoint): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLon = toRadians(b.lon - a.lon);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  const brng = toDegrees(Math.atan2(y, x));
  return (brng + 360) % 360;
}

/**
 * Computes the destination waypoint given an origin, initial bearing (deg), and distance (km).
 */
export function destinationPoint(
  origin: Waypoint,
  bearingDegVal: number,
  distanceKm: number,
): Waypoint {
  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = toRadians(bearingDegVal);
  const phi1 = toRadians(origin.lat);
  const lambda1 = toRadians(origin.lon);

  const sinPhi1 = Math.sin(phi1);
  const cosPhi1 = Math.cos(phi1);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const phi2 = Math.asin(
    Math.max(-1, Math.min(1, sinPhi1 * cosDelta + cosPhi1 * sinDelta * Math.cos(theta))),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * sinDelta * cosPhi1,
      cosDelta - sinPhi1 * Math.sin(phi2),
    );

  let lonDeg = toDegrees(lambda2);
  while (lonDeg > 180) lonDeg -= 360;
  while (lonDeg < -180) lonDeg += 360;

  return { lat: toDegrees(phi2), lon: lonDeg };
}

function latLonToCartesian(wp: Waypoint): [number, number, number] {
  const lat = toRadians(wp.lat);
  const lon = toRadians(wp.lon);
  const cosLat = Math.cos(lat);
  return [cosLat * Math.cos(lon), cosLat * Math.sin(lon), Math.sin(lat)];
}

function cartesianToLatLon(x: number, y: number, z: number): Waypoint {
  const hyp = Math.sqrt(x * x + y * y);
  return {
    lat: toDegrees(Math.atan2(z, hyp)),
    lon: toDegrees(Math.atan2(y, x)),
  };
}

export interface InterpolatedPoint {
  lat: number;
  lon: number;
  bearingDeg: number;
}

/**
 * Spherical linear interpolation (slerp) along a Great Circle arc from a to b at t in [0, 1].
 * Also returns the instantaneous forward bearing at t.
 */
export function slerpGreatCircle(
  a: Waypoint,
  b: Waypoint,
  t: number,
): InterpolatedPoint {
  const clamped = Math.min(1, Math.max(0, t));
  const [x1, y1, z1] = latLonToCartesian(a);
  const [x2, y2, z2] = latLonToCartesian(b);

  const dot = Math.min(1, Math.max(-1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);

  if (omega < 1e-6) {
    return {
      lat: a.lat,
      lon: a.lon,
      bearingDeg: bearingDeg(a, b),
    };
  }

  const sinOmega = Math.sin(omega);
  const w1 = Math.sin((1 - clamped) * omega) / sinOmega;
  const w2 = Math.sin(clamped * omega) / sinOmega;

  const pos = cartesianToLatLon(
    w1 * x1 + w2 * x2,
    w1 * y1 + w2 * y2,
    w1 * z1 + w2 * z2,
  );

  // Compute instantaneous bearing via a small forward step (or backward at t=1)
  const eps = 1e-4;
  let brng: number;
  if (clamped < 1 - eps) {
    const tNext = clamped + eps;
    const n1 = Math.sin((1 - tNext) * omega) / sinOmega;
    const n2 = Math.sin(tNext * omega) / sinOmega;
    const nextPos = cartesianToLatLon(
      n1 * x1 + n2 * x2,
      n1 * y1 + n2 * y2,
      n1 * z1 + n2 * z2,
    );
    brng = bearingDeg(pos, nextPos);
  } else {
    const tPrev = clamped - eps;
    const p1 = Math.sin((1 - tPrev) * omega) / sinOmega;
    const p2 = Math.sin(tPrev * omega) / sinOmega;
    const prevPos = cartesianToLatLon(
      p1 * x1 + p2 * x2,
      p1 * y1 + p2 * y2,
      p1 * z1 + p2 * z2,
    );
    brng = bearingDeg(prevPos, pos);
  }

  return { lat: pos.lat, lon: pos.lon, bearingDeg: brng };
}

/**
 * Generates an array of waypoints along a Great Circle arc for canvas rendering.
 */
export function sampleGreatCircle(
  a: Waypoint,
  b: Waypoint,
  segments = 64,
): Waypoint[] {
  const count = Math.max(2, segments);
  const points: Waypoint[] = [];
  for (let i = 0; i <= count; i++) {
    const { lat, lon } = slerpGreatCircle(a, b, i / count);
    points.push({ lat, lon });
  }
  return points;
}

/**
 * Computes cumulative distances (in km) at each vertex of a polyline.
 */
export function computeCumulativeDistances(waypoints: Waypoint[]): number[] {
  if (waypoints.length === 0) return [];
  const cumulative = [0];
  for (let i = 1; i < waypoints.length; i++) {
    cumulative.push(cumulative[i - 1] + haversineKm(waypoints[i - 1], waypoints[i]));
  }
  return cumulative;
}

/**
 * Interpolates a position and heading along a multi-point polyline at t in [0, 1].
 */
export function interpolatePolyline(
  waypoints: Waypoint[],
  t: number,
  cumulativeDistances?: number[],
): InterpolatedPoint & { distanceKm: number } {
  if (waypoints.length === 0) {
    return { lat: 0, lon: 0, bearingDeg: 0, distanceKm: 0 };
  }
  if (waypoints.length === 1) {
    return { lat: waypoints[0].lat, lon: waypoints[0].lon, bearingDeg: 0, distanceKm: 0 };
  }

  const clamped = Math.min(1, Math.max(0, t));
  const cum = cumulativeDistances ?? computeCumulativeDistances(waypoints);
  const totalDistance = cum[cum.length - 1];
  const targetDistance = clamped * totalDistance;

  if (totalDistance === 0) {
    return {
      lat: waypoints[0].lat,
      lon: waypoints[0].lon,
      bearingDeg: 0,
      distanceKm: 0,
    };
  }

  for (let i = 1; i < cum.length; i++) {
    if (targetDistance <= cum[i] || i === cum.length - 1) {
      const segStart = cum[i - 1];
      const segLen = cum[i] - segStart;
      const localT = segLen > 0 ? (targetDistance - segStart) / segLen : 0;
      const a = waypoints[i - 1];
      const b = waypoints[i];

      return {
        lat: a.lat + (b.lat - a.lat) * localT,
        lon: a.lon + (b.lon - a.lon) * localT,
        bearingDeg: bearingDeg(a, b),
        distanceKm: targetDistance,
      };
    }
  }

  const last = waypoints[waypoints.length - 1];
  const prev = waypoints[waypoints.length - 2];
  return {
    lat: last.lat,
    lon: last.lon,
    bearingDeg: bearingDeg(prev, last),
    distanceKm: totalDistance,
  };
}

export interface OrbitalPoint {
  x: number;
  y: number;
  r: number;
  angleRad: number;
  /** Normalized orbital speed factor in [0, 1] for telemetry display */
  velocityNorm: number;
}

/**
 * Computes a point along a Hohmann transfer ellipse between circular orbit radii r1 and r2.
 * At t=0: departure at (r1, 0). At t=1: intercept at (-r2, 0) (true anomaly sweeps 0 -> pi).
 */
export function hohmannTransferPoint(
  r1: number,
  r2: number,
  t: number,
): OrbitalPoint {
  const clamped = Math.min(1, Math.max(0, t));
  const a = (r1 + r2) / 2;
  const e = Math.abs(r2 - r1) / (r1 + r2);
  const theta = clamped * Math.PI;

  // When transferring outward (r2 >= r1), periapsis is at theta = 0 (r = r1).
  // When transferring inward (r2 < r1), apoapsis is at theta = 0 (r = r1).
  const signedE = r2 >= r1 ? e : -e;
  const r = (a * (1 - e * e)) / (1 + signedE * Math.cos(theta));

  // Vis-viva relative speed normalized against periapsis speed
  const vSq = 2 / r - 1 / a;
  const rPeri = Math.min(r1, r2);
  const vPeriSq = 2 / rPeri - 1 / a;
  const velocityNorm = vPeriSq > 0 ? Math.sqrt(Math.max(0, vSq) / vPeriSq) : 1;

  return {
    x: r * Math.cos(theta),
    y: r * Math.sin(theta),
    r,
    angleRad: theta,
    velocityNorm,
  };
}

/**
 * Computes the subsolar latitude (declination) and longitude for a given UTC Date.
 * Used to render an offline solar day/night terminator on the Earth canvas.
 */
export function getSubsolarPoint(date: Date): Waypoint {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = (date.getTime() - startOfYear) / 86_400_000;
  // Approximate solar declination in degrees
  const declDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));

  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;
  // At 12:00 UTC the sun is roughly over 0 deg longitude; moves westward 15 deg/hour
  let lon = (12 - utcHours) * 15;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;

  return { lat: declDeg, lon };
}
