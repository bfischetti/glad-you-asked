// Checks that the files of a release belong to its tag, from TAG (.github/workflows/testflight.yml),
// before a build is spent on it. Run it from the root of the repo.

const { existsSync, readFileSync } = require('node:fs');

const tag = process.env.TAG ?? '';

const problem = () => {
  // The tag itself is only printed once it is known to be a plain version.
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return 'The tag must look like v1.2.3.';

  const { version } = JSON.parse(readFileSync('app.json', 'utf8')).expo;
  if (tag !== `v${version}`)
    return `The tag is ${tag}, but expo.version in app.json is ${version}.`;

  const notes = `docs/releases/${version}.md`;
  if (!existsSync(notes)) return `${tag} has no notes for testers: ${notes} is missing.`;
};

const found = problem();
if (found) {
  console.log(`::error title=Release::${found}`);
  process.exitCode = 1;
}
