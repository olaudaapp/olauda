import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from '@simplewebauthn/browser';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage, retryAfterMinutes } from '@/api/errors';
import type { AccountActionStateDto, ErrorCode, Provider } from '@/api/schema';
import { usePageRestore } from '@/common/composables/usePageRestore';
import {
  isPasskeyDismissed,
  passkeyErrorMessage,
} from '@/modules/auth/utils/passkeyErrors';
import { requestOptions } from '@/modules/auth/utils/passkeyOptions';
import {
  emptySecondFactor,
  secondFactorProof,
} from '@/modules/auth/utils/secondFactor';

const ERROR_KEYS: Partial<Record<ErrorCode, string>> = {
  INCORRECT_PASSWORD: 'account.errors.password_wrong',
  SECOND_FACTOR_REQUIRED: 'account.errors.second_factor_missing',
  INVALID_SECOND_FACTOR: 'auth.errors.code_invalid',
};

/**
 * Confirms who the user is with any way the account can sign in: the
 * password with the second factor, a passkey, or Google or Apple followed
 * by the second factor. `onConfirmed` runs once the server accepted it, and
 * `onFailure` gets every failure first, so the page can handle an expired
 * action.
 */
export function useAccountConfirm(
  state: MaybeRefOrGetter<AccountActionStateDto>,
  onConfirmed: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();

  const submitting = ref(false);
  const error = ref('');
  const password = ref('');
  const secondFactor = ref(emptySecondFactor());

  const methods = computed(() => toValue(state).methods);
  /** The provider that confirmed the user, while the second factor is due. */
  const secondFactorDueAfter = computed(
    () => toValue(state).secondFactorDueAfter ?? null,
  );
  const secondFactorOnly = computed(() => !!secondFactorDueAfter.value);
  const proof = computed(() => secondFactorProof(secondFactor.value));
  const passkeysUsable = computed(
    () => methods.value.passkeys > 0 && browserSupportsWebAuthn(),
  );
  const passwordReady = computed(
    () =>
      password.value.length > 0 && (!methods.value.twoFactor || !!proof.value),
  );

  function errorMessage(err: unknown, fallbackKey: string): string {
    const code = apiErrorCode(err);
    if (code === 'REAUTH_LOCKED') {
      return t('account.errors.locked', retryAfterMinutes(err));
    }
    if (code === 'MFA_LOCKED') {
      return t('auth.errors.two_factor_locked', retryAfterMinutes(err));
    }
    const key = code ? ERROR_KEYS[code] : undefined;
    return key ? t(key) : apiErrorMessage(err, t(fallbackKey));
  }

  async function attempt(
    request: () => Promise<unknown>,
    fallbackKey: string,
  ): Promise<void> {
    if (submitting.value) return;
    submitting.value = true;
    error.value = '';
    try {
      await request();
      onConfirmed();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      error.value = isPasskeyDismissed(err)
        ? ''
        : errorMessage(err, fallbackKey);
      secondFactor.value = emptySecondFactor(secondFactor.value.mode);
    } finally {
      submitting.value = false;
    }
  }

  const confirmWithPassword = () =>
    attempt(
      () =>
        unwrap(
          api.POST('/auth/account-action/confirm/password', {
            body: {
              password: password.value,
              secondFactor: methods.value.twoFactor ? proof.value : undefined,
            },
          }),
        ),
      'account.errors.confirm',
    );

  const confirmSecondFactor = () =>
    attempt(async () => {
      if (!proof.value) return;
      await unwrap(
        api.POST('/auth/account-action/confirm/second-factor', {
          body: proof.value,
        }),
      );
    }, 'account.errors.confirm');

  async function confirmWithPasskey(): Promise<void> {
    if (submitting.value) return;
    submitting.value = true;
    error.value = '';
    try {
      const challenge = await unwrap(
        api.POST('/auth/account-action/confirm/passkey/start'),
      );
      const credential = await startAuthentication({
        optionsJSON: requestOptions(challenge),
      });
      await unwrap(
        api.POST('/auth/account-action/confirm/passkey/finish', {
          body: { challengeId: challenge.challengeId, credential },
        }),
      );
      onConfirmed();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      if (!isPasskeyDismissed(err)) {
        error.value = passkeyErrorMessage(
          err,
          'auth.errors.confirm_with_passkey',
        );
      }
    } finally {
      submitting.value = false;
    }
  }

  // A full navigation: the server sends the browser to the provider, and the
  // provider back to this page with the result in the query.
  function confirmWithProvider(provider: Provider): void {
    submitting.value = true;
    window.location.assign(`/auth/account-action/confirm/${provider}`);
  }
  usePageRestore(() => {
    submitting.value = false;
  });

  return {
    methods,
    secondFactorDueAfter,
    secondFactorOnly,
    submitting,
    error,
    password,
    secondFactor,
    proof,
    passkeysUsable,
    passwordReady,
    confirmWithPassword,
    confirmWithPasskey,
    confirmWithProvider,
    confirmSecondFactor,
  };
}
