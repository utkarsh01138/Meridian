import type { ModeConfig } from './types';

export const CAR_MODE: ModeConfig = {
  mode: 'car',
  label: 'Car',
  breakLabel: 'Pit Stop',
  ritualLabel: 'Turn Ignition & Shift to Drive',
  geometryType: 'polyline',
  defaultDurationMin: 35,
  defaultVehicleId: 'default_car',
  accentColor: 'var(--mode-car)',
  ranks: [
    { title: 'Learner', minHours: 0 },
    { title: 'Cruiser', minHours: 5 },
    { title: 'Grand Tourer', minHours: 20 },
    { title: 'Navigator', minHours: 80 },
  ],
};
