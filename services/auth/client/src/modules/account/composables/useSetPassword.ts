import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorStatus } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import type { SetPasswordErrors } from '@/modules/account/types';
import { useCooldown } from '@/modules/auth/composables/useCooldown';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import { EMAIL_CODE_LENGTH } from '@/modules/auth/utils/emailCode';
import { isStrongPassword } from '@/modules/auth/utils/password';

const BAD_REQUEST = 400;
const RESEND_COOLDOWN_MS = 60_000;

/**
 * A passwordless account sets its first password by proving control of its
 * email with a code, without the side effects of a password reset.
 */
export function useSetPassword(
  onSuccess: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();
  const toast = useToast();

  const codeSent = ref(false);
  const sendingCode = ref(false);
  const code = ref('');
  const newPassword = ref('');
  const submitting = ref(false);
  const error = ref('');
  const errors = reactive<SetPasswordErrors>({});
  const { secondsLeft: resendCooldown, start: startResendCooldown } =
    useCooldown(RESEND_COOLDOWN_MS);

  function clearFieldError(field: keyof SetPasswordErrors) {
    errors[field] = undefined;
    error.value = '';
  }

  function validate(): boolean {
    errors.code =
      code.value.length === EMAIL_CODE_LENGTH
        ? undefined
        : t('auth.errors.code_missing');

    if (!newPassword.value) {
      errors.new = t('account.errors.new_password_missing');
    } else if (!isStrongPassword(newPassword.value)) {
      errors.new = t('auth.errors.new_password_too_short');
    } else {
      errors.new = undefined;
    }

    return !errors.code && !errors.new;
  }

  async function sendCode(isResend = false): Promise<void> {
    if (sendingCode.value) return;
    if (isResend && resendCooldown.value > 0) return;
    error.value = '';
    sendingCode.value = true;
    try {
      await unwrap(api.POST('/auth/account-action/password/code'));
      codeSent.value = true;
      startResendCooldown();
      if (isResend) {
        toast.success(t('account.password.set_up.code_resent'));
      }
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      error.value = authErrorMessage(err, t('auth.errors.send_code'));
    } finally {
      sendingCode.value = false;
    }
  }

  async function submit() {
    if (!codeSent.value) {
      await sendCode(false);
      return;
    }
    if (submitting.value || !validate()) return;
    error.value = '';
    submitting.value = true;
    try {
      await unwrap(
        api.POST('/auth/account-action/password/first', {
          body: { code: code.value, newPassword: newPassword.value },
        }),
      );
      onSuccess();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      // The password passed the same checks as on the server, so a
      // refusal without a reason is about the code.
      error.value =
        apiErrorStatus(err) === BAD_REQUEST && !apiErrorCode(err)
          ? t('auth.errors.code_invalid')
          : authErrorMessage(err, t('account.errors.set_password'));
    } finally {
      submitting.value = false;
    }
  }

  return {
    codeSent,
    sendingCode,
    resendCooldown,
    code,
    newPassword,
    submitting,
    error,
    errors,
    clearFieldError,
    sendCode,
    submit,
  };
}
