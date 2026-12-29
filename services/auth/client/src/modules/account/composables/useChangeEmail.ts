import { computed, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorStatus, isReauthDeclined } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import type { ChangeEmailErrors } from '@/modules/account/types';
import { useCooldown } from '@/modules/auth/composables/useCooldown';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  EMAIL_CODE_LENGTH,
  RESEND_COOLDOWN_MS,
} from '@/modules/auth/utils/emailCode';

const BAD_REQUEST = 400;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Changes the account's email address: a code goes to the new address, and
 * entering it proves the mailbox. An address that already has an account is
 * answered like any other, so both take the same steps here.
 */
export function useChangeEmail(
  currentEmail: () => string,
  onSuccess: () => void,
  onUnconfirmed: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();
  const toast = useToast();

  const step = ref<'address' | 'code'>('address');
  const email = ref('');
  const code = ref('');
  const submitting = ref(false);
  const resending = ref(false);
  const error = ref('');
  const errors = reactive<ChangeEmailErrors>({});
  const { secondsLeft, start } = useCooldown(RESEND_COOLDOWN_MS);
  /** The address the latest code went to. Only that code still works. */
  const sentTo = ref('');

  const address = computed(() => email.value.trim().toLowerCase());

  function clearFieldError(field: keyof ChangeEmailErrors) {
    errors[field] = undefined;
    error.value = '';
  }

  function validateAddress(): boolean {
    if (!address.value) {
      errors.email = t('auth.errors.email_missing');
    } else if (!EMAIL_PATTERN.test(address.value)) {
      errors.email = t('auth.errors.email_invalid');
    } else if (address.value === currentEmail()) {
      errors.email = t('account.errors.email_unchanged');
    } else {
      errors.email = undefined;
    }
    return !errors.email;
  }

  async function mailCode(): Promise<boolean> {
    try {
      await unwrap(
        api.POST('/auth/account-action/email/code', {
          body: { email: address.value },
        }),
      );
      sentTo.value = address.value;
      start();
      return true;
    } catch (err: unknown) {
      if (await onFailure(err)) return false;
      if (isReauthDeclined(err)) onUnconfirmed();
      else if (apiErrorCode(err) === 'EMAIL_UNCHANGED') {
        errors.email = t('account.errors.email_unchanged');
        step.value = 'address';
      } else {
        error.value = authErrorMessage(err, t('auth.errors.send_code'));
      }
      return false;
    }
  }

  async function sendCode(): Promise<void> {
    if (submitting.value || !validateAddress()) return;
    error.value = '';
    submitting.value = true;
    // Going back and on again must not use up another mail.
    if (
      (address.value === sentTo.value && secondsLeft.value > 0) ||
      (await mailCode())
    ) {
      code.value = '';
      step.value = 'code';
    }
    submitting.value = false;
  }

  async function resend(): Promise<void> {
    if (submitting.value || resending.value || secondsLeft.value > 0) return;
    error.value = '';
    resending.value = true;
    if (await mailCode()) {
      code.value = '';
      toast(t('account.password.set_up.code_resent'));
    }
    resending.value = false;
  }

  async function confirm(): Promise<void> {
    if (submitting.value) return;
    if (code.value.length !== EMAIL_CODE_LENGTH) {
      errors.code = t('auth.errors.code_missing');
      return;
    }
    error.value = '';
    submitting.value = true;
    try {
      await unwrap(
        api.POST('/auth/account-action/email', {
          body: { email: address.value, code: code.value },
        }),
      );
      onSuccess();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      if (apiErrorCode(err) === 'EMAIL_ALREADY_REGISTERED') {
        errors.email = t('account.errors.email_taken');
        sentTo.value = '';
        step.value = 'address';
      } else {
        // The address passed the same checks as on the server, so a
        // refusal without a reason is about the code.
        error.value =
          apiErrorStatus(err) === BAD_REQUEST && !apiErrorCode(err)
            ? t('auth.errors.code_invalid')
            : authErrorMessage(err, t('account.errors.change_email'));
      }
    } finally {
      submitting.value = false;
    }
  }

  function back() {
    error.value = '';
    errors.code = undefined;
    step.value = 'address';
  }

  return {
    step,
    email,
    address,
    code,
    submitting,
    resending,
    resendCooldown: secondsLeft,
    error,
    errors,
    clearFieldError,
    sendCode,
    resend,
    confirm,
    back,
  };
}
