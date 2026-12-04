import airportsRaw from '../../data/routes/airports.json';
import curatedFlightsRaw from '../../data/routes/flights.json';
import spaceMissionsRaw from '../../data/routes/space.json';
import { haversineKm } from '../engine/pathMath';
import type { Route } from '../engine/types';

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

export function getRandomFlightRoute(): Route {
  const curated = getCuratedFlightRoutes();
  const idx = Math.floor(Math.random() * curated.length);
  return curated[idx];
}

export function getSpaceMissions(): SpaceMission[] {
  return (spaceMissionsRaw as Omit<SpaceMission, 'waypoints'>[]).map((m) => ({
    ...m,
    waypoints: [],
  }));
}
