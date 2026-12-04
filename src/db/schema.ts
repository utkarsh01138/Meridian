import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveSessionRecord,
  FocusSession,
  PassportStamp,
  TagConfig,
  UnlockedItem,
  Voyage,
} from '../engine/types';

export class MeridianDB extends Dexie {
  sessions!: EntityTable<FocusSession, 'id'>;
  activeSession!: EntityTable<ActiveSessionRecord, 'id'>;
  voyages!: EntityTable<Voyage, 'id'>;
  tags!: EntityTable<TagConfig, 'id'>;
  stamps!: EntityTable<PassportStamp, 'id'>;
  unlocked!: EntityTable<UnlockedItem, 'id'>;

  constructor(name = 'meridian_db') {
    super(name);
    this.version(1).stores({
      sessions: 'id, voyageId, mode, routeId, tag, startTimestamp, status',
      activeSession: 'id',
      voyages: 'id, mode, routeId, status',
      tags: 'id, name',
      stamps: 'id, locationCode, mode, firstVisitedAt',
      unlocked: 'id, type, unlockedAt',
    });
  }
}

export const db = new MeridianDB();
