// Checks the title of a pull request, from PR_TITLE (.github/workflows/pr-title.yml).
// It becomes the commit message on main, which release notes and version numbers are worked out from.

const TYPES = [
  'feat',
  'fix',
  'perf',
  'docs',
  'design',
  'refactor',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];

const FORMAT = new RegExp(`^(${TYPES.join('|')})(\\([^\\s()]+\\))?!?: \\S`);

// The title itself is never printed: anyone can write one, and the runner obeys some output.
if (!FORMAT.test(process.env.PR_TITLE ?? '')) {
  console.log(
    '::error title=PR title::Write the title as "type: what changed", in lower case up to the colon. ' +
      'For example "feat: keep a Draft when Capture closes" or "fix(brief): show the newest Note first". ' +
      `Allowed types: ${TYPES.join(', ')}. See CLAUDE.md, "PR titles".`,
  );
  process.exitCode = 1;
}
