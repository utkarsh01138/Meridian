import { describe, expect, it } from 'vitest';
import {
  arriveSession,
  beginTransit,
  createSessionRecord,
  getElapsedMs,
  getProgress,
  pauseSession,
  resolveAbortStatus,
  resumeSession,
  startLayover,
} from '../stateMachine';
import { evaluateRecovery } from '../recovery';
import { exportSessionsToCsv, createJsonBackup } from '../../db/export';
import { parseMeridianBackup } from '../../db/import';

describe('stateMachine & recovery', () => {
  it('transitions through BOARDING -> IN_TRANSIT -> PAUSED -> IN_TRANSIT -> ARRIVED -> LAYOVER', () => {
    const t0 = 1_000_000;
    let rec = createSessionRecord({
      id: 'sess-1',
      mode: 'flight',
      vehicleId: 'default_flight',
      routeId: 'del-bom',
      tag: 'Coding',
      targetDurationMs: 60_000,
      nowMs: t0,
    });
    expect(rec.state).toBe('BOARDING');
    expect(getElapsedMs(rec, t0 + 5000)).toBe(0);

    rec = beginTransit(rec, t0 + 2000);
    expect(rec.state).toBe('IN_TRANSIT');
    expect(getElapsedMs(rec, t0 + 32_000)).toBe(30_000);
    expect(getProgress(rec, t0 + 32_000)).toBeCloseTo(0.5, 5);

    rec = pauseSession(rec, t0 + 32_000);
    expect(rec.state).toBe('PAUSED');
    expect(rec.interruptionCount).toBe(1);
    // Elapsed freezes while paused
    expect(getElapsedMs(rec, t0 + 50_000)).toBe(30_000);

    rec = resumeSession(rec, t0 + 50_000);
    expect(rec.state).toBe('IN_TRANSIT');
    expect(rec.totalPausedMs).toBe(18_000);
    // 30s later, total focus elapsed should be 60s -> progress = 1
    expect(getProgress(rec, t0 + 80_000)).toBeCloseTo(1, 5);

    rec = arriveSession(rec);
    expect(rec.state).toBe('ARRIVED');

    rec = startLayover(rec);
    expect(rec.state).toBe('LAYOVER');
  });

  it('supports dev timeScale acceleration', () => {
    const rec = createSessionRecord({
      id: 'sess-fast',
      mode: 'space',
      vehicleId: 'default_space',
      routeId: 'earth-mars',
      tag: 'Research',
      targetDurationMs: 3_600_000, // 60 min
      nowMs: 1000,
      skipBoarding: true,
    });

    // At 60x speed, 60 real seconds = 60 focus minutes
    expect(getProgress(rec, 61_000, 60)).toBeCloseTo(1, 5);
  });

  it('applies anti-frustration partial abort threshold', () => {
    // >= 10 min qualifies as diverted even on a 60-min session
    expect(resolveAbortStatus(10 * 60_000, 60 * 60_000)).toBe('diverted');
    // >= 25% qualifies as diverted even if under 10 min
    expect(resolveAbortStatus(5 * 60_000, 20 * 60_000)).toBe('diverted');
    // Under both thresholds is aborted
    expect(resolveAbortStatus(4 * 60_000, 60 * 60_000)).toBe('aborted');
  });

  it('evaluates crash/sleep recovery accurately', () => {
    const rec = createSessionRecord({
      id: 'sess-rec',
      mode: 'flight',
      vehicleId: 'default_flight',
      routeId: 'jfk-lhr',
      tag: 'Study',
      targetDurationMs: 60_000,
      nowMs: 10_000,
      skipBoarding: true,
    });

    const mid = evaluateRecovery(rec, 40_000);
    expect(mid.kind).toBe('resume_transit');
    if (mid.kind === 'resume_transit') {
      expect(mid.progress).toBeCloseTo(0.5, 5);
    }

    const done = evaluateRecovery(rec, 100_000);
    expect(done.kind).toBe('arrived_offline');

    const paused = pauseSession(rec, 40_000);
    const pausedOutcome = evaluateRecovery(paused, 120_000);
    expect(pausedOutcome.kind).toBe('resume_paused');
  });

  it('exports analytics-ready UTC ISO-8601 CSV', () => {
    const routes = new Map([
      [
        'del-bom',
        {
          id: 'del-bom',
          mode: 'flight' as const,
          name: 'DEL -> BOM',
          origin: 'DEL',
          destination: 'BOM',
          distanceKm: 1148,
          geometryType: 'great_circle' as const,
          waypoints: [],
          suggestedDurationMin: 50,
        },
      ],
    ]);

    const csv = exportSessionsToCsv(
      [
        {
          id: 's1',
          mode: 'flight',
          vehicleId: 'default_flight',
          routeId: 'del-bom',
          tag: 'Coding',
          startTimestamp: Date.UTC(2026, 11, 4, 9, 0, 0),
          endTimestamp: Date.UTC(2026, 11, 4, 9, 50, 0),
          targetDurationMs: 50 * 60_000,
          actualDurationMs: 50 * 60_000,
          distanceCoveredKm: 1148,
          interruptionCount: 0,
          status: 'arrived',
          notes: 'Clean flight, no pauses',
        },
      ],
      routes,
    );

    const lines = csv.split('\n');
    expect(lines[0]).toBe(
      'session_id,voyage_id,mode,route_id,origin,destination,tag,start_iso,end_iso,target_min,actual_min,distance_km,status,notes',
    );
    expect(lines[1]).toContain('2026-12-04T09:00:00.000Z');
    expect(lines[1]).toContain('"Clean flight, no pauses"');
  });

  it('round-trips JSON backup export and parse', () => {
    const json = createJsonBackup({
      sessions: [],
      voyages: [],
      tags: [],
      stamps: [
        {
          id: 'stamp_HND',
          locationCode: 'HND',
          locationName: 'Tokyo',
          mode: 'flight',
          firstVisitedAt: 1000,
          visitCount: 2,
        },
      ],
      unlocked: [],
    });
    const parsed = parseMeridianBackup(json);
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.stamps).toHaveLength(1);
    expect(parsed.stamps[0].locationCode).toBe('HND');
    expect(() => parseMeridianBackup('{"schemaVersion":99}')).toThrow();
  });
});
