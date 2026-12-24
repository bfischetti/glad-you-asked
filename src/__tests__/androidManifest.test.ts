/** @jest-environment node */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

interface Entry {
  $: Record<string, string>;
}
interface Manifest {
  'uses-permission': Entry[];
  application: { activity: Entry[] }[];
}

/** What `expo prebuild` would write, with every config plugin applied. */
function androidManifest(): Manifest {
  const root = join(__dirname, '../..');
  const cli = require.resolve('expo/bin/cli', { paths: [root] });
  const config = execFileSync(process.execPath, [cli, 'config', '--type', 'introspect', '--json'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(config)._internal.modResults.android.manifest.manifest;
}

const manifest = androidManifest();

it('updates the text size in place, next to what the app already handled', () => {
  const activity = manifest.application[0]!.activity.find(
    ({ $ }) => $['android:name'] === '.MainActivity',
  )!;
  const changes = activity.$['android:configChanges']!.split('|');
  expect(changes).toEqual(expect.arrayContaining(['fontScale', 'uiMode', 'screenSize', 'locale']));
  expect(new Set(changes).size).toBe(changes.length);
});

it.each(['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'READ_MEDIA_IMAGES'])(
  'removes %s, also when a library asks for it',
  (name) => {
    const entries = manifest['uses-permission'].filter(
      ({ $ }) => $['android:name'] === `android.permission.${name}`,
    );
    expect(entries.map(({ $ }) => $['tools:node'])).toEqual(['remove']);
  },
);
