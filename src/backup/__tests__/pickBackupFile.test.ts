import { getDocumentAsync } from 'expo-document-picker';

import { pickBackupFile } from '../pickBackupFile';

const mockCopy = { size: 3, bytes: jest.fn(), delete: jest.fn() };
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(() => mockCopy) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockCopy.size = 3;
  mockCopy.bytes.mockResolvedValue(Uint8Array.of(1, 2, 3));
  jest.mocked(getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [{ name: 'a.gyasnap', uri: 'file:///cache/a.gyasnap', lastModified: 0 }],
  });
});

it('reads any file, and leaves no copy of it behind', async () => {
  expect(await pickBackupFile()).toEqual(Uint8Array.of(1, 2, 3));
  expect(getDocumentAsync).toHaveBeenCalledWith(expect.objectContaining({ type: '*/*' }));
  expect(mockCopy.delete).toHaveBeenCalledTimes(1);
});

it('leaves no copy when it cannot be read either', async () => {
  mockCopy.bytes.mockRejectedValue(new Error('gone'));
  await expect(pickBackupFile()).rejects.toThrow('gone');
  expect(mockCopy.delete).toHaveBeenCalledTimes(1);
});

it('does not read one that is far too big', async () => {
  mockCopy.size = 2 ** 31;
  await expect(pickBackupFile()).rejects.toMatchObject({ code: 'NotASnapshot' });
  expect(mockCopy.bytes).not.toHaveBeenCalled();
});

it('is null when cancelled', async () => {
  jest.mocked(getDocumentAsync).mockResolvedValue({ canceled: true, assets: null });
  expect(await pickBackupFile()).toBeNull();
});
