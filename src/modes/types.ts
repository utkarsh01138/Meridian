import type { TransportMode } from '../engine/types';

export interface ModeRank {
  title: string;
  minHours: number;
}

export interface ModeConfig {
  mode: TransportMode;
  label: string;
  breakLabel: string;
  ritualLabel: string;
  geometryType: 'great_circle' | 'polyline' | 'orbital';
  defaultDurationMin: number;
  defaultVehicleId: string;
  accentColor: string;
  ranks: ModeRank[];
}
