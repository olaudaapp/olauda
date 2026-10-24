import { computed, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage, retryAfterMinutes } from '@/api/errors';
import type { MfaSetupDto } from '@/api/schema';
import { useQrCode } from '@/common/composables/useQrCode';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

/**
 * Turns on two-factor authentication: a new secret for the authenticator
 * app, valid until a code from it confirms the setup. The recovery codes
 * that come back are shown only this once.
 */
export function useTwoFactorSetup(
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();

  const setup = ref<MfaSetupDto | null>(null);
  const { qrCodeUrl } = useQrCode(() => setup.value?.otpauthUrl ?? null);
  const code = ref('');
  const loading = ref(false);
  const error = ref('');
  const recoveryCodes = ref<string[] | null>(null);
  const now = ref(Date.now());

  const timer = setInterval(() => {
    now.value = Date.now();
  }, SECOND_MS);
  onUnmounted(() => clearInterval(timer));

  /** Grouped in fours, for typing into an authenticator app by hand. */
  const formattedSecret = computed(
    () => setup.value?.secret.match(/.{1,4}/g)?.join(' ') ?? '',
  );
  const msLeft = computed(() =>
    setup.value ? new Date(setup.value.expiresAt).getTime() - now.value : 0,
  );
  const expired = computed(() => !!setup.value && msLeft.value <= 0);
  const remainingTime = computed(() => {
    const minutes = Math.floor(msLeft.value / MINUTE_MS);
    const seconds = Math.floor((msLeft.value % MINUTE_MS) / SECOND_MS);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  });

  async function start(): Promise<void> {
    loading.value = true;
    error.value = '';
    code.value = '';
    try {
      setup.value = await unwrap(
        api.POST('/auth/account-action/two-factor/setup'),
      );
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      error.value = apiErrorMessage(
        err,
        t('account.errors.start_two_factor_setup'),
      );
    } finally {
      loading.value = false;
    }
  }

  function activationError(err: unknown): string {
    switch (apiErrorCode(err)) {
      case 'INVALID_SECOND_FACTOR':
        return t('auth.errors.code_invalid');
      case 'MFA_LOCKED':
        return t('auth.errors.two_factor_locked', retryAfterMinutes(err));
      default:
        return apiErrorMessage(err, t('account.errors.turn_on_two_factor'));
    }
  }

  async function activate(): Promise<void> {
    if (code.value.length !== 6 || loading.value) return;
    if (expired.value) {
      error.value = t('account.errors.two_factor_setup_expired');
      return;
    }

    loading.value = true;
    error.value = '';
    try {
      const result = await unwrap(
        api.POST('/auth/account-action/two-factor/activate', {
          body: { code: code.value },
        }),
      );
      recoveryCodes.value = result.recoveryCodes;
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      error.value = activationError(err);
      code.value = '';
    } finally {
      loading.value = false;
    }
  }

  return {
    setup,
    qrCodeUrl,
    formattedSecret,
    remainingTime,
    expired,
    code,
    loading,
    error,
    recoveryCodes,
    start,
    activate,
  };
}
