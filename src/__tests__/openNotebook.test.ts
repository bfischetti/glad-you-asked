/** @jest-environment node */
import { dropUnfinishedPhrase } from '@/backup/backups';
import { deleteAllPhrases } from '@/backup/phraseStore';
import { isNewNotebook } from '@/db/migrate';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import { checkFirstLaunch } from '@/firstLaunch';
import { startReminders } from '@/notifications/reminders';
import { openNotebook } from '@/openNotebook';

jest.mock('@/backup/backups', () => ({ dropUnfinishedPhrase: jest.fn(async () => {}) }));
jest.mock('@/backup/localBackupTarget', () => ({ localBackupTarget: {} }));
jest.mock('@/backup/phraseStore', () => ({ deleteAllPhrases: jest.fn(async () => {}) }));
jest.mock('@/firstLaunch', () => ({ checkFirstLaunch: jest.fn(async () => {}) }));
jest.mock('@/notifications/reminders', () => ({ startReminders: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it('clears a Recovery phrase left by a deleted app before it creates a new notebook', async () => {
  const { db } = openTestDatabase();
  const wasNew: boolean[] = [];
  jest.mocked(deleteAllPhrases).mockImplementationOnce(async () => {
    wasNew.push(await isNewNotebook(db));
  });
  await openNotebook(db);
  expect(wasNew).toEqual([true]);
  expect(await isNewNotebook(db)).toBe(false);
});

it('keeps the phrase of a notebook that is there, even an empty one', async () => {
  const { db } = openTestDatabase();
  await openNotebook(db);
  jest.clearAllMocks();
  await openNotebook(db);
  expect(deleteAllPhrases).not.toHaveBeenCalled();
  expect(dropUnfinishedPhrase).toHaveBeenCalledTimes(1);
  expect(startReminders).toHaveBeenCalledTimes(1);
});

it('opens the notebook although the phrase could not be cleared', async () => {
  const { db } = openTestDatabase();
  jest.mocked(deleteAllPhrases).mockRejectedValueOnce(new Error('keychain'));
  await openNotebook(db);
  expect(await isNewNotebook(db)).toBe(false);
});

it('opens the notebook although it could not tell whether this is the first launch', async () => {
  const { db } = openTestDatabase();
  jest.mocked(checkFirstLaunch).mockRejectedValueOnce(new Error('disk'));
  await openNotebook(db);
  expect(startReminders).toHaveBeenCalledTimes(1);
});
