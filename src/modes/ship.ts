import type { ModeConfig } from './types';

export const SHIP_MODE: ModeConfig = {
  mode: 'ship',
  label: 'Ship',
  breakLabel: 'Port Call',
  ritualLabel: 'Cast Off & Sound Foghorn',
  geometryType: 'polyline',
  defaultDurationMin: 90,
  defaultVehicleId: 'default_ship',
  accentColor: 'var(--mode-ship)',
  ranks: [
    { title: 'Deckhand', minHours: 0 },
    { title: 'Navigator', minHours: 10 },
    { title: 'First Mate', minHours: 35 },
    { title: 'Captain', minHours: 110 },
  ],
};
