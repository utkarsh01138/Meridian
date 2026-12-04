import type { TransportMode } from '../engine/types';
import { FLIGHT_MODE } from './flight';
import { SPACE_MODE } from './space';
import type { ModeConfig } from './types';

export const PHASE1_MODES: Partial<Record<TransportMode, ModeConfig>> = {
  flight: FLIGHT_MODE,
  space: SPACE_MODE,
};

export function getRankForHours(config: ModeConfig, hours: number): string {
  let current = config.ranks[0]?.title ?? 'Novice';
  for (const rank of config.ranks) {
    if (hours >= rank.minHours) {
      current = rank.title;
    }
  }
  return current;
}
