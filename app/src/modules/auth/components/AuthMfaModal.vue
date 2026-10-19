<script setup lang="ts">
import { computed, useTemplateRef, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import AuthCenteredModal from './AuthCenteredModal.vue';
import AuthSecondFactorInput from './AuthSecondFactorInput.vue';
import { useMfa } from '@/modules/auth/composables/useMfa';
import { useMfaVerify } from '@/modules/auth/composables/useMfaVerify';
import { useMfaPasskey } from '@/modules/auth/composables/useMfaPasskey';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';

const props = defineProps<{
  passkeyAvailable: boolean;
}>();

const emit = defineEmits<{
  verified: [];
  cancelled: [];
  expired: [];
}>();

const { t } = useI18n();
const { cancelMfaLogin } = useMfa();

const { secondFactor, submitting, error, complete, submit, clearError } =
  useMfaVerify({
    onVerified: () => emit('verified'),
    onExpired: () => emit('expired'),
  });

const {
  supported: passkeysSupported,
  verifying: passkeyVerifying,
  error: passkeyError,
  verifyWithPasskey,
  clearError: clearPasskeyError,
} = useMfaPasskey({
  onVerified: () => emit('verified'),
  onExpired: () => emit('expired'),
});

const offersPasskey = computed(
  () => props.passkeyAvailable && passkeysSupported,
);
const busy = computed(() => submitting.value || passkeyVerifying.value);

function clearErrors() {
  clearError();
  clearPasskeyError();
}

async function submitCode() {
  clearPasskeyError();
  await submit();
}

async function confirmWithPasskey() {
  clearError();
  await verifyWithPasskey();
}

const codeInput = useTemplateRef<{ focus: () => void }>('codeInput');
onMounted(() => codeInput.value?.focus());

async function cancel() {
  if (busy.value) return;
  await cancelMfaLogin();
  emit('cancelled');
}
</script>

<template>
  <AuthCenteredModal
    :title="t('auth.two_factor.title')"
    :close-on-backdrop="false"
    @close="cancel"
  >
    <BaseForm
      :submit="submitCode"
      :cancel="cancel"
      :error="error || passkeyError"
      :loading="busy"
      :requirement="complete"
    >
      <template #content>
        <p class="m-0! mb-4!">
          {{
            secondFactor.mode === 'code'
              ? t('auth.two_factor.description')
              : t('auth.two_factor.description_recovery')
          }}
        </p>
        <!-- Authenticator codes are typed or pasted in one go, so a complete
             code submits without an extra click. -->
        <AuthSecondFactorInput
          id="mfa-code"
          ref="codeInput"
          v-model="secondFactor"
          :invalid="!!error"
          @input="clearErrors"
          @complete="submitCode"
        />
        <p class="m-0! mt-4! text-sm! text-on-ghost-muted">
          {{ t('auth.two_factor.support') }}
          <a
            href="mailto:contact@olauda.com"
            class="text-on-ghost underline hover:opacity-75 transition-opacity"
          >
            {{ t('auth.actions.contact_support') }}
          </a>
        </p>
      </template>
    </BaseForm>
    <template v-if="offersPasskey">
      <div class="flex items-center gap-2 my-4">
        <div class="flex-1 h-px bg-ghost-border" />
        <span class="text-xs text-on-ghost-muted">
          {{ t('auth.or') }}
        </span>
        <div class="flex-1 h-px bg-ghost-border" />
      </div>
      <BaseButton
        type="button"
        surface
        variant="ghost"
        class="w-full justify-center"
        :icon="passkeyIcon"
        :loading="passkeyVerifying"
        :disabled="busy"
        @click="confirmWithPasskey"
      >
        {{ t('auth.actions.confirm_with_passkey') }}
      </BaseButton>
    </template>
  </AuthCenteredModal>
</template>
