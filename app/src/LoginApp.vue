<script setup lang="ts">
import { onMounted } from 'vue';
import AuthGoogleSignUpModal from '@/modules/auth/components/AuthGoogleSignUpModal.vue';
import { useGoogleSignIn } from '@/modules/auth/composables/useGoogleSignIn';
import {
  continueAuthorization,
  rememberAuthorizationRequest,
} from '@/modules/auth/utils/authorization';

const { showSignUpModal, handleGoogleReturn, closeSignUpModal } =
  useGoogleSignIn();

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
      :open="showSignUpModal"
      @signed-up="continueAuthorization"
      @cancel="closeSignUpModal"
    />
    <BaseToast />
  </div>
</template>
