import { db } from '../db/schema';
import { getElapsedMs, getProgress } from './stateMachine';
import type { ActiveSessionRecord } from './types';

export type RecoveryOutcome =
  | { kind: 'none' }
  | { kind: 'resume_transit'; record: ActiveSessionRecord; progress: number }
  | { kind: 'resume_paused'; record: ActiveSessionRecord; progress: number }
  | { kind: 'arrived_offline'; record: ActiveSessionRecord; elapsedMs: number };

/**
 * Evaluates a persisted ActiveSessionRecord against the current wall-clock time.
 * Pure function so it can be unit-tested without IndexedDB.
 */
export function evaluateRecovery(
  record: ActiveSessionRecord | null | undefined,
  nowMs: number,
  timeScale = 1,
): RecoveryOutcome {
  if (!record) return { kind: 'none' };

  if (record.state === 'PAUSED') {
    const progress = getProgress(record, nowMs, timeScale);
    return { kind: 'resume_paused', record, progress };
  }

  if (record.state === 'IN_TRANSIT') {
    const elapsedMs = getElapsedMs(record, nowMs, timeScale);
    const progress = getProgress(record, nowMs, timeScale);
    if (progress >= 1) {
      return { kind: 'arrived_offline', record, elapsedMs };
    }
    return { kind: 'resume_transit', record, progress };
  }

  return { kind: 'none' };
}

export async function saveActiveSession(
  record: ActiveSessionRecord,
): Promise<void> {
  await db.activeSession.clear();
  await db.activeSession.put(record);
}

export async function loadActiveSession(): Promise<ActiveSessionRecord | undefined> {
  const all = await db.activeSession.toArray();
  return all[0];
}

export async function clearActiveSession(): Promise<void> {
  await db.activeSession.clear();
}
