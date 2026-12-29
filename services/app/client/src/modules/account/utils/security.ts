/** With this many unused codes or fewer, the user is nudged to create new ones. */
const LOW_RECOVERY_CODES = 3;

export const areRecoveryCodesLow = (left: number | null | undefined): boolean =>
  typeof left === 'number' && left <= LOW_RECOVERY_CODES;

/** Brand names, the same in every language. */
export const PROVIDER_NAMES: Partial<Record<string, string>> = {
  google: 'Google',
  apple: 'Apple',
};
