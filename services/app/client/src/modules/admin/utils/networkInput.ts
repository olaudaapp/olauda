/** Why a network typed for a block cannot be blocked. */
export type NetworkInputProblem = 'invalid' | 'too_wide';

/**
 * The widest networks a block may cover, as the authorization server enforces
 * them: wider ones would lock out whole providers.
 */
const MIN_PREFIX = { ipv4: 16, ipv6: 32 } as const;
const MAX_PREFIX = { ipv4: 32, ipv6: 128 } as const;

const IPV4_OCTET = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4 = new RegExp(`^${IPV4_OCTET}(\\.${IPV4_OCTET}){3}$`);

function addressFamily(address: string): 'ipv4' | 'ipv6' | null {
  if (IPV4.test(address)) return 'ipv4';
  if (!address.includes(':')) return null;
  // The URL parser knows every IPv6 notation, compressed and mixed ones too.
  try {
    new URL(`http://[${address}]/`);
    return 'ipv6';
  } catch {
    return null;
  }
}

/**
 * What keeps an address or a network in CIDR notation from being blocked, or
 * `null` if nothing does. A bare address is a network of one.
 */
export function networkInputProblem(raw: string): NetworkInputProblem | null {
  const [address = '', prefixText, ...rest] = raw.trim().split('/');
  if (rest.length) return 'invalid';

  const family = addressFamily(address);
  if (!family) return 'invalid';
  if (prefixText === undefined) return null;
  if (!/^\d{1,3}$/.test(prefixText)) return 'invalid';

  const prefix = Number(prefixText);
  if (prefix > MAX_PREFIX[family]) return 'invalid';
  return prefix < MIN_PREFIX[family] ? 'too_wide' : null;
}

/**
 * The 256 addresses a single IPv4 address is one of, which an attacker often
 * moves around in; null for anything else.
 */
export function surroundingNetwork(raw: string): string | null {
  const [address = '', prefix = '32'] = raw.trim().split('/');
  if (addressFamily(address) !== 'ipv4' || prefix !== '32') return null;
  return `${address.slice(0, address.lastIndexOf('.'))}.0/24`;
}
