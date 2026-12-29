// Native Apps' side of App Store Connect, which needs no Mac:
//   node appStoreConnect.mjs profiles <certificate.pem> <directory> <bundle id>...
//     saves the store profile of each bundle, creating the ones that are missing
//   node appStoreConnect.mjs upload <version> <build number> <bundle id>.ipa...
//     uploads the apps to TestFlight and waits until testers can install them
import { X509Certificate, createPrivateKey, sign } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const API = 'https://api.appstoreconnect.apple.com/v1';
const POLL_MS = 5_000;
// Apple usually needs a few minutes; past this, the build goes on alone.
const PROCESSING_LIMIT_MS = 30 * 60_000;

function token() {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const content = [
    encode({
      alg: 'ES256',
      kid: process.env.APP_STORE_CONNECT_API_KEY_ID,
      typ: 'JWT',
    }),
    encode({
      iss: process.env.APP_STORE_CONNECT_API_ISSUER_ID,
      iat: now,
      exp: now + 600,
      aud: 'appstoreconnect-v1',
    }),
  ].join('.');
  const signature = sign('sha256', Buffer.from(content), {
    key: createPrivateKey(process.env.APP_STORE_CONNECT_API_KEY),
    dsaEncoding: 'ieee-p1363',
  });
  return `${content}.${signature.toString('base64url')}`;
}

// Only what may run twice is tried again: a POST without an answer may still
// have arrived.
async function send(url, options, attempts) {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === attempts;
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(120_000),
      });
      if (response.ok) return response;
      const temporary = response.status === 429 || response.status >= 500;
      if (last || !temporary) {
        throw new Error(
          `${options.method} ${url.split('?')[0]}: ${response.status} ${await response.text()}`,
          { cause: 'answered' },
        );
      }
    } catch (error) {
      if (last || error.cause === 'answered') throw error;
    }
    await sleep(attempt * 2_000);
  }
}

async function api(method, resource, body) {
  const response = await send(
    `${API}/${resource}`,
    {
      method,
      headers: {
        authorization: `Bearer ${token()}`,
        'content-type': 'application/json',
      },
      body: body && JSON.stringify({ data: body }),
    },
    method === 'GET' ? 5 : 1,
  );
  return response.json();
}

const reference = (type, id) => ({ data: { type, id } });

async function saveProfiles(certificateFile, directory, bundleIds) {
  const { raw } = new X509Certificate(await readFile(certificateFile));
  const [certificates, bundles, profiles] = await Promise.all([
    api('GET', 'certificates?limit=200'),
    api('GET', 'bundleIds?limit=200'),
    api(
      'GET',
      'profiles?limit=200&include=bundleId,certificates&filter[profileType]=IOS_APP_STORE&filter[profileState]=ACTIVE',
    ),
  ]);

  const certificate = certificates.data.find(
    ({ attributes }) =>
      attributes.certificateContent === raw.toString('base64'),
  );
  if (!certificate) {
    throw new Error(
      'The Apple Developer account does not have the distribution certificate (anymore); see deploy/README.md, iOS.',
    );
  }

  await mkdir(directory, { recursive: true });
  await Promise.all(
    bundleIds.map(async (identifier) => {
      const bundle = bundles.data.find(
        ({ attributes }) => attributes.identifier === identifier,
      );
      if (!bundle) {
        throw new Error(
          `${identifier} is not registered in the Apple Developer account; see deploy/README.md, iOS.`,
        );
      }
      const profile =
        profiles.data.find(
          ({ attributes, relationships }) =>
            relationships.bundleId.data.id === bundle.id &&
            relationships.certificates.data.some(
              ({ id }) => id === certificate.id,
            ) &&
            new Date(attributes.expirationDate) > new Date(),
        ) ?? (await createProfile(identifier, bundle.id, certificate.id));
      await writeFile(
        path.join(directory, `${identifier}.mobileprovision`),
        Buffer.from(profile.attributes.profileContent, 'base64'),
      );
    }),
  );
}

async function createProfile(identifier, bundleId, certificateId) {
  console.log(`Creating a store profile for ${identifier}.`);
  const { data } = await api('POST', 'profiles', {
    type: 'profiles',
    attributes: {
      // Names must be unique, also among profiles that are no longer valid.
      name: `Native Apps ${identifier} ${new Date().toISOString().slice(0, 16)}`,
      profileType: 'IOS_APP_STORE',
    },
    relationships: {
      bundleId: reference('bundleIds', bundleId),
      certificates: { data: [{ type: 'certificates', id: certificateId }] },
    },
  });
  return data;
}

async function upload(bundleId, file, version, buildNumber) {
  const content = await readFile(file);
  // The filter also finds the apps whose bundle ids start with this one.
  const apps = await api('GET', `apps?filter[bundleId]=${bundleId}`);
  const app = apps.data.find(
    ({ attributes }) => attributes.bundleId === bundleId,
  );
  if (!app) throw new Error(`App Store Connect has no app ${bundleId}.`);

  // A run started again would otherwise be refused as a duplicate.
  const earlier = await api(
    'GET',
    `apps/${app.id}/buildUploads?filter[cfBundleShortVersionString]=${version}&filter[cfBundleVersion]=${buildNumber}&filter[state]=PROCESSING,COMPLETE`,
  );
  if (earlier.data.length > 0) return earlier.data[0].id;

  const { data: created } = await api('POST', 'buildUploads', {
    type: 'buildUploads',
    attributes: {
      cfBundleShortVersionString: version,
      cfBundleVersion: buildNumber,
      platform: 'IOS',
    },
    relationships: { app: reference('apps', app.id) },
  });
  const { data: asset } = await api('POST', 'buildUploadFiles', {
    type: 'buildUploadFiles',
    attributes: {
      assetType: 'ASSET',
      fileName: path.basename(file),
      fileSize: content.length,
      uti: 'com.apple.ipa',
    },
    relationships: { buildUpload: reference('buildUploads', created.id) },
  });
  await Promise.all(
    asset.attributes.uploadOperations.map((part) =>
      send(
        part.url,
        {
          method: part.method,
          headers: part.requestHeaders.map(({ name, value }) => [name, value]),
          body: content.subarray(part.offset, part.offset + part.length),
        },
        5,
      ),
    ),
  );
  await api('PATCH', `buildUploadFiles/${asset.id}`, {
    type: 'buildUploadFiles',
    id: asset.id,
    attributes: { uploaded: true },
  });
  return created.id;
}

const describe = (details = []) =>
  details.map(({ code, description }) => `${code}: ${description}`).join('\n');

// Apple checks a build only after its upload, signature included, so a build
// it turns down has to fail the run here.
async function waitForTesters(uploadId) {
  const { data, included = [] } = await api(
    'GET',
    `buildUploads/${uploadId}?include=build`,
  );
  const { state, errors, warnings } = data.attributes.state;
  if (state === 'FAILED') {
    throw new Error(`App Store Connect refused it.\n${describe(errors)}`);
  }
  const build = included.find(({ type }) => type === 'builds');
  if (state !== 'COMPLETE' || !build) return false;

  const detail = await api('GET', `builds/${build.id}/buildBetaDetail`);
  const testing = detail.data?.attributes.internalBuildState;
  if (!testing || testing === 'PROCESSING') return false;
  if (!['IN_BETA_TESTING', 'READY_FOR_BETA_TESTING'].includes(testing)) {
    throw new Error(`TestFlight does not offer it: ${testing}.`);
  }
  if (warnings?.length) console.log(`::warning::${describe(warnings)}`);
  return true;
}

async function release(bundleId, file, version, buildNumber) {
  const seconds = (since) => Math.round((Date.now() - since) / 1000);
  const started = Date.now();
  const uploadId = await upload(bundleId, file, version, buildNumber);
  console.log(`${bundleId}: uploaded in ${seconds(started)} s.`);

  const uploaded = Date.now();
  while (!(await waitForTesters(uploadId))) {
    if (Date.now() - uploaded > PROCESSING_LIMIT_MS) {
      console.log(
        `::warning::${bundleId}: Apple is still processing the build.`,
      );
      return;
    }
    await sleep(POLL_MS);
  }
  console.log(
    `${bundleId}: ready for testers after ${seconds(uploaded)} s more.`,
  );
}

const [command, ...parameters] = process.argv.slice(2);
if (command === 'profiles') {
  const [certificateFile, directory, ...bundleIds] = parameters;
  await saveProfiles(certificateFile, directory, bundleIds);
} else {
  const [version, buildNumber, ...files] = parameters;
  // One app that fails must not keep the other from its testers.
  await Promise.all(
    files.map(async (file) => {
      const bundleId = path.basename(file, '.ipa');
      try {
        await release(bundleId, file, version, buildNumber);
      } catch (error) {
        const message = error.message.replaceAll('\n', '%0A');
        console.error(`::error::${bundleId}: ${message}`);
        process.exitCode = 1;
      }
    }),
  );
}
