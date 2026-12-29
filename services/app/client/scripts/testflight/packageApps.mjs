// Makes the template (buildTemplate.mjs) and the web app into signed builds
// for TestFlight, on any system:
//   node packageApps.mjs <template> <profiles> <certificate.pem> <directory>
// Needs the web app copied into the iOS project (`pnpm build:ios`) and the
// version set there (bump-version.mjs), and writes <bundle id>.ipa for each app.
import { execFileSync } from 'node:child_process';
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = fileURLToPath(new URL('../../ios/App', import.meta.url));
const WEB_APP = ['public', 'capacitor.config.json', 'config.xml'];

const [template, profiles, certificate, output] = process.argv
  .slice(2)
  .map((file) => path.resolve(file));

const project = await readFile(
  path.join(PROJECT, 'App.xcodeproj/project.pbxproj'),
  'utf8',
);
const setting = (name) => project.match(new RegExp(`${name} = ([^;]+);`))[1];
const version = {
  CFBundleShortVersionString: setting('MARKETING_VERSION'),
  CFBundleVersion: setting('CURRENT_PROJECT_VERSION'),
};

await mkdir(output, { recursive: true });
for (const configuration of await readdir(template)) {
  await packageApp(path.join(template, configuration));
}

async function packageApp(source) {
  const work = await mkdtemp(path.join(tmpdir(), 'ios-app-'));
  const app = path.join(work, 'Payload/App.app');
  await cp(path.join(source, 'App.app'), app, { recursive: true });
  for (const file of WEB_APP) {
    await rm(path.join(app, file), { recursive: true, force: true });
    await cp(path.join(PROJECT, 'App', file), path.join(app, file), {
      recursive: true,
    });
  }

  const extensions = (await readdir(path.join(app, 'PlugIns'))).map((name) =>
    path.join('PlugIns', name),
  );
  const signing = [];
  let appId;
  for (const bundle of ['.', ...extensions]) {
    const id = await prepareBundle(path.join(app, bundle));
    const entitlements = path.join(work, `${id}.plist`);
    await writeFile(entitlements, await storeEntitlements(source, id));
    signing.push(
      '--entitlements-xml-file',
      bundle === '.' ? entitlements : `${bundle}:${entitlements}`,
    );
    appId ??= id;
  }
  // Signs the frameworks and extensions first, then the app around them. As in
  // Xcode's builds, bundles that only hold resources get no signature of their
  // own; the app's covers their files.
  execFileSync(
    'rcodesign',
    [
      'sign',
      '--pem-file',
      certificate,
      '--team-name',
      process.env.APPLE_TEAM_ID,
      '--timestamp-url',
      'none',
      '--exclude',
      '*.bundle',
      ...signing,
      app,
    ],
    { stdio: 'inherit' },
  );

  const symbols = path.join(source, 'Symbols');
  if (existsSync(symbols)) {
    await cp(symbols, path.join(work, 'Symbols'), { recursive: true });
  }
  const ipa = path.join(output, `${appId}.ipa`);
  await rm(ipa, { force: true });
  execFileSync(
    'zip',
    ['-qryX', ipa, 'Payload', ...(existsSync(symbols) ? ['Symbols'] : [])],
    { cwd: work },
  );
  await rm(work, { recursive: true });
}

/** Sets the version, adds the store profile and returns the bundle's id. */
async function prepareBundle(bundle) {
  const file = path.join(bundle, 'Info.plist');
  let info = await readFile(file, 'utf8');
  const value = (key) => new RegExp(`(<key>${key}</key>\\s*<string>)([^<]*)`);
  for (const [key, next] of Object.entries(version)) {
    if (!value(key).test(info)) throw new Error(`${file} has no ${key}.`);
    info = info.replace(value(key), (_, before) => before + next);
  }
  await writeFile(file, info);

  const id = info.match(value('CFBundleIdentifier'))[2];
  await cp(
    path.join(profiles, `${id}.mobileprovision`),
    path.join(bundle, 'embedded.mobileprovision'),
  );
  return id;
}

/** The bundle's entitlements as the App Store wants them signed. */
async function storeEntitlements(source, id) {
  const entitlements = await readFile(
    path.join(source, 'entitlements', `${id}.plist`),
    'utf8',
  );
  const team = process.env.APPLE_TEAM_ID;
  const store = entitlements
    .replace(/(<key>aps-environment<\/key>\s*<string>)[^<]*/, '$1production')
    .replace(
      /<\/dict>\s*<\/plist>\s*$/,
      `<key>application-identifier</key><string>${team}.${id}</string>
<key>com.apple.developer.team-identifier</key><string>${team}</string>
<key>beta-reports-active</key><true/>
<key>get-task-allow</key><false/>
</dict></plist>
`,
    );

  // Apple would turn the build down only after its upload.
  const profile = await readFile(
    path.join(profiles, `${id}.mobileprovision`),
    'latin1',
  );
  for (const [, key] of store.matchAll(/<key>([^<]+)<\/key>/g)) {
    if (!profile.includes(`<key>${key}</key>`)) {
      throw new Error(
        `The store profile of ${id} lacks ${key}; see deploy/README.md, iOS.`,
      );
    }
  }
  return store;
}
