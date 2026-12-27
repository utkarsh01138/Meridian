import type { MeridianBackup } from './export';
import { db } from './schema';

export interface ImportSummary {
  sessions: number;
  voyages: number;
  stamps: number;
}

export function parseMeridianBackup(raw: string): MeridianBackup {
  const parsed = JSON.parse(raw) as Partial<MeridianBackup>;
  if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== 1) {
    throw new Error('Invalid Meridian backup file (expected schemaVersion: 1).');
  }
  return {
    schemaVersion: 1,
    exportedAtIso: parsed.exportedAtIso ?? new Date().toISOString(),
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    voyages: Array.isArray(parsed.voyages) ? parsed.voyages : [],
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    stamps: Array.isArray(parsed.stamps) ? parsed.stamps : [],
    unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
  };
}

export async function restoreMeridianBackup(
  backup: MeridianBackup,
): Promise<ImportSummary> {
  await db.transaction(
    'rw',
    [db.sessions, db.voyages, db.tags, db.stamps, db.unlocked],
    async () => {
      if (backup.sessions.length > 0) await db.sessions.bulkPut(backup.sessions);
      if (backup.voyages.length > 0) await db.voyages.bulkPut(backup.voyages);
      if (backup.tags.length > 0) await db.tags.bulkPut(backup.tags);
      if (backup.stamps.length > 0) await db.stamps.bulkPut(backup.stamps);
      if (backup.unlocked.length > 0) await db.unlocked.bulkPut(backup.unlocked);
    },
  );

  return {
    sessions: backup.sessions.length,
    voyages: backup.voyages.length,
    stamps: backup.stamps.length,
  };
}
