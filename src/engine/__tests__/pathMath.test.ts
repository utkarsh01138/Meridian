import { describe, expect, it } from 'vitest';
import {
  bearingDeg,
  getSubsolarPoint,
  haversineKm,
  hohmannTransferPoint,
  interpolatePolyline,
  sampleGreatCircle,
  slerpGreatCircle,
} from '../pathMath';

describe('pathMath', () => {
  const DEL = { lat: 28.5562, lon: 77.1 };
  const BOM = { lat: 19.0896, lon: 72.8656 };
  const JFK = { lat: 40.6413, lon: -73.7781 };
  const LHR = { lat: 51.47, lon: -0.4543 };

  it('computes accurate Haversine distance', () => {
    const delBom = haversineKm(DEL, BOM);
    expect(delBom).toBeGreaterThan(1130);
    expect(delBom).toBeLessThan(1160);

    const jfkLhr = haversineKm(JFK, LHR);
    expect(jfkLhr).toBeGreaterThan(5500);
    expect(jfkLhr).toBeLessThan(5600);

    expect(haversineKm(DEL, DEL)).toBeCloseTo(0, 6);
  });

  it('computes forward bearing in [0, 360)', () => {
    const north = bearingDeg({ lat: 0, lon: 0 }, { lat: 10, lon: 0 });
    expect(north).toBeCloseTo(0, 3);

    const east = bearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: 10 });
    expect(east).toBeCloseTo(90, 3);

    const south = bearingDeg({ lat: 10, lon: 0 }, { lat: 0, lon: 0 });
    expect(south).toBeCloseTo(180, 3);

    const west = bearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: -10 });
    expect(west).toBeCloseTo(270, 3);
  });

  it('interpolates Great Circle arc via slerp and samples endpoints', () => {
    const start = slerpGreatCircle(JFK, LHR, 0);
    expect(start.lat).toBeCloseTo(JFK.lat, 3);
    expect(start.lon).toBeCloseTo(JFK.lon, 3);

    const end = slerpGreatCircle(JFK, LHR, 1);
    expect(end.lat).toBeCloseTo(LHR.lat, 3);
    expect(end.lon).toBeCloseTo(LHR.lon, 3);

    const mid = slerpGreatCircle(JFK, LHR, 0.5);
    // Great circle midpoint between JFK (40.6N) and LHR (51.5N) curves northward (~52N+)
    expect(mid.lat).toBeGreaterThan(50);
    expect(mid.bearingDeg).toBeGreaterThan(0);
    expect(mid.bearingDeg).toBeLessThan(180);

    const arc = sampleGreatCircle(JFK, LHR, 16);
    expect(arc).toHaveLength(17);
  });

  it('interpolates polylines across multiple segments', () => {
    const line = [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 10 },
      { lat: 0, lon: 20 },
    ];
    const mid = interpolatePolyline(line, 0.5);
    expect(mid.lat).toBeCloseTo(0, 5);
    expect(mid.lon).toBeCloseTo(10, 2);
    expect(mid.bearingDeg).toBeCloseTo(90, 2);

    const end = interpolatePolyline(line, 1);
    expect(end.lon).toBeCloseTo(20, 4);
  });

  it('computes Hohmann transfer ellipse from r1 to r2', () => {
    const r1 = 1.0;
    const r2 = 2.0;

    const dep = hohmannTransferPoint(r1, r2, 0);
    expect(dep.r).toBeCloseTo(r1, 5);
    expect(dep.x).toBeCloseTo(r1, 5);
    expect(dep.y).toBeCloseTo(0, 5);
    expect(dep.velocityNorm).toBeCloseTo(1, 5);

    const arr = hohmannTransferPoint(r1, r2, 1);
    expect(arr.r).toBeCloseTo(r2, 5);
    expect(arr.x).toBeCloseTo(-r2, 5);
    expect(arr.velocityNorm).toBeLessThan(1);
  });

  it('computes subsolar point within valid lat/lon bounds', () => {
    const p = getSubsolarPoint(new Date('2026-06-21T12:00:00Z'));
    expect(p.lat).toBeGreaterThan(20);
    expect(p.lat).toBeLessThanOrEqual(24);
    expect(Math.abs(p.lon)).toBeLessThan(5);
  });
});
