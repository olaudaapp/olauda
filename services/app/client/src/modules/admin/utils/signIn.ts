import type { AdminUserDetails } from '@/modules/admin/types';
import { plural } from './format';

type SignIn = NonNullable<AdminUserDetails['signIn']>;

const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  google: 'Google',
  apple: 'Apple',
};

/** Every way into an account: “Password, Google, 2 passkeys”. */
export function signInMethods({
  hasPassword,
  providers,
  passkeyCount,
}: SignIn): string {
  const methods = [
    ...(hasPassword ? ['Password'] : []),
    ...providers.map((provider) => PROVIDER_LABELS[provider] ?? provider),
    ...(passkeyCount ? [plural(passkeyCount, 'passkey')] : []),
  ];
  return methods.join(', ') || 'None';
}

/** Whether a second factor is asked for, and how many ways around it are left. */
export function twoFactorState({
  mfaEnabled,
  recoveryCodesLeft,
}: SignIn): string {
  return mfaEnabled
    ? `On, ${plural(recoveryCodesLeft, 'recovery code')} left`
    : 'Off';
}
