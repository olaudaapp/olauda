/*
 * The secret in a link people share. The app makes it up itself: a browser
 * opens its share sheet only right after the tap, so the link has to be
 * complete before the server could answer.
 */

// Mirrors the server's `LinkToken`: letters and digits that cannot be mistaken
// for one another.
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const LENGTH = 12;
const PATTERN = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);

/** Bytes from here on are left out, or the first characters would come up more often. */
const FAIR_BYTES = 256 - (256 % ALPHABET.length);

export function newLinkToken(): string {
  let token = '';
  while (token.length < LENGTH) {
    const [byte = FAIR_BYTES] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < FAIR_BYTES) token += ALPHABET[byte % ALPHABET.length];
  }
  return token;
}

export function isLinkToken(value: unknown): value is string {
  return typeof value === 'string' && PATTERN.test(value);
}
