<script setup lang="ts">
import { onMounted } from 'vue';
import AuthProviderSignUpModal from '@/modules/auth/components/AuthProviderSignUpModal.vue';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import {
  continueAuthorization,
  rememberAuthorizationRequest,
} from '@/modules/auth/utils/authorization';

const {
  showSignUpModal,
  signUpProvider,
  handleProviderReturn,
  closeSignUpModal,
} = useProviderSignIn();

// Read from the landing URL before the router rewrites it.
rememberAuthorizationRequest();

// index.html paints this screen before the bundle loads.
function removeInitialLoadingScreen() {
  document.getElementById('initial-loading-screen')?.remove();
}

onMounted(() => {
  handleProviderReturn();
  requestAnimationFrame(removeInitialLoadingScreen);
});
</script>

<template>
  <div class="flex flex-col min-h-dvh">
    <router-view />

    <AuthProviderSignUpModal
      :open="showSignUpModal"
      :provider="signUpProvider"
      @signed-up="continueAuthorization"
      @cancel="closeSignUpModal"
    />
    <BaseToast />
  </div>
</template>
