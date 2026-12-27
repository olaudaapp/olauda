/*
 * The keys the servers sign and encrypt with. Made once per computer, so
 * sessions and stored secrets survive a restart, and worth nothing elsewhere.
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { HOME } from './paths.mjs';

const FILE = path.join(HOME, 'secrets.json');

function signingKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return {
    private: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    public: publicKey.export({ type: 'spki', format: 'pem' }),
  };
}

export function loadSecrets() {
  if (existsSync(FILE)) return JSON.parse(readFileSync(FILE, 'utf8'));
  const hex = () => randomBytes(32).toString('hex');
  const secrets = {
    apiEncryptionKey: hex(),
    apiClientKey: signingKey(),
    authSigningKey: signingKey(),
    authEncryptionKey: hex(),
    authKeyPepper: hex(),
    passwordReset: hex(),
    mfaPending: hex(),
    oauthPending: hex(),
  };
  mkdirSync(HOME, { recursive: true });
  writeFileSync(FILE, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return secrets;
}
