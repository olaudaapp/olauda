<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { isNativeApp } from '@/api/platform';
import { toastError } from '@/api/toastError';
import { startSignIn } from '@/modules/auth/utils/signIn';

const { t } = useI18n();
const route = useRoute();
const opening = ref<'sign-in' | 'sign-up' | null>(null);

// The web app leaves for the auth client as soon as this page is entered; the
// native apps stay here, because the system browser can be closed without
// signing in.
async function open(choice: 'sign-in' | 'sign-up'): Promise<void> {
  opening.value = choice;
  try {
    await startSignIn({ signUp: choice === 'sign-up' });
  } catch (err: unknown) {
    toastError(err, t('auth.errors.sign_in'));
  } finally {
    opening.value = null;
  }
}

// Whoever chose to sign up, such as from an invite, needn't choose again.
watch(
  () => route.name,
  (name) => {
    if (isNativeApp && name === 'register') void open('sign-up');
  },
  { immediate: true },
);
</script>

<template>
  <div v-if="isNativeApp" class="flex w-full max-w-105 flex-col gap-2">
    <div class="text-center mb-8">
      <h1 class="text-center">{{ t('auth.sign_in.title') }}</h1>
      <p class="type-secondary mt-2">
        {{ t('auth.sign_in.description') }}
      </p>
    </div>

    <!-- TODO: Sign in with Apple, which App Store review requires next to
         Google, comes later and goes here. -->
    <BaseButton
      variant="action"
      class="w-full justify-center"
      :loading="opening === 'sign-in'"
      @click="open('sign-in')"
    >
      {{ t('auth.actions.sign_in') }}
    </BaseButton>
    <BaseButton
      surface
      variant="ghost"
      class="w-full justify-center"
      :loading="opening === 'sign-up'"
      @click="open('sign-up')"
    >
      {{ t('auth.actions.sign_up') }}
    </BaseButton>
  </div>

  <BaseSpinner v-else size="40px" />
</template>
