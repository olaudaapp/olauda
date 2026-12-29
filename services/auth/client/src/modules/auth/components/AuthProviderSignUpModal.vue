<script setup lang="ts">
import { ref, watch } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import type { PendingProviderSignUpDto } from '@/api/schema';
import AuthTermsCheckbox from './AuthTermsCheckbox.vue';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { PROVIDER_ICONS } from '@/modules/auth/utils/providers';

const props = defineProps<{
  /** The sign-up that waits for the terms; closed without one. */
  pending: PendingProviderSignUpDto | null;
}>();

const emit = defineEmits<{
  (e: 'signed-up'): void;
  (e: 'cancel'): void;
}>();

const { t } = useI18n();
const { signUp } = useProviderSignIn();

// Kept while the modal closes, so its text doesn't change on the way out.
const shown = ref(props.pending);
const acceptedTerms = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

watch(
  () => props.pending,
  (pending) => {
    if (!pending) return;
    shown.value = pending;
    acceptedTerms.value = false;
    errorMsg.value = '';
  },
);

async function submit() {
  if (!shown.value || !acceptedTerms.value || submitting.value) return;
  submitting.value = true;
  errorMsg.value = '';

  const result = await signUp(shown.value.provider);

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
    :open="!!pending"
    :submit="submit"
    :loading="submitting"
    :error="errorMsg"
    :requirement="acceptedTerms"
    :close-button="false"
    @cancel="emit('cancel')"
  >
    <template #title>{{ t('auth.provider_sign_up.title') }}</template>

    <template v-if="shown" #content>
      <div class="flex flex-col items-center my-4 text-on-ghost">
        <component :is="PROVIDER_ICONS[shown.provider]" :size="40" />
      </div>

      <i18n-t
        v-if="shown.email"
        keypath="auth.provider_sign_up.description"
        tag="div"
        class="text-sm text-on-ghost-muted"
      >
        <template #email>
          <span class="font-medium text-on-ghost wrap-anywhere">
            {{ shown.email }}
          </span>
        </template>
      </i18n-t>
      <div v-else class="text-sm text-on-ghost-muted">
        {{ t('auth.provider_sign_up.description_hidden') }}
      </div>

      <AuthTermsCheckbox v-model="acceptedTerms" class="mb-4" />
    </template>

    <template #cancel-text>
      {{ t('auth.actions.sign_in_another_way') }}
    </template>

    <template #action-text>
      {{ t('auth.actions.create_account') }}
    </template>
  </BaseModal>
</template>
