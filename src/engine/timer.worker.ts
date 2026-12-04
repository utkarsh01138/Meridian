import type { ActiveSessionRecord } from './types';
import { getElapsedMs, getProgress } from './stateMachine';

export type TimerWorkerCommand =
  | { type: 'START'; record: ActiveSessionRecord; timeScale?: number }
  | { type: 'UPDATE_RECORD'; record: ActiveSessionRecord }
  | { type: 'SET_TIME_SCALE'; timeScale: number }
  | { type: 'STOP' };

export type TimerWorkerEvent =
  | {
      type: 'TICK';
      nowMs: number;
      elapsedMs: number;
      remainingMs: number;
      progress: number;
    }
  | { type: 'ARRIVED'; nowMs: number; elapsedMs: number };

let currentRecord: ActiveSessionRecord | null = null;
let timeScale = 1;
let intervalId: ReturnType<typeof setInterval> | null = null;

function clearTickLoop(): void {
  if (intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

function tick(): void {
  if (!currentRecord || currentRecord.state !== 'IN_TRANSIT') return;

  const nowMs = Date.now();
  const elapsedMs = getElapsedMs(currentRecord, nowMs, timeScale);
  const progress = getProgress(currentRecord, nowMs, timeScale);
  const remainingMs = Math.max(0, currentRecord.targetDurationMs - elapsedMs);

  const tickMsg: TimerWorkerEvent = {
    type: 'TICK',
    nowMs,
    elapsedMs,
    remainingMs,
    progress,
  };
  self.postMessage(tickMsg);

  if (progress >= 1) {
    clearTickLoop();
    const arrivedMsg: TimerWorkerEvent = {
      type: 'ARRIVED',
      nowMs,
      elapsedMs,
    };
    self.postMessage(arrivedMsg);
  }
}

self.onmessage = (event: MessageEvent<TimerWorkerCommand>) => {
  const msg = event.data;

  switch (msg.type) {
    case 'START':
      currentRecord = msg.record;
      if (msg.timeScale !== undefined) {
        timeScale = Math.max(1, msg.timeScale);
      }
      clearTickLoop();
      tick();
      intervalId = setInterval(tick, 500);
      break;

    case 'UPDATE_RECORD':
      currentRecord = msg.record;
      tick();
      break;

    case 'SET_TIME_SCALE':
      timeScale = Math.max(1, msg.timeScale);
      tick();
      break;

    case 'STOP':
      clearTickLoop();
      currentRecord = null;
      break;
  }
};
