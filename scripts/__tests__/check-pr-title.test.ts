import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const check = (title?: string) => {
  const env: NodeJS.ProcessEnv = { ...process.env, PR_TITLE: title };
  if (title === undefined) delete env.PR_TITLE;
  const script = join(__dirname, '..', 'check-pr-title.js');
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], {
    env,
    encoding: 'utf8',
  });
  return { status, output: stdout + stderr };
};

it.each([
  'feat: keep a Draft when Capture closes',
  'fix(brief): show the newest Note first',
  'feat!: drop old Snapshots',
  'refactor(db)!: rename a table',
  'design: Drafts on Home (#111)',
  // What release-please calls its own.
  'chore(main): release 1.1.0',
])('accepts "%s"', (title) => {
  expect(check(title)).toEqual({ status: 0, output: '' });
});

it.each([
  'Keep a Draft when Capture closes',
  'feature: keep a Draft',
  'Feat: keep a Draft',
  'feat keep a Draft',
  'feat:keep a Draft',
  'feat: ',
  'feat(): keep a Draft',
  'feat (brief): keep a Draft',
  ' feat: keep a Draft',
  'Revert "feat: keep a Draft"',
  '',
  undefined,
])('refuses "%s", and says what is allowed', (title) => {
  const { status, output } = check(title);
  expect(status).toBe(1);
  expect(output).toMatch(/^::error title=PR title::.*"feat: keep a Draft when Capture closes"/);
  expect(output).toContain(
    'feat, fix, perf, docs, design, refactor, test, build, ci, chore, revert',
  );
});

it('never prints the title', () => {
  expect(check('$(whoami)\n::warning::hello').output).not.toMatch(/whoami|hello/);
});
