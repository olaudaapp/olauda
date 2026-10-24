<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { AccountActionStateDto, IdentityProvider } from '@/api/schema';
import AuthAppleIcon from '@/modules/auth/components/AuthAppleIcon.vue';
import AuthGoogleIcon from '@/modules/auth/components/AuthGoogleIcon.vue';
import AuthSecondFactorInput from '@/modules/auth/components/AuthSecondFactorInput.vue';
import { useAccountConfirm } from '@/modules/account/composables/useAccountConfirm';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';

const props = defineProps<{
  state: AccountActionStateDto;
  /** Answers a failure the whole page handles, such as an expired action. */
  handleFailure: (err: unknown) => Promise<boolean>;
}>();

const emit = defineEmits<{
  confirmed: [];
  cancel: [];
}>();

const { t } = useI18n();

const {
  methods,
  secondFactorAfter,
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
} = useAccountConfirm(
  () => props.state,
  () => emit('confirmed'),
  props.handleFailure,
);

const offersPassword = computed(
  () => !secondFactorOnly.value && methods.value.password,
);
const offersOthers = computed(
  () =>
    !secondFactorOnly.value &&
    (passkeysUsable.value || methods.value.google || methods.value.apple),
);

const SECOND_FACTOR_KEYS: Record<IdentityProvider, string> = {
  google: 'account.confirm.second_factor_after_google',
  apple: 'account.confirm.second_factor_after_apple',
};

const submit = computed(() => {
  if (secondFactorOnly.value) return confirmSecondFactor;
  return offersPassword.value ? confirmWithPassword : undefined;
});
const requirement = computed(() =>
  secondFactorOnly.value ? !!proof.value : passwordReady.value,
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="m-0! text-sm/relaxed text-on-ghost-muted">
      {{
        secondFactorAfter
          ? t(SECOND_FACTOR_KEYS[secondFactorAfter])
          : t('account.confirm.description')
      }}
    </p>

    <div v-if="offersOthers" class="flex flex-col gap-2">
      <BaseButton
        v-if="passkeysUsable"
        type="button"
        variant="action"
        full
        :icon="passkeyIcon"
        :disabled="submitting"
        @click="confirmWithPasskey"
      >
        {{ t('auth.actions.confirm_with_passkey') }}
      </BaseButton>
      <BaseButton
        v-if="methods.google"
        type="button"
        surface
        variant="ghost"
        full
        :icon="AuthGoogleIcon"
        :disabled="submitting"
        @click="confirmWithProvider('google')"
      >
        {{ t('account.actions.confirm_with_google') }}
      </BaseButton>
      <BaseButton
        v-if="methods.apple"
        type="button"
        surface
        variant="ghost"
        full
        :icon="AuthAppleIcon"
        :disabled="submitting"
        @click="confirmWithProvider('apple')"
      >
        {{ t('account.actions.confirm_with_apple') }}
      </BaseButton>
    </div>

    <p
      v-if="offersOthers && offersPassword"
      class="m-0! text-center text-sm text-on-ghost-muted"
    >
      {{ t('auth.or') }}
    </p>

    <BaseForm
      v-if="submit"
      :submit="submit"
      :cancel="() => emit('cancel')"
      :loading="submitting"
      :requirement="requirement"
      :error="error"
    >
      <template #content>
        <AuthSecondFactorInput
          v-if="secondFactorOnly"
          id="confirm-second-factor"
          v-model="secondFactor"
          :invalid="!!error"
          autofocus
          @input="error = ''"
          @complete="confirmSecondFactor"
        />

        <template v-else>
          <BaseFormGroup id="confirm-password">
            <BaseLabel for="confirm-password">
              {{ t('auth.fields.password') }}
            </BaseLabel>
            <BaseInput
              id="confirm-password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              @input="error = ''"
            />
          </BaseFormGroup>

          <div v-if="methods.twoFactor" class="flex flex-col gap-2">
            <p class="m-0! text-sm/relaxed text-on-ghost-muted">
              {{ t('account.confirm.second_factor') }}
            </p>
            <AuthSecondFactorInput
              id="confirm-password-second-factor"
              v-model="secondFactor"
              :invalid="!!error"
              @input="error = ''"
            />
          </div>
        </template>
      </template>

      <template #action-text>{{ t('common.actions.confirm') }}</template>
    </BaseForm>

    <template v-else>
      <BaseFormContent :error="error" />
      <BaseButton
        type="button"
        surface
        variant="ghost"
        full
        @click="emit('cancel')"
      >
        {{ t('common.actions.cancel') }}
      </BaseButton>
    </template>
  </div>
</template>
