// Numbers the next native release by the day it is built: `YYYY.MMDD.N`,
// where N counts the builds of that day, or sets the version it is given. The
// API compares versions by number against the minimum superadmins set per
// platform (services/app/server/src/common/app_version.rs).
// Writes the version into package.json and the iOS project; Android derives
// its version from package.json when it builds (android/app/build.gradle).
import { readFile, writeFile } from 'node:fs/promises';

const PACKAGE_JSON = new URL('../package.json', import.meta.url);
const XCODE_PROJECT = new URL(
  '../ios/App/App.xcodeproj/project.pbxproj',
  import.meta.url,
);

/** `2026.1024` for 24 October 2026, in UTC like the API's clock. */
function dayOf(date) {
  const monthDay = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  return `${date.getUTCFullYear()}.${monthDay}`;
}

// The build number below leaves two digits for the builds of a day.
const MAX_BUILDS_PER_DAY = 100;

function nextVersion(current, today) {
  const day = dayOf(today);
  const [year, monthDay, build] = current.split('.');
  if (`${year}.${monthDay}` !== day) return `${day}.0`;
  const next = Number(build) + 1;
  if (next >= MAX_BUILDS_PER_DAY) {
    throw new Error(`${day} already has ${MAX_BUILDS_PER_DAY} builds.`);
  }
  return `${day}.${next}`;
}

/** The store build number: grows with every version, as both stores require. */
function buildNumber(version) {
  const [year, monthDay, build] = version.split('.').map(Number);
  return (year - 2000) * 1_000_000 + monthDay * 100 + build;
}

const packageJson = JSON.parse(await readFile(PACKAGE_JSON, 'utf8'));
const version = process.argv[2] ?? nextVersion(packageJson.version, new Date());
packageJson.version = version;
await writeFile(PACKAGE_JSON, `${JSON.stringify(packageJson, null, 2)}\n`);

const project = await readFile(XCODE_PROJECT, 'utf8');
await writeFile(
  XCODE_PROJECT,
  project
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(
      /CURRENT_PROJECT_VERSION = [^;]+;/g,
      `CURRENT_PROJECT_VERSION = ${buildNumber(version)};`,
    ),
);

console.log(version);
