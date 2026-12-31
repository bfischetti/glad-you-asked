import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'release-'));
  mkdirSync(join(root, 'docs', 'releases'), { recursive: true });
  writeFileSync(join(root, 'app.json'), JSON.stringify({ expo: { version: '1.1.0' } }));
  writeFileSync(join(root, 'docs', 'releases', '1.1.0.md'), 'Notes');
});

afterEach(() => rmSync(root, { recursive: true }));

const check = (TAG: string) => {
  const script = join(__dirname, '..', 'check-release.js');
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, TAG },
    encoding: 'utf8',
  });
  return { status, output: stdout + stderr };
};

it('accepts a tag with its version and notes', () => {
  expect(check('v1.1.0')).toEqual({ status: 0, output: '' });
});

it("refuses a tag that isn't the version in app.json, and names both", () => {
  const { status, output } = check('v1.2.0');
  expect(status).toBe(1);
  expect(output).toMatch(/^::error title=Release::.*v1\.2\.0.*1\.1\.0/);
});

it('refuses a release without notes, and names the missing file', () => {
  rmSync(join(root, 'docs', 'releases', '1.1.0.md'));
  const { status, output } = check('v1.1.0');
  expect(status).toBe(1);
  expect(output).toMatch(/^::error title=Release::.*docs\/releases\/1\.1\.0\.md/);
});

it.each(['', '1.1.0', 'v1.1', 'v1.1.0-beta', 'main', 'v1.1.0\n::warning::hello'])(
  'refuses "%s" as a tag, without printing it',
  (tag) => {
    const { status, output } = check(tag);
    expect(status).toBe(1);
    expect(output).toBe('::error title=Release::The tag must look like v1.2.3.\n');
  },
);
