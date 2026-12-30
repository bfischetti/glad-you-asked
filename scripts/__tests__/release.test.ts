import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// CI runs this on the release PR too, so it stays red until the notes of its version are on main.

const root = join(__dirname, '..', '..');
const json = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const notesDir = join(root, 'docs', 'releases');
const version: string = json('app.json').expo.version;

it('has the same version everywhere', () => {
  const lock = json('package-lock.json');
  expect({
    'package.json': json('package.json').version,
    'package-lock.json': lock.version,
    'package-lock.json, packages': lock.packages[''].version,
    '.release-please-manifest.json': json('.release-please-manifest.json')['.'],
  }).toEqual({
    'package.json': version,
    'package-lock.json': version,
    'package-lock.json, packages': version,
    '.release-please-manifest.json': version,
  });
});

it('has notes for testers for this version', () => {
  // 1.0.0 went to TestFlight before there were any.
  if (version === '1.0.0') return;
  expect(readdirSync(notesDir)).toContain(`${version}.md`);
});

it("has notes that fit in TestFlight's What to Test", () => {
  const files = existsSync(notesDir) ? readdirSync(notesDir) : [];
  for (const file of files) {
    expect(file).toMatch(/^\d+\.\d+\.\d+\.md$/);
    const notes = readFileSync(join(notesDir, file), 'utf8');
    expect(notes.trim()).not.toBe('');
    // Bytes, not characters: "…" and "é" count for more than one.
    expect(Buffer.byteLength(notes)).toBeLessThanOrEqual(4000);
  }
});
