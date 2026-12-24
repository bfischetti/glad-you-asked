import type { SqlDatabase } from '@/db/tx';

import { takeAutomaticSnapshot } from '../backups';
import { localBackupTarget } from '../localBackupTarget';
import { noteSaved } from '../noteSaved';

jest.mock('../backups', () => ({ takeAutomaticSnapshot: jest.fn() }));
jest.mock('../localBackupTarget', () => ({ localBackupTarget: {} }));

it('starts a backup on this phone and waits for nothing', () => {
  jest.mocked(takeAutomaticSnapshot).mockReturnValue(new Promise(() => {}));
  const db = {} as SqlDatabase;
  expect(noteSaved(db)).toBeUndefined();
  expect(takeAutomaticSnapshot).toHaveBeenCalledWith(db, localBackupTarget);
});
