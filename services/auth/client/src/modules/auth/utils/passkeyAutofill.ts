import { browserSupportsWebAuthnAutofill } from '@simplewebauthn/browser';

/** User-Agent Client Hints, which only Chromium has and TypeScript lacks. */
export interface UserAgentBrand {
  brand: string;
}

/** The made-up brand Chromium adds so sites cope with unknown ones. */
const PLACEHOLDER_BRAND = /not.*brand/i;

/**
 * Whether this is bare Chromium inside another app (Electron), which names no
 * browser of its own next to the engine.
 */
export function isEmbeddedChromium(
  brands: readonly UserAgentBrand[] | undefined,
): boolean {
  const named = brands?.filter(({ brand }) => !PLACEHOLDER_BRAND.test(brand));
  return !!named?.length && named.every(({ brand }) => brand === 'Chromium');
}

/**
 * Whether the browser can offer passkeys in a field's autofill list. Embedded
 * Chromium claims it can, but has no such list and opens the system's passkey
 * dialog instead, without anyone having asked for it.
 */
export async function supportsPasskeyAutofill(): Promise<boolean> {
  const { userAgentData } = navigator as Navigator & {
    userAgentData?: { brands: UserAgentBrand[] };
  };
  if (isEmbeddedChromium(userAgentData?.brands)) return false;
  return browserSupportsWebAuthnAutofill();
}
