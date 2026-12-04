import type { ModeConfig } from './types';

export const FLIGHT_MODE: ModeConfig = {
  mode: 'flight',
  label: 'Flight',
  breakLabel: 'Layover',
  ritualLabel: 'Swipe Boarding Pass',
  geometryType: 'great_circle',
  defaultDurationMin: 50,
  defaultVehicleId: 'default_flight',
  accentColor: 'var(--mode-flight)',
  ranks: [
    { title: 'Student Pilot', minHours: 0 },
    { title: 'Private Pilot', minHours: 5 },
    { title: 'Commercial Pilot', minHours: 25 },
    { title: 'Captain', minHours: 100 },
  ],
};
