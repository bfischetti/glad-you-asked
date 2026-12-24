import { Platform } from 'react-native';

import type { Cloud } from './cloud';
import { CloudError, type CloudProblem } from './cloudError';
import { folderBackupTarget } from './localBackupTarget';

const PROBLEMS: readonly CloudProblem[] = ['accessLost', 'full', 'offline', 'failed'];
const SLOW_MS = 8000;

/**
 * For design and QA, until the owner has a Google client ID: a Google Drive that is a folder on the
 * phone. Only in development, with `EXPO_PUBLIC_PRETEND_CLOUD` set when Metro starts. The README
 * lists its values.
 */
export function pretendCloud(): Cloud | null {
  const scenario = process.env.EXPO_PUBLIC_PRETEND_CLOUD;
  if (!__DEV__ || !scenario || Platform.OS !== 'android') return null;

  const folder = folderBackupTarget('PretendCloud');
  const problem = PROBLEMS.find((known) => known === scenario);
  const answer = async <T>(work: () => Promise<T>): Promise<T> => {
    if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, SLOW_MS));
    if (problem) throw new CloudError(problem, 'pretended');
    return work();
  };
  return {
    place: 'google',
    target: {
      async upload(name, file, signal) {
        await answer(async () => {});
        if (signal?.aborted) throw new CloudError('offline', 'stopped');
        await folder.upload(name, file);
      },
      listBackups: () =>
        // An account that is full can still be read.
        problem === 'full' ? folder.listBackups() : answer(folder.listBackups),
      download: (name) =>
        scenario === 'noDownload'
          ? Promise.reject(new CloudError('offline', 'pretended'))
          : problem === 'full'
            ? folder.download(name)
            : answer(() => folder.download(name)),
      async delete(name) {
        const stored = await folder.listBackups();
        if (stored.some((file) => file.name === name)) await folder.delete(name);
      },
    },
    isUsable: async () => scenario !== 'noServices',
    async connect() {
      if (scenario === 'cancelled' || scenario === 'notAllowed') return { result: scenario };
      if (scenario === 'offline' || scenario === 'failed') {
        throw new CloudError(scenario, 'pretended');
      }
      return { result: 'connected', email: 'pretend@example.com' };
    },
    disconnect: async () => {},
  };
}
