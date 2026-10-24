import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage, retryAfterMinutes } from '@/api/errors';
import type { ChangePasswordErrors } from '@/modules/account/types';
import { isStrongPassword } from '@/modules/auth/utils/password';

/**
 * Changes the password. The current one proves who the user is, under the
 * same per-account limit as any confirmation.
 */
export function useChangePassword(
  onSuccess: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();

  const currentPassword = ref('');
  const newPassword = ref('');
  const submitting = ref(false);
  const error = ref('');
  const errors = reactive<ChangePasswordErrors>({});

  function clearFieldError(field: keyof ChangePasswordErrors) {
    errors[field] = undefined;
    error.value = '';
  }

  function validate(): boolean {
    errors.current = currentPassword.value
      ? undefined
      : t('account.errors.current_password_missing');

    if (!newPassword.value) {
      errors.new = t('account.errors.new_password_missing');
    } else if (!isStrongPassword(newPassword.value)) {
      errors.new = t('auth.errors.new_password_too_short');
    } else if (currentPassword.value === newPassword.value) {
      errors.new = t('account.errors.new_password_unchanged');
    } else {
      errors.new = undefined;
    }

    return !errors.current && !errors.new;
  }

  async function submit() {
    if (submitting.value) return;
    error.value = '';
    if (!validate()) return;

    submitting.value = true;
    try {
      await unwrap(
        api.POST('/auth/account-action/password', {
          body: {
            currentPassword: currentPassword.value,
            newPassword: newPassword.value,
          },
        }),
      );
      onSuccess();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      switch (apiErrorCode(err)) {
        case 'INCORRECT_PASSWORD':
          errors.current = t('account.errors.password_wrong');
          break;
        case 'REAUTH_LOCKED':
          error.value = t('account.errors.locked', retryAfterMinutes(err));
          break;
        default:
          error.value = apiErrorMessage(
            err,
            t('account.errors.change_password'),
          );
      }
    } finally {
      submitting.value = false;
    }
  }

  return {
    currentPassword,
    newPassword,
    submitting,
    error,
    errors,
    clearFieldError,
    submit,
  };
}
