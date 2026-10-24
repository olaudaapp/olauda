import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorStatus } from '@/api/errors';
import type { SetPasswordErrors } from '@/modules/account/types';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import { EMAIL_CODE_LENGTH } from '@/modules/auth/utils/emailCode';
import { isStrongPassword } from '@/modules/auth/utils/password';

const BAD_REQUEST = 400;

type SetPasswordStep = 'request' | 'confirm';

/**
 * A passwordless account sets its first password by proving control of its
 * email with a code, without the side effects of a password reset.
 */
export function useSetPassword(
  onSuccess: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();

  const step = ref<SetPasswordStep>('request');
  const code = ref('');
  const newPassword = ref('');
  const submitting = ref(false);
  const error = ref('');
  const errors = reactive<SetPasswordErrors>({});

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

  async function requestCode() {
    await unwrap(api.POST('/auth/account-action/password/code'));
    step.value = 'confirm';
  }

  async function setPassword() {
    if (!validate()) return;
    await unwrap(
      api.POST('/auth/account-action/password/first', {
        body: { code: code.value, newPassword: newPassword.value },
      }),
    );
    onSuccess();
  }

  async function submit() {
    if (submitting.value) return;
    error.value = '';
    submitting.value = true;
    const requesting = step.value === 'request';
    try {
      await (requesting ? requestCode() : setPassword());
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      if (requesting) {
        error.value = authErrorMessage(err, t('auth.errors.send_code'));
      } else {
        // The password passed the same checks as on the server, so a
        // refusal without a reason is about the code.
        error.value =
          apiErrorStatus(err) === BAD_REQUEST && !apiErrorCode(err)
            ? t('auth.errors.code_invalid')
            : authErrorMessage(err, t('account.errors.set_password'));
      }
    } finally {
      submitting.value = false;
    }
  }

  return {
    step,
    code,
    newPassword,
    submitting,
    error,
    errors,
    clearFieldError,
    submit,
  };
}
