<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Provider } from '@/api/schema';
import AuthTermsCheckbox from './AuthTermsCheckbox.vue';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { PROVIDER_ICONS } from '@/modules/auth/utils/providers';

const props = defineProps<{
  /** The provider whose sign-up waits for the terms; closed without one. */
  provider: Provider | null;
}>();

const emit = defineEmits<{
  (e: 'signed-up'): void;
  (e: 'cancel'): void;
}>();

const TEXT_KEYS: Record<Provider, { title: string; description: string }> = {
  google: {
    title: 'auth.google_sign_up.title',
    description: 'auth.google_sign_up.description',
  },
  apple: {
    title: 'auth.apple_sign_up.title',
    description: 'auth.apple_sign_up.description',
  },
};

const { t } = useI18n();
const { signUp } = useProviderSignIn();

// Kept while the modal closes, so its text doesn't change on the way out.
const shown = ref<Provider>(props.provider ?? 'google');
const acceptedTerms = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

watch(
  () => props.provider,
  (provider) => {
    if (!provider) return;
    shown.value = provider;
    acceptedTerms.value = false;
    errorMsg.value = '';
  },
);

async function submit() {
  if (!acceptedTerms.value || submitting.value) return;
  submitting.value = true;
  errorMsg.value = '';

  const result = await signUp(shown.value);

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
    :open="!!provider"
    :submit="submit"
    :loading="submitting"
    :error="errorMsg"
    :requirement="acceptedTerms"
    :close-button="false"
    @cancel="emit('cancel')"
  >
    <template #title>{{ t(TEXT_KEYS[shown].title) }}</template>

    <template #content>
      <div class="flex flex-col items-center my-4 text-on-ghost">
        <component :is="PROVIDER_ICONS[shown]" :size="40" />
      </div>

      <div class="text-sm text-on-ghost-muted">
        {{ t(TEXT_KEYS[shown].description) }}
      </div>

      <AuthTermsCheckbox v-model="acceptedTerms" class="mb-4" />
    </template>

    <template #action-text>
      {{ t('auth.actions.create_account') }}
    </template>
  </BaseModal>
</template>
