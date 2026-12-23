import type { TagUses } from '@/domain/tagChips';

import type { SqlDatabase } from './tx';

/** Every Tag in the notebook with the number of Bullets that use it, in no given order. */
export async function listTagUses(db: SqlDatabase): Promise<TagUses[]> {
  return db.getAllAsync<TagUses>('SELECT tag, COUNT(*) AS uses FROM bullet_tag GROUP BY tag', []);
}
