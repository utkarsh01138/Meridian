import type {
  FocusSession,
  PassportStamp,
  Route,
  TagConfig,
  UnlockedItem,
  Voyage,
} from '../engine/types';

export interface MeridianBackup {
  schemaVersion: 1;
  exportedAtIso: string;
  sessions: FocusSession[];
  voyages: Voyage[];
  tags: TagConfig[];
  stamps: PassportStamp[];
  unlocked: UnlockedItem[];
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Exports FocusSession rows to analytics-ready UTC ISO-8601 CSV.
 * Schema: session_id,voyage_id,mode,route_id,origin,destination,tag,start_iso,end_iso,target_min,actual_min,distance_km,status,notes
 */
export function exportSessionsToCsv(
  sessions: FocusSession[],
  routesById: Map<string, Route>,
): string {
  const header = [
    'session_id',
    'voyage_id',
    'mode',
    'route_id',
    'origin',
    'destination',
    'tag',
    'start_iso',
    'end_iso',
    'target_min',
    'actual_min',
    'distance_km',
    'status',
    'notes',
  ].join(',');

  const rows = sessions.map((s) => {
    const route = routesById.get(s.routeId);
    const origin = route?.origin ?? '';
    const destination = route?.destination ?? '';
    const startIso = new Date(s.startTimestamp).toISOString();
    const endIso = new Date(s.endTimestamp).toISOString();
    const targetMin = (s.targetDurationMs / 60_000).toFixed(2);
    const actualMin = (s.actualDurationMs / 60_000).toFixed(2);
    const distanceKm = s.distanceCoveredKm.toFixed(2);

    return [
      escapeCsvCell(s.id),
      escapeCsvCell(s.voyageId ?? ''),
      escapeCsvCell(s.mode),
      escapeCsvCell(s.routeId),
      escapeCsvCell(origin),
      escapeCsvCell(destination),
      escapeCsvCell(s.tag),
      escapeCsvCell(startIso),
      escapeCsvCell(endIso),
      targetMin,
      actualMin,
      distanceKm,
      escapeCsvCell(s.status),
      escapeCsvCell(s.notes ?? ''),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

export function createJsonBackup(data: Omit<MeridianBackup, 'schemaVersion' | 'exportedAtIso'>): string {
  const backup: MeridianBackup = {
    schemaVersion: 1,
    exportedAtIso: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(backup, null, 2);
}
