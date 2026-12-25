/** @jest-environment node */
import { dropUnfinishedPhrase } from '@/backup/backups';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import { checkFirstLaunch } from '@/firstLaunch';
import { startReminders } from '@/notifications/reminders';
import { isLocked, loadAppLock, setAppLock } from '@/security/appLock';
import { openNotebook } from '@/openNotebook';

jest.mock('@/backup/backups', () => ({ dropUnfinishedPhrase: jest.fn(async () => {}) }));
jest.mock('@/backup/localBackupTarget', () => ({ localBackupTarget: {} }));
jest.mock('@/backup/place', () => ({ startCopying: jest.fn() }));
jest.mock('@/firstLaunch', () => ({ checkFirstLaunch: jest.fn(async () => {}) }));
jest.mock('@/notifications/reminders', () => ({ startReminders: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

it('creates the notebook, and starts what goes on behind it', async () => {
  const { db } = openTestDatabase();
  await openNotebook(db);
  expect(checkFirstLaunch).toHaveBeenCalledTimes(1);
  expect(dropUnfinishedPhrase).toHaveBeenCalledTimes(1);
  expect(startReminders).toHaveBeenCalledTimes(1);
});

it('opens the notebook although it could not tell whether this is the first launch', async () => {
  const { db } = openTestDatabase();
  jest.mocked(checkFirstLaunch).mockRejectedValueOnce(new Error('disk'));
  await openNotebook(db);
  expect(startReminders).toHaveBeenCalledTimes(1);
});

it('starts locked when App lock is on, and does not open when it cannot tell', async () => {
  const { db, raw } = openTestDatabase();
  await openNotebook(db);
  expect(isLocked()).toBe(false);
  await setAppLock(db, true);
  // Not until the next start.
  expect(isLocked()).toBe(false);
  await openNotebook(db);
  expect(isLocked()).toBe(true);
  raw.exec('DROP TABLE setting');
  await expect(openNotebook(db)).rejects.toThrow();
  await expect(loadAppLock(db)).rejects.toThrow();
});
