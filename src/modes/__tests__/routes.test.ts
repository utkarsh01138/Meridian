import { describe, expect, it } from 'vitest';
import {
  buildFlightRoute,
  getAirports,
  getCuratedFlightRoutes,
  getPolylineRoutes,
  getRouteById,
  getSpaceMissions,
} from '../routes';
import curatedFlightsRaw from '../../../data/routes/flights.json';

describe('Phase 1 datasets & route loader', () => {
  it('loads Public Domain IATA airports', () => {
    const airports = getAirports();
    expect(airports.length).toBeGreaterThan(300);
    const del = airports.find((a) => a.iata === 'DEL');
    expect(del).toBeDefined();
    expect(del?.country).toBe('IN');
  });

  it('resolves every curated flight route against airports.json', () => {
    const curated = getCuratedFlightRoutes();
    expect(curated.length).toBe(curatedFlightsRaw.length);
    for (const r of curated) {
      expect(r.distanceKm).toBeGreaterThan(100);
      expect(r.waypoints).toHaveLength(2);
    }
  });

  it('builds free-form A-to-B flight routes', () => {
    const route = buildFlightRoute('JFK', 'HND', 90);
    expect(route).not.toBeNull();
    expect(route?.origin).toBe('JFK');
    expect(route?.destination).toBe('HND');
    expect(route?.distanceKm).toBeGreaterThan(10_500);
    expect(buildFlightRoute('JFK', 'JFK')).toBeNull();
  });

  it('loads all 4 Space missions', () => {
    const missions = getSpaceMissions();
    expect(missions).toHaveLength(4);
    expect(missions.map((m) => m.id)).toEqual([
      'space-suborbital',
      'space-leo-iss',
      'space-lunar',
      'space-mars',
    ]);
  });

  it('loads and computes distances for Train, Ship, and Car polylines', () => {
    for (const mode of ['train', 'ship', 'car'] as const) {
      const routes = getPolylineRoutes(mode);
      expect(routes.length).toBeGreaterThanOrEqual(5);
      for (const r of routes) {
        expect(r.geometryType).toBe('polyline');
        expect(r.waypoints.length).toBeGreaterThanOrEqual(3);
        expect(r.distanceKm).toBeGreaterThan(20);
        expect(getRouteById(r.id)?.id).toBe(r.id);
      }
    }
  });
});
