// Builds the native part of both iOS apps, which takes a Mac: complete apps,
// except that they hold a placeholder instead of the web app and are not
// signed. packageApps.mjs makes builds for TestFlight of them on Linux, so
// Native Apps needs a Mac only when the native part itself changed.
//   node buildTemplate.mjs <directory>
// For each configuration of the Xcode project, the directory gets the app,
// the symbols App Store Connect reads crash reports with, and the entitlements
// to sign each bundle with.
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const CLIENT = fileURLToPath(new URL('../..', import.meta.url));
const PROJECT = path.join(CLIENT, 'ios/App');
const BUILD = path.join(PROJECT, 'build');
// Native Apps keeps these between its runs.
const PACKAGES = path.join(BUILD, 'packages');
const TEAM = process.env.APPLE_TEAM_ID;
const output = path.resolve(process.argv[2]);

const execute = promisify(execFile);
async function run(program, options, cwd = PROJECT) {
  try {
    const { stdout } = await execute(program, options, {
      cwd,
      maxBuffer: 256 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    // Xcode explains a failure at the end of its output.
    console.error(error.stdout?.slice(-20_000), error.stderr);
    throw new Error(`${program} failed.`);
  }
}
const xcodebuild = (...options) =>
  run('xcodebuild', ['-project', 'App.xcodeproj', ...options]);

await mkdir(path.join(CLIENT, 'dist'), { recursive: true });
await writeFile(
  path.join(CLIENT, 'dist/index.html'),
  '<!doctype html><title>Olauda</title>',
);
await run('pnpm', ['exec', 'cap', 'sync', 'ios'], CLIENT);
await xcodebuild(
  '-resolvePackageDependencies',
  '-clonedSourcePackagesDirPath',
  PACKAGES,
);
await Promise.all(['Release', 'Debug'].map(buildApp));

async function buildApp(configuration) {
  const work = path.join(BUILD, configuration);
  const target = path.join(output, configuration);
  await rm(work, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  // The two builds run at once and cannot share one copy.
  await run('ditto', [PACKAGES, path.join(work, 'packages')]);

  const settings = [
    '-configuration',
    configuration,
    '-clonedSourcePackagesDirPath',
    path.join(work, 'packages'),
    '-disableAutomaticPackageResolution',
    'CODE_SIGNING_ALLOWED=NO',
    `DEVELOPMENT_TEAM=${TEAM}`,
    // Xcode would take it from the signature.
    `AppIdentifierPrefix=${TEAM}.`,
  ];
  const archive = path.join(work, 'App.xcarchive');
  await xcodebuild(
    'archive',
    '-scheme',
    'App',
    '-destination',
    'generic/platform=iOS',
    '-archivePath',
    archive,
    '-derivedDataPath',
    path.join(work, 'derived'),
    ...settings,
  );

  const app = path.join(target, 'App.app');
  await run('ditto', [
    path.join(archive, 'Products/Applications/App.app'),
    app,
  ]);
  await saveSymbols(path.join(archive, 'dSYMs'), path.join(target, 'Symbols'));

  const targets = JSON.parse(
    await xcodebuild('-alltargets', '-showBuildSettings', '-json', ...settings),
  );
  const entitlements = path.join(target, 'entitlements');
  await mkdir(entitlements);
  for (const { buildSettings } of targets) {
    const bundle =
      buildSettings.WRAPPER_EXTENSION === 'app'
        ? app
        : path.join(app, 'PlugIns', buildSettings.WRAPPER_NAME);
    // As XML, so packageApps.mjs can write the version into it.
    await run('plutil', ['-convert', 'xml1', path.join(bundle, 'Info.plist')]);
    const source = await readFile(
      path.join(PROJECT, buildSettings.CODE_SIGN_ENTITLEMENTS),
      'utf8',
    );
    await writeFile(
      path.join(
        entitlements,
        `${buildSettings.PRODUCT_BUNDLE_IDENTIFIER}.plist`,
      ),
      source.replace(/\$\((\w+)\)/g, (_, name) => buildSettings[name]),
    );
  }
}

/** The symbols as Xcode puts them into the apps it uploads. */
async function saveSymbols(directory, target) {
  const debugSymbols = (await readdir(directory).catch(() => [])).filter(
    (name) => name.endsWith('.dSYM'),
  );
  // The debug build keeps its symbols in the app itself.
  if (debugSymbols.length === 0) return;
  await mkdir(target);
  await run('xcrun', [
    'symbols',
    '-noTextInSOD',
    '-noDaemon',
    '-arch',
    'all',
    '-symbolsPackageDir',
    target,
    ...debugSymbols.map((name) => path.join(directory, name)),
  ]);
}
