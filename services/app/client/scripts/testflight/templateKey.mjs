// Names the iOS apps' template (buildTemplate.mjs) after everything it is
// built from, so Native Apps builds a new one exactly when one of these
// changed: the Xcode project, the packages that bring the plugins' Swift code,
// and the build itself, which its workflow gives the Xcode version. The version
// numbers in the project do not count, as packageApps.mjs sets them.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CLIENT = new URL('../../', import.meta.url);
const INPUTS = [
  'ios',
  'capacitor.config.ts',
  'pnpm-lock.yaml',
  'scripts/testflight/buildTemplate.mjs',
  '../../../.github/workflows/ios-template.yaml',
];

const files = execFileSync('git', ['ls-files', '-z', '--', ...INPUTS], {
  cwd: fileURLToPath(CLIENT),
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean);

const hash = createHash('sha256').update(process.env.APPLE_TEAM_ID ?? '');
for (const file of files) {
  let content = await readFile(new URL(file, CLIENT));
  if (file.endsWith('project.pbxproj')) {
    content = content
      .toString()
      .replace(/(MARKETING_VERSION|CURRENT_PROJECT_VERSION) = [^;]+;/g, '');
  }
  hash.update(`${file}\0`).update(content).update('\0');
}
console.log(hash.digest('hex').slice(0, 32));
