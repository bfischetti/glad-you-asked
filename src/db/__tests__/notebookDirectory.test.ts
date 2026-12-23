import { requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import { notebookDirectory } from '../notebookDirectory';

jest.mock('expo', () => ({ requireNativeModule: jest.fn() }));

const mockRequire = requireNativeModule as jest.Mock;

describe('notebookDirectory', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is the folder left out of device backups on iOS, prepared for the notebook database', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const prepareDirectory = jest.fn(() => '/Library/Application Support/Notebook');
    mockRequire.mockReturnValue({ prepareDirectory });
    expect(notebookDirectory()).toBe('/Library/Application Support/Notebook');
    expect(mockRequire).toHaveBeenCalledWith('NotebookStorage');
    expect(prepareDirectory).toHaveBeenCalledWith('glad-you-asked.db');
  });

  it('fails on an iOS build without the module, rather than using a backed-up folder', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    mockRequire.mockImplementation(() => {
      throw new Error("Cannot find native module 'NotebookStorage'");
    });
    expect(() => notebookDirectory()).toThrow(/NotebookStorage/);
  });

  it('is the default folder on Android, where allowBackup is off for the whole app', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockRequire.mockClear();
    expect(notebookDirectory()).toBeUndefined();
    expect(mockRequire).not.toHaveBeenCalled();
  });
});
