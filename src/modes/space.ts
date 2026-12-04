import type { ModeConfig } from './types';

export const SPACE_MODE: ModeConfig = {
  mode: 'space',
  label: 'Space / Orbital',
  breakLabel: 'Orbit Hold',
  ritualLabel: 'Flip Launch Switches',
  geometryType: 'orbital',
  defaultDurationMin: 90,
  defaultVehicleId: 'default_space',
  accentColor: 'var(--mode-space)',
  ranks: [
    { title: 'Cadet', minHours: 0 },
    { title: 'Flight Engineer', minHours: 10 },
    { title: 'Mission Specialist', minHours: 40 },
    { title: 'Commander', minHours: 120 },
  ],
};
