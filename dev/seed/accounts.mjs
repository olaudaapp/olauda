/* Accounts on both sides: identity at the authorization server, the user at
 * the API, with the devices each is signed in on. */
import {
  argon2Sync,
  createCipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
} from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PASSWORD } from '../config.mjs';
import { emailOf, personId } from './people.mjs';
import { between, chance, id, pick } from './random.mjs';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const SESSION_DAYS = 7;

const { version: APP_VERSION } = JSON.parse(
  readFileSync(
    new URL('../../services/app/client/package.json', import.meta.url),
    'utf8',
  ),
);

/** The authenticator secret of every account with two-factor authentication. */
export const TOTP_SECRET = 'OLAUDADEVOLAUDADEVOLAUDADEVOLAUD';
export const RECOVERY_CODES = ['DEVDE-V0001', 'DEVDE-V0002', 'DEVDE-V0003'];

export const DEVICES = [
  {
    share: 0.36,
    platform: 'ios',
    device: 'phone',
    browser: 'safari',
    agent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  },
  {
    share: 0.16,
    platform: 'web',
    device: 'phone',
    browser: 'safari',
    agent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  },
  {
    share: 0.18,
    platform: 'android',
    device: 'phone',
    browser: 'chrome',
    agent:
      'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  },
  {
    share: 0.07,
    platform: 'web',
    device: 'phone',
    browser: 'samsung_internet',
    agent:
      'Mozilla/5.0 (Linux; Android 15; SM-A556B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36',
  },
  {
    share: 0.09,
    platform: 'web',
    device: 'tablet',
    browser: 'safari',
    agent:
      'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  },
  {
    share: 0.09,
    platform: 'web',
    device: 'desktop',
    browser: 'chrome',
    agent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  },
  {
    share: 0.03,
    platform: 'web',
    device: 'desktop',
    browser: 'edge',
    agent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  },
  {
    share: 0.02,
    platform: 'web',
    device: 'desktop',
    browser: 'firefox',
    agent:
      'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
  },
];

export function deviceOf(...seed) {
  let left =
    chance(...seed, 'device') * DEVICES.reduce((sum, d) => sum + d.share, 0);
  return DEVICES.find(({ share }) => (left -= share) < 0) ?? DEVICES[0];
}

/** Most sit behind the school's one address or on the same mobile network. */
export const addressOf = (...seed) =>
  pick(
    [
      '91.12.44.17',
      '91.12.44.17',
      '80.187.98.',
      '80.187.98.',
      '217.86.150.',
      '88.217.36.',
    ],
    ...seed,
    'network',
  ).replace(/\.$/, `.${between(2, 250, ...seed, 'host')}`);

function passwordHash() {
  const salt = randomBytes(16);
  const tag = argon2Sync('argon2id', {
    message: PASSWORD,
    nonce: salt,
    parallelism: 1,
    tagLength: 32,
    memory: 19_456,
    passes: 2,
  });
  const text = (bytes) => bytes.toString('base64').replaceAll('=', '');
  return `$argon2id$v=19$m=19456,t=2,p=1$${text(salt)}$${text(tag)}`;
}

/** As `EncryptionService::encrypt` seals a secret for one account. */
function seal(text, userId, { authEncryptionKey, authKeyPepper }) {
  const key = scryptSync(
    `${authEncryptionKey}${authKeyPepper}${userId}`,
    createHash('sha256')
      .update(authEncryptionKey + userId)
      .digest(),
    32,
    { N: 2 ** 14, r: 8, p: 1 },
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return {
    iv: iv.toString('hex'),
    data: data.toString('hex'),
    auth_tag: cipher.getAuthTag().toString('hex'),
  };
}

/** As `RecoveryCodeHasher` does. */
const recoveryHash = (code, { authKeyPepper }) =>
  createHmac('sha256', authKeyPepper)
    .update('olauda/mfa-recovery-code/v1\0')
    .update(code.replace('-', ''))
    .digest('hex');

export function addAccounts({ app, auth, files, people, now, secrets }) {
  const hash = passwordHash();
  return people.map((person) => {
    const userId = personId(person.key);
    const email = emailOf(person.key);
    const createdAt = new Date(
      now.getTime() -
        (person.isNew
          ? 4 * 60_000
          : between(20, 420, person.key, 'age') * DAY_MS),
    );
    // A quarter signed up once and never came back.
    const active = person.for || chance(person.key, 'active') < 0.76;
    const lastSeen = new Date(
      now.getTime() -
        (active
          ? chance(person.key, 'seen') ** 2 * 3 * DAY_MS
          : between(20, 90, person.key, 'gone') * DAY_MS),
    );
    const seenAt = new Date(Math.max(lastSeen.getTime(), createdAt.getTime()));

    app.add('users', {
      id: userId,
      email,
      name: person.name,
      created_at: createdAt,
      updated_at: createdAt,
      last_login_at: seenAt,
      preferences: {
        theme: 'system',
        language: 'de',
        ...(person.isNew ? {} : { aiProcessing: person.key !== 'berger' }),
        ...person.preferences,
      },
    });
    if (person.avatar) {
      person.avatarId = files.picture(
        person.avatar,
        'user_avatar',
        `avatar/${person.key}`,
        userId,
        createdAt,
      );
    }
    if (person.superadmin) {
      app.add('user_roles', { user_id: userId, tenant_id: null, role_id: 1 });
    }
    if (person.banned) {
      app.add('banned_users', {
        user_id: userId,
        banned_at: new Date(now.getTime() - 9 * DAY_MS),
      });
    }

    // Personas always take the password, however they first signed up.
    const hasPassword = person.for || !(person.google || person.apple);
    auth.add('accounts', {
      id: userId,
      email,
      password_hash: hasPassword ? hash : null,
      language: person.preferences?.language ?? 'de',
      suspended: Boolean(person.banned),
      created_at: createdAt,
      updated_at: createdAt,
      last_login_at: seenAt,
      ...(person.twoFactor && {
        mfa_enabled: true,
        mfa_secret: seal(TOTP_SECRET, userId, secrets),
      }),
    });
    if (person.twoFactor) {
      for (const code of RECOVERY_CODES) {
        auth.add('mfa_recovery_codes', {
          user_id: userId,
          code_hash: `\\x${recoveryHash(code, secrets)}`,
        });
      }
    }
    for (const provider of ['google', 'apple']) {
      if (!person[provider]) continue;
      auth.add('oauth_accounts', {
        user_id: userId,
        provider,
        provider_user_id: id(provider, person.key),
        provider_email:
          provider === 'google' ? `${person.key}@gmail.example` : email,
        linked_at: createdAt,
      });
    }
    if (active && !person.isNew) addSessions(auth, person, userId, seenAt);
    return { ...person, id: userId, email, createdAt, active };
  });
}

function addSessions(auth, person, userId, seenAt) {
  const count = 1 + between(0, 2, person.key, 'sessions');
  for (let i = 0; i < count; i++) {
    const device = deviceOf(person.key, i);
    const isApp = device.platform !== 'web';
    // The device used last runs the newest app; the others one from before
    // the apps named themselves.
    const namesApp = isApp && i === 0;
    const usedAt = new Date(
      seenAt.getTime() - i * between(3, 40, person.key, i, 'gap') * HOUR_MS,
    );
    const issuedAt = new Date(
      usedAt.getTime() - between(1, 30, person.key, i, 'days') * DAY_MS,
    );
    auth.add('refresh_tokens', {
      user_id: userId,
      client_id: isApp ? 'olauda-native' : 'olauda-api',
      token_hash: createHash('sha256')
        .update(`seed/${person.key}/${i}`)
        .digest('hex'),
      family_id: id('session', person.key, i),
      issued_at: issuedAt,
      authenticated_at: issuedAt,
      last_used_at: usedAt,
      expires_at: new Date(usedAt.getTime() + SESSION_DAYS * DAY_MS),
      user_agent: device.agent,
      ip_address: addressOf(person.key, i),
      app_platform: namesApp ? device.platform : null,
      app_version: namesApp ? APP_VERSION : null,
    });
  }
}
