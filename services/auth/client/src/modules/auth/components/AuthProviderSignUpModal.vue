<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { IdentityProvider } from '@/api/schema';
import AuthTermsCheckbox from './AuthTermsCheckbox.vue';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { providerIcons } from '@/modules/auth/utils/providers';

const props = defineProps<{
  open: boolean;
  provider: IdentityProvider;
}>();

const emit = defineEmits<{
  (e: 'signed-up'): void;
  (e: 'cancel'): void;
}>();

const DESCRIPTION_KEYS: Record<IdentityProvider, string> = {
  google: 'auth.provider_sign_up.description_google',
  apple: 'auth.provider_sign_up.description_apple',
};

const { t } = useI18n();
const { signUp } = useProviderSignIn();

const acceptedTerms = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    acceptedTerms.value = false;
    errorMsg.value = '';
  },
);

async function submit() {
  if (!acceptedTerms.value || submitting.value) return;
  submitting.value = true;
  errorMsg.value = '';

  const result = await signUp();

  submitting.value = false;

  if (result.ok) {
    emit('signed-up');
  } else {
    errorMsg.value = result.error;
  }
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
    :loading="submitting"
    :error="errorMsg"
    :requirement="acceptedTerms"
    :close-button="false"
    @cancel="emit('cancel')"
  >
    <template #title>{{ t('auth.provider_sign_up.title') }}</template>

    <template #content>
      <div class="flex flex-col items-center my-4">
        <component :is="providerIcons[provider]" :size="40" />
      </div>

      <div class="text-sm text-on-ghost-muted">
        {{ t(DESCRIPTION_KEYS[provider]) }}
      </div>

      <AuthTermsCheckbox v-model="acceptedTerms" class="mb-4" />
    </template>

    <template #action-text>
      {{ t('auth.actions.create_account') }}
    </template>
  </BaseModal>
</template>
