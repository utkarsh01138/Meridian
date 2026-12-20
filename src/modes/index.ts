import type { TransportMode } from '../engine/types';
import { CAR_MODE } from './car';
import { FLIGHT_MODE } from './flight';
import { SHIP_MODE } from './ship';
import { SPACE_MODE } from './space';
import { TRAIN_MODE } from './train';
import type { ModeConfig } from './types';

export const ALL_MODES: Record<TransportMode, ModeConfig> = {
  flight: FLIGHT_MODE,
  train: TRAIN_MODE,
  car: CAR_MODE,
  ship: SHIP_MODE,
  space: SPACE_MODE,
};

export const PHASE1_MODES = ALL_MODES;

export function getRankForHours(config: ModeConfig, hours: number): string {
  let current = config.ranks[0]?.title ?? 'Novice';
  for (const rank of config.ranks) {
    if (hours >= rank.minHours) {
      current = rank.title;
    }
  }
  return current;
}
