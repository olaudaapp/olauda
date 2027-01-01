import {
  createHash,
  createHmac,
  generateKeyPairSync,
  randomBytes,
} from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { docx } from '../seed/docx.mjs';
import { TOTP_SECRET } from '../seed/accounts.mjs';

/** A grey picture that decodes, different each time. */
export function png(width = 600, height = 800) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const frame = Buffer.alloc(8);
    frame.writeUInt32BE(data.length, 0);
    frame.writeUInt32BE(crc32(body), 4);
    return Buffer.concat([frame.subarray(0, 4), body, frame.subarray(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  const shade = 120 + Math.floor(Math.random() * 100);
  // Each row starts with its filter, none.
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width, shade)]);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array(height).fill(row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export const document = () => docx(['Eine Seite aus Word', String(Date.now())]);

/** What an authenticator app shows for the seeded accounts right now. */
export function authenticatorCode(now = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...TOTP_SECRET]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(
    bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2)),
  );
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const mac = createHmac('sha1', key).update(step).digest();
  const at = mac.at(-1) & 0xf;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(
    6,
    '0',
  );
}

/**
 * What a browser answers once the user agreed to a new passkey, for the
 * options of a registration.
 */
export function newPasskey({ challenge, rp }, origin) {
  const { x, y } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  }).publicKey.export({ format: 'jwk' });
  const id = randomBytes(32);
  // CBOR by hand: the key as COSE (EC2, ES256, P-256) …
  const key = Buffer.concat([
    Buffer.from('a5010203262001215820', 'hex'),
    Buffer.from(x, 'base64url'),
    Buffer.from('225820', 'hex'),
    Buffer.from(y, 'base64url'),
  ]);
  const data = Buffer.concat([
    createHash('sha256').update(rp.id).digest(),
    // User present and verified, key included; counter 0, no device model.
    Buffer.from([0x45]),
    Buffer.alloc(4 + 16),
    Buffer.from([0, id.length]),
    id,
    key,
  ]);
  // … and {fmt: "none", attStmt: {}, authData: data}.
  const attestation = Buffer.concat([
    Buffer.from('a363666d74646e6f6e656761747453746d74a068', 'hex'),
    Buffer.from('authData'),
    Buffer.from([0x58, data.length]),
    data,
  ]);
  const client = JSON.stringify({ type: 'webauthn.create', challenge, origin });
  return {
    id: id.toString('base64url'),
    rawId: id.toString('base64url'),
    type: 'public-key',
    response: {
      attestationObject: attestation.toString('base64url'),
      clientDataJSON: Buffer.from(client).toString('base64url'),
    },
    clientExtensionResults: {},
  };
}
