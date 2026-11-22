import { computed, reactive, ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage, apiErrorStatus } from '@/api/errors';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import { useCooldown } from './useCooldown';
import type { ForgotPasswordErrors } from '@/modules/auth/types';
import {
  EMAIL_CODE_LENGTH,
  RESEND_COOLDOWN_MS,
} from '@/modules/auth/utils/emailCode';
import { isStrongPassword } from '@/modules/auth/utils/password';

const BAD_REQUEST = 400;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ForgotPasswordStep = 'email' | 'code' | 'password';

export function useForgotPassword(
  initialEmail: string,
  onReset: () => Promise<void>,
) {
  const { t } = useI18n();
  // Every request replaces the previous code and sends another email, so a
  // client-side pause keeps impatient users from invalidating codes in flight.
  const cooldown = useCooldown(RESEND_COOLDOWN_MS);

  const step = ref<ForgotPasswordStep>('email');
  const email = ref(initialEmail);
  const code = ref('');
  const password = ref('');
  const submitting = ref(false);
  const resending = ref(false);
  const error = ref('');
  const errors = reactive<ForgotPasswordErrors>({});
  const cooldownEmail = ref('');
  let resetToken = '';

  const normalizedEmail = computed(() => email.value.trim().toLowerCase());

  const cooldownSeconds = computed(() =>
    cooldownEmail.value === normalizedEmail.value
      ? cooldown.secondsLeft.value
      : 0,
  );

  function clearErrors() {
    error.value = '';
    Object.assign(errors, {
      email: undefined,
      code: undefined,
      password: undefined,
    });
  }

  function clearFieldError(field: keyof ForgotPasswordErrors) {
    errors[field] = undefined;
    error.value = '';
  }

  /** Runs one request at a time; `busy` shows on the control that started it. */
  async function guarded(busy: Ref<boolean>, action: () => Promise<void>) {
    if (submitting.value || resending.value) return;
    clearErrors();
    busy.value = true;
    try {
      await action();
    } finally {
      busy.value = false;
    }
  }

  async function requestCode() {
    if (!EMAIL_PATTERN.test(normalizedEmail.value)) {
      errors.email = t('auth.errors.email_invalid');
      return;
    }
    if (cooldownSeconds.value > 0) return;
    try {
      await unwrap(
        api.POST('/auth/forgot', {
          body: { email: normalizedEmail.value },
        }),
      );
      cooldownEmail.value = normalizedEmail.value;
      cooldown.start();
      code.value = '';
      step.value = 'code';
    } catch (e: unknown) {
      error.value = apiErrorMessage(e, t('auth.errors.send_code'));
    }
  }

  async function verifyCode() {
    if (code.value.length !== EMAIL_CODE_LENGTH) {
      errors.code = t('auth.errors.code_missing');
      return;
    }
    try {
      ({ resetToken } = await unwrap(
        api.POST('/auth/reset/verify', {
          body: { email: normalizedEmail.value, code: code.value },
        }),
      ));
      step.value = 'password';
    } catch (e: unknown) {
      error.value = authErrorMessage(e, t('auth.errors.code_invalid'));
    }
  }

  function validatePassword(): boolean {
    errors.password = isStrongPassword(password.value)
      ? undefined
      : t('auth.errors.new_password_too_short');
    return !errors.password;
  }

  function startOverExpired() {
    resetToken = '';
    step.value = 'email';
    error.value = t('auth.errors.reset_expired');
  }

  async function resetPassword() {
    if (!validatePassword()) return;
    if (!resetToken) {
      startOverExpired();
      return;
    }
    try {
      await unwrap(
        api.POST('/auth/reset', {
          body: { resetToken, password: password.value },
        }),
      );
    } catch (e: unknown) {
      // The password passed the same checks as on the server, so a refusal
      // means the reset token ran out.
      if (apiErrorStatus(e) === BAD_REQUEST) startOverExpired();
      else error.value = apiErrorMessage(e, t('auth.errors.reset_password'));
      return;
    }
    await onReset();
  }

  const stepActions: Record<ForgotPasswordStep, () => Promise<void>> = {
    email: requestCode,
    code: verifyCode,
    password: resetPassword,
  };

  function submit() {
    return guarded(submitting, stepActions[step.value]);
  }

  function resendCode() {
    return guarded(resending, requestCode);
  }

  function backToEmail() {
    step.value = 'email';
    code.value = '';
    clearErrors();
  }

  return {
    step,
    email,
    code,
    password,
    submitting,
    resending,
    error,
    errors,
    cooldownSeconds,
    clearFieldError,
    submit,
    resendCode,
    backToEmail,
  };
}
