<script setup lang="ts">
import { computed, useTemplateRef, watchPostEffect } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import AuthCenteredModal from '@/modules/auth/components/AuthCenteredModal.vue';
import AuthUsernameField from '@/modules/auth/components/AuthUsernameField.vue';
import {
  type ForgotPasswordStep,
  useForgotPassword,
} from '@/modules/auth/composables/useForgotPassword';

const router = useRouter();
const { t } = useI18n();
const toast = useToast();

const {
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
} = useForgotPassword(emailFromLink(), onPasswordReset);

const stepInput = useTemplateRef<{ focus: () => void }>('stepInput');
watchPostEffect(() => stepInput.value?.focus());

const titles = computed<Record<ForgotPasswordStep, string>>(() => ({
  email: t('auth.reset_password.title'),
  code: t('auth.reset_password.code.title'),
  password: t('auth.reset_password.password.title'),
}));

const submitLabel = computed(() => {
  if (step.value === 'code') return t('auth.actions.verify_code');
  if (step.value === 'password') {
    return t('auth.actions.set_password');
  }
  return cooldownSeconds.value > 0
    ? t('auth.actions.resend_code_in', {
        seconds: cooldownSeconds.value,
      })
    : t('auth.actions.send_code');
});

const resendLabel = computed(() =>
  cooldownSeconds.value > 0
    ? t('auth.actions.resend_code_in', {
        seconds: cooldownSeconds.value,
      })
    : t('auth.actions.resend_code'),
);

// Signed-in users arrive from their account settings with their address.
function emailFromLink(): string {
  const email = router.currentRoute.value.query.email;
  return typeof email === 'string' ? email : '';
}

function exitPage() {
  return router.push({ name: 'login' });
}

function leave() {
  if (!submitting.value) void exitPage();
}

// A reset ends every session of the account, so its owner signs in anew.
async function onPasswordReset() {
  toast(t('auth.success.reset_password'));
  await exitPage();
}
</script>

<template>
  <AuthCenteredModal
    :title="titles[step]"
    :close-on-backdrop="false"
    @close="leave"
  >
    <BaseForm
      :submit="submit"
      :cancel="leave"
      :error="error"
      :loading="submitting"
      :requirement="step !== 'email' || cooldownSeconds === 0"
    >
      <template #content>
        <template v-if="step === 'email'">
          <p class="mx-0! my-0!">
            {{ t('auth.reset_password.description') }}
          </p>
          <BaseFormGroup id="reset-email" :error="errors.email">
            <BaseLabel for="reset-email">
              {{ t('auth.fields.email.label') }}
            </BaseLabel>
            <BaseInput
              id="reset-email"
              ref="stepInput"
              v-model="email"
              :placeholder="t('auth.fields.email.placeholder')"
              type="email"
              autocomplete="username"
              required
              :aria-describedby="errors.email ? 'reset-email-error' : undefined"
              @input="clearFieldError('email')"
            />
          </BaseFormGroup>
        </template>

        <template v-else-if="step === 'code'">
          <p class="mx-0! my-0!">
            {{ t('auth.reset_password.code.description') }}
          </p>
          <BaseFormGroup id="reset-code" :error="errors.code">
            <BaseCodeInput
              id="reset-code"
              ref="stepInput"
              v-model="code"
              :aria-label="t('auth.fields.code')"
              :invalid="!!errors.code"
              required
              :aria-describedby="errors.code ? 'reset-code-error' : undefined"
              @input="clearFieldError('code')"
              @complete="submit"
            />
          </BaseFormGroup>
          <BaseButton
            type="button"
            :loading="resending"
            :disabled="submitting || cooldownSeconds > 0"
            @click="resendCode"
          >
            {{ resendLabel }}
          </BaseButton>
        </template>

        <template v-else>
          <p class="mx-0! my-0!">
            {{ t('auth.reset_password.password.description') }}
          </p>
          <AuthUsernameField :email="email" />
          <BaseFormGroup id="reset-password" :error="errors.password">
            <BaseLabel for="reset-password">
              {{ t('auth.fields.new_password.label') }}
            </BaseLabel>
            <BaseInput
              id="reset-password"
              ref="stepInput"
              v-model="password"
              :placeholder="t('auth.fields.new_password.placeholder')"
              type="password"
              autocomplete="new-password"
              required
              :aria-describedby="
                errors.password ? 'reset-password-error' : undefined
              "
              @input="clearFieldError('password')"
            />
          </BaseFormGroup>
        </template>
      </template>

      <template v-if="step === 'code'" #secondary-action>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          form
          :disabled="submitting"
          @click="backToEmail"
        >
          {{ t('common.actions.back') }}
        </BaseButton>
      </template>

      <template #action-text>
        {{ submitLabel }}
      </template>
    </BaseForm>
  </AuthCenteredModal>
</template>
