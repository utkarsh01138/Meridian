import type { ModeConfig } from './types';

export const TRAIN_MODE: ModeConfig = {
  mode: 'train',
  label: 'Train',
  breakLabel: 'Station Stop',
  ritualLabel: 'Punch Paper Ticket',
  geometryType: 'polyline',
  defaultDurationMin: 60,
  defaultVehicleId: 'default_train',
  accentColor: 'var(--mode-train)',
  ranks: [
    { title: 'Commuter', minHours: 0 },
    { title: 'Conductor', minHours: 8 },
    { title: 'Engineer', minHours: 30 },
    { title: 'Rail Baron', minHours: 100 },
  ],
};
