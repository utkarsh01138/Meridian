import type { ActiveSessionRecord, JourneyState, TransportMode } from './types';

export const MIN_DIVERTED_MS = 10 * 60 * 1000; // 10 minutes
export const MIN_DIVERTED_RATIO = 0.25; // 25% of target duration

export interface StartSessionParams {
  id: string;
  voyageId?: string;
  mode: TransportMode;
  vehicleId: string;
  routeId: string;
  tag: string;
  targetDurationMs: number;
  nowMs: number;
  skipBoarding?: boolean;
}

/**
 * Creates a new ActiveSessionRecord in BOARDING (or IN_TRANSIT if skipBoarding is true).
 */
export function createSessionRecord(params: StartSessionParams): ActiveSessionRecord {
  const state: JourneyState = params.skipBoarding ? 'IN_TRANSIT' : 'BOARDING';
  return {
    id: params.id,
    voyageId: params.voyageId,
    mode: params.mode,
    vehicleId: params.vehicleId,
    routeId: params.routeId,
    tag: params.tag,
    startTimestamp: params.nowMs,
    targetDurationMs: Math.max(1000, params.targetDurationMs),
    pausedAt: null,
    totalPausedMs: 0,
    interruptionCount: 0,
    state,
  };
}

/**
 * Transitions BOARDING -> IN_TRANSIT, resetting startTimestamp to departure time.
 */
export function beginTransit(
  record: ActiveSessionRecord,
  nowMs: number,
): ActiveSessionRecord {
  if (record.state !== 'BOARDING') {
    throw new Error(`Cannot begin transit from state ${record.state}`);
  }
  return {
    ...record,
    startTimestamp: nowMs,
    pausedAt: null,
    totalPausedMs: 0,
    state: 'IN_TRANSIT',
  };
}

/**
 * Transitions IN_TRANSIT -> PAUSED and increments interruptionCount.
 */
export function pauseSession(
  record: ActiveSessionRecord,
  nowMs: number,
): ActiveSessionRecord {
  if (record.state !== 'IN_TRANSIT') {
    throw new Error(`Cannot pause session from state ${record.state}`);
  }
  return {
    ...record,
    pausedAt: nowMs,
    interruptionCount: record.interruptionCount + 1,
    state: 'PAUSED',
  };
}

/**
 * Transitions PAUSED -> IN_TRANSIT and accumulates paused duration.
 */
export function resumeSession(
  record: ActiveSessionRecord,
  nowMs: number,
): ActiveSessionRecord {
  if (record.state !== 'PAUSED' || record.pausedAt === null) {
    throw new Error(`Cannot resume session from state ${record.state}`);
  }
  const pausedDelta = Math.max(0, nowMs - record.pausedAt);
  return {
    ...record,
    pausedAt: null,
    totalPausedMs: record.totalPausedMs + pausedDelta,
    state: 'IN_TRANSIT',
  };
}

/**
 * Computes elapsed focus milliseconds using wall-clock timestamps and optional dev timeScale.
 */
export function getElapsedMs(
  record: ActiveSessionRecord,
  nowMs: number,
  timeScale = 1,
): number {
  if (record.state === 'IDLE' || record.state === 'BOARDING') {
    return 0;
  }
  const effectiveNow =
    record.state === 'PAUSED' && record.pausedAt !== null ? record.pausedAt : nowMs;
  const rawElapsed = Math.max(
    0,
    effectiveNow - record.startTimestamp - record.totalPausedMs,
  );
  return rawElapsed * Math.max(1, timeScale);
}

/**
 * Computes normalized progress in [0, 1].
 */
export function getProgress(
  record: ActiveSessionRecord,
  nowMs: number,
  timeScale = 1,
): number {
  const elapsed = getElapsedMs(record, nowMs, timeScale);
  return Math.min(1, Math.max(0, elapsed / record.targetDurationMs));
}

/**
 * Transitions IN_TRANSIT -> ARRIVED.
 */
export function arriveSession(record: ActiveSessionRecord): ActiveSessionRecord {
  if (record.state !== 'IN_TRANSIT') {
    throw new Error(`Cannot arrive from state ${record.state}`);
  }
  return {
    ...record,
    state: 'ARRIVED',
  };
}

/**
 * Transitions ARRIVED -> LAYOVER.
 */
export function startLayover(record: ActiveSessionRecord): ActiveSessionRecord {
  if (record.state !== 'ARRIVED') {
    throw new Error(`Cannot start layover from state ${record.state}`);
  }
  return {
    ...record,
    state: 'LAYOVER',
  };
}

/**
 * Determines whether an early-ended session qualifies as 'diverted' (credits active Voyage)
 * or 'aborted' (credits totalFocusMs only).
 */
export function resolveAbortStatus(
  actualDurationMs: number,
  targetDurationMs: number,
): 'diverted' | 'aborted' {
  const meetsTime = actualDurationMs >= MIN_DIVERTED_MS;
  const meetsRatio =
    targetDurationMs > 0 && actualDurationMs / targetDurationMs >= MIN_DIVERTED_RATIO;
  return meetsTime || meetsRatio ? 'diverted' : 'aborted';
}
