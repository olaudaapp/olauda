<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref, watch } from 'vue';
import { useGoogleSignIn } from '@/modules/auth/composables/useGoogleSignIn';
import { useToast } from '@/common/composables/useToast';
import {
  continueAuthorization,
  rememberAuthorizationRequest,
} from '@/modules/auth/utils/authorization';

// Overlays stay out of the entry chunk until first shown.
const AuthGoogleSignUpModal = defineAsyncComponent(
  () => import('@/modules/auth/components/AuthGoogleSignUpModal.vue'),
);
const BaseToast = defineAsyncComponent(
  () => import('@/common/components/BaseToast.vue'),
);

const { showSignUpModal, handleGoogleReturn, closeSignUpModal } =
  useGoogleSignIn();
const toast = useToast();

const signUpModalMounted = ref(showSignUpModal.value);
const toastMounted = ref(toast.toasts.length > 0);

if (!signUpModalMounted.value) {
  const stop = watch(showSignUpModal, (open) => {
    if (!open) return;
    signUpModalMounted.value = true;
    stop();
  });
}

if (!toastMounted.value) {
  const stop = watch(
    () => toast.toasts.length,
    (count) => {
      if (count === 0) return;
      toastMounted.value = true;
      stop();
    },
  );
}

// Read from the landing URL before the router rewrites it.
rememberAuthorizationRequest();

// index.html paints this screen before the bundle loads.
function removeInitialLoadingScreen() {
  document.getElementById('initial-loading-screen')?.remove();
}

onMounted(() => {
  handleGoogleReturn();
  requestAnimationFrame(removeInitialLoadingScreen);
});
</script>

<template>
  <div class="flex flex-col min-h-dvh">
    <router-view />

    <AuthGoogleSignUpModal
      v-if="signUpModalMounted"
      :open="showSignUpModal"
      @signed-up="continueAuthorization"
      @cancel="closeSignUpModal"
    />
    <BaseToast v-if="toastMounted" />
  </div>
</template>
