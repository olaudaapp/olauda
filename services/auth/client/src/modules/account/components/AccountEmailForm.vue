<script setup lang="ts">
import { useTemplateRef, watchPostEffect } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import type { AccountActionStateDto } from '@/api/schema';
import { useChangeEmail } from '@/modules/account/composables/useChangeEmail';

const props = defineProps<{
  state: AccountActionStateDto;
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  done: [];
  cancel: [];
  /** The confirmation of who the user is lapsed while the page was open. */
  unconfirmed: [];
}>();

const { t } = useI18n();

const {
  step,
  email,
  address,
  code,
  submitting,
  resending,
  resendCooldown,
  error,
  errors,
  clearFieldError,
  sendCode,
  resend,
  confirm,
  back,
} = useChangeEmail(
  () => props.state.email,
  () => emit('done'),
  () => emit('unconfirmed'),
  props.handleFailure,
);

const input = useTemplateRef<{ focus: () => void }>('input');
watchPostEffect(() => input.value?.focus());
</script>

<template>
  <BaseForm
    v-if="step === 'address'"
    key="address"
    :submit="sendCode"
    :cancel="() => emit('cancel')"
    :loading="submitting"
    :error="error"
  >
    <template #content>
      <p class="m-0! text-sm/relaxed text-on-ghost-muted">
        {{ t('account.email.description') }}
      </p>
      <BaseFormGroup id="new-email" :error="errors.email">
        <BaseLabel for="new-email">
          {{ t('account.fields.new_email') }}
        </BaseLabel>
        <BaseInput
          id="new-email"
          ref="input"
          v-model="email"
          type="email"
          autocomplete="email"
          :placeholder="t('auth.fields.email.placeholder')"
          :aria-describedby="errors.email ? 'new-email-error' : undefined"
          @input="clearFieldError('email')"
        />
      </BaseFormGroup>
    </template>

    <template #action-text>{{ t('auth.actions.send_code') }}</template>
  </BaseForm>

  <BaseForm
    v-else
    key="code"
    :submit="confirm"
    :cancel="() => emit('cancel')"
    :loading="submitting"
    :error="error"
  >
    <template #content>
      <i18n-t
        keypath="auth.confirm_email.description"
        tag="p"
        class="m-0! text-sm/relaxed text-on-ghost-muted"
      >
        <template #email>
          <span class="font-medium text-on-ghost wrap-anywhere">
            {{ address }}
          </span>
        </template>
      </i18n-t>

      <BaseFormGroup id="new-email-code" :error="errors.code">
        <BaseCodeInput
          id="new-email-code"
          ref="input"
          v-model="code"
          :aria-label="t('auth.fields.code')"
          :invalid="!!errors.code || !!error"
          :aria-describedby="errors.code ? 'new-email-code-error' : undefined"
          @input="clearFieldError('code')"
          @complete="confirm"
        />
      </BaseFormGroup>

      <div class="flex justify-center">
        <BaseButton
          type="button"
          variant="ghost"
          size="sm"
          :loading="resending"
          :disabled="submitting || resending || resendCooldown > 0"
          @click="resend"
        >
          {{
            resendCooldown > 0
              ? t('auth.actions.resend_code_in', { seconds: resendCooldown })
              : t('auth.actions.resend_code')
          }}
        </BaseButton>
      </div>
    </template>

    <template #secondary-action>
      <BaseButton
        type="button"
        surface
        variant="ghost"
        form
        :disabled="submitting"
        @click="back"
      >
        {{ t('common.actions.back') }}
      </BaseButton>
    </template>

    <template #action-text>{{ t('account.titles.email') }}</template>
  </BaseForm>
</template>
