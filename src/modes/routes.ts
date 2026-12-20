import airportsRaw from '../../data/routes/airports.json';
import carsRaw from '../../data/routes/cars.json';
import curatedFlightsRaw from '../../data/routes/flights.json';
import shipsRaw from '../../data/routes/ships.json';
import spaceMissionsRaw from '../../data/routes/space.json';
import trainsRaw from '../../data/routes/trains.json';
import { computeCumulativeDistances, haversineKm } from '../engine/pathMath';
import type { Route, TransportMode } from '../engine/types';

export interface Airport {
  iata: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
}

export type RouteBand = 'nearby' | 'domestic' | 'regional' | 'intercontinental';

export interface SpaceMission extends Route {
  band: RouteBand;
  r1: number;
  r2: number;
  bodyName: string;
  phases: string[];
}

interface CuratedFlightDef {
  id: string;
  name: string;
  origin: string;
  destination: string;
  suggestedDurationMin: number;
  band: RouteBand;
}

const airports: Airport[] = airportsRaw as Airport[];
const airportMap = new Map<string, Airport>(
  airports.map((a) => [a.iata, a]),
);

export function getAirports(): Airport[] {
  return airports;
}

export function getAirportByIata(iata: string): Airport | undefined {
  return airportMap.get(iata.toUpperCase());
}

/**
 * Builds a free-form A-to-B Flight Route from two IATA airport codes.
 */
export function buildFlightRoute(
  originIata: string,
  destIata: string,
  suggestedDurationMin = 50,
  id?: string,
): Route | null {
  const origin = getAirportByIata(originIata);
  const dest = getAirportByIata(destIata);
  if (!origin || !dest || origin.iata === dest.iata) return null;

  const wpA = { lat: origin.lat, lon: origin.lon, name: origin.city };
  const wpB = { lat: dest.lat, lon: dest.lon, name: dest.city };
  const distanceKm = Math.round(haversineKm(wpA, wpB));

  return {
    id: id ?? `flt-${origin.iata.toLowerCase()}-${dest.iata.toLowerCase()}`,
    mode: 'flight',
    name: `${origin.city} -> ${dest.city}`,
    origin: origin.iata,
    destination: dest.iata,
    distanceKm,
    geometryType: 'great_circle',
    waypoints: [wpA, wpB],
    suggestedDurationMin,
  };
}

export function getCuratedFlightRoutes(): (Route & { band: RouteBand })[] {
  const defs = curatedFlightsRaw as CuratedFlightDef[];
  const routes: (Route & { band: RouteBand })[] = [];
  for (const def of defs) {
    const built = buildFlightRoute(
      def.origin,
      def.destination,
      def.suggestedDurationMin,
      def.id,
    );
    if (built) {
      routes.push({ ...built, name: def.name, band: def.band });
    }
  }
  return routes;
}

export function computeFlightDurationMin(distanceKm: number): number {
  return Math.max(15, Math.round((distanceKm / 880) * 60 + 15));
}

export interface ReachableDestination {
  airport: Airport;
  distanceKm: number;
  durationMin: number;
  route: Route;
}

export function getReachableAirports(
  originIata: string,
  minMin: number,
  maxMin: number,
): ReachableDestination[] {
  const origin = getAirportByIata(originIata);
  if (!origin) return [];
  const wpA = { lat: origin.lat, lon: origin.lon, name: origin.city };
  const results: ReachableDestination[] = [];

  for (const apt of airports) {
    if (apt.iata === origin.iata) continue;
    const wpB = { lat: apt.lat, lon: apt.lon, name: apt.city };
    const distanceKm = Math.round(haversineKm(wpA, wpB));
    const durationMin = computeFlightDurationMin(distanceKm);
    if (durationMin >= minMin && durationMin <= maxMin) {
      results.push({
        airport: apt,
        distanceKm,
        durationMin,
        route: {
          id: `flt-${origin.iata.toLowerCase()}-${apt.iata.toLowerCase()}`,
          mode: 'flight',
          name: `${origin.city} -> ${apt.city}`,
          origin: origin.iata,
          destination: apt.iata,
          distanceKm,
          geometryType: 'great_circle',
          waypoints: [wpA, wpB],
          suggestedDurationMin: durationMin,
        },
      });
    }
  }

  results.sort((a, b) => a.durationMin - b.durationMin);
  return results;
}

export function searchAirports(
  query: string,
  excludeIata?: string,
  limit = 40,
): Airport[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const ex = excludeIata?.toUpperCase();
  const matches: Airport[] = [];
  for (const a of airports) {
    if (ex && a.iata === ex) continue;
    if (
      a.iata.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q)
    ) {
      matches.push(a);
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

export function getRandomFlightRoute(): Route {
  const curated = getCuratedFlightRoutes();
  const idx = Math.floor(Math.random() * curated.length);
  return curated[idx];
}

const MAJOR_HUBS = [
  'LHR',
  'CDG',
  'FRA',
  'IST',
  'DXB',
  'DEL',
  'BOM',
  'SIN',
  'HKG',
  'HND',
  'JFK',
  'SFO',
  'SYD',
  'GRU',
  'JNB',
];

function bandForDistance(km: number): RouteBand {
  if (km < 800) return 'nearby';
  if (km < 2200) return 'domestic';
  if (km < 4500) return 'regional';
  return 'intercontinental';
}

/**
 * Returns curated routes originating from `originIata`, supplemented by
 * outward routes to major global hubs so Curated always has rich options.
 */
export function getOutwardFlightRoutes(
  originIata: string,
): (Route & { band: RouteBand })[] {
  const code = originIata.toUpperCase();
  const curated = getCuratedFlightRoutes().filter((r) => r.origin === code);
  const seenDest = new Set(curated.map((r) => r.destination));
  const out: (Route & { band: RouteBand })[] = [...curated];

  for (const hub of MAJOR_HUBS) {
    if (hub === code || seenDest.has(hub)) continue;
    const built = buildFlightRoute(code, hub);
    if (built) {
      built.suggestedDurationMin = Math.max(
        20,
        Math.round((built.distanceKm / 880) * 60 + 15),
      );
      out.push({ ...built, band: bandForDistance(built.distanceKm) });
      seenDest.add(hub);
    }
  }
  return out;
}

export function getSpaceMissions(): SpaceMission[] {
  return (spaceMissionsRaw as Omit<SpaceMission, 'waypoints'>[]).map((m) => ({
    ...m,
    waypoints: [],
  }));
}

type RawPolylineRoute = Omit<Route, 'distanceKm'>;

function hydratePolylineRoutes(raw: RawPolylineRoute[]): Route[] {
  return raw.map((r) => {
    const cum = computeCumulativeDistances(r.waypoints);
    const totalKm = cum.length > 0 ? Math.round(cum[cum.length - 1]) : 0;
    return {
      ...r,
      distanceKm: totalKm,
    };
  });
}

const trainRoutes = hydratePolylineRoutes(trainsRaw as RawPolylineRoute[]);
const shipRoutes = hydratePolylineRoutes(shipsRaw as RawPolylineRoute[]);
const carRoutes = hydratePolylineRoutes(carsRaw as RawPolylineRoute[]);

export function getPolylineRoutes(
  mode: Extract<TransportMode, 'train' | 'ship' | 'car'>,
): Route[] {
  if (mode === 'train') return trainRoutes;
  if (mode === 'ship') return shipRoutes;
  return carRoutes;
}

export function getRouteById(id: string): Route | undefined {
  return (
    trainRoutes.find((r) => r.id === id) ??
    shipRoutes.find((r) => r.id === id) ??
    carRoutes.find((r) => r.id === id) ??
    getSpaceMissions().find((m) => m.id === id) ??
    getCuratedFlightRoutes().find((r) => r.id === id)
  );
}
