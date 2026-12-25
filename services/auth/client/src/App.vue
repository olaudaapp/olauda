<script setup lang="ts">
import { defineAsyncComponent, onMounted, ref, watch } from 'vue';
import { setLucideProps } from '@lucide/vue';
import AppRouteAnnouncer from '@/shell/components/AppRouteAnnouncer.vue';
import { useProviderSignIn } from '@/modules/auth/composables/useProviderSignIn';
import { useToast } from '@/common/composables/useToast';
import {
  continueAuthorization,
  rememberAuthorizationRequest,
} from '@/modules/auth/utils/authorization';

// Overlays stay out of the entry chunk until first shown.
const AuthProviderSignUpModal = defineAsyncComponent(
  () => import('@/modules/auth/components/AuthProviderSignUpModal.vue'),
);
const BaseToast = defineAsyncComponent(
  () => import('@/common/components/BaseToast.vue'),
);

const { signUpProvider, handleProviderReturn, closeSignUpModal } =
  useProviderSignIn();
const toast = useToast();

const signUpModalMounted = ref(!!signUpProvider.value);
const toastMounted = ref(toast.toasts.length > 0);
// One weight for every icon that asks for none of its own.
setLucideProps({ strokeWidth: 1.8 });

if (!signUpModalMounted.value) {
  const stop = watch(signUpProvider, (provider) => {
    if (!provider) return;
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
  handleProviderReturn();
  requestAnimationFrame(removeInitialLoadingScreen);
});
</script>

<template>
  <div class="flex flex-col min-h-dvh">
    <AppRouteAnnouncer />
    <router-view />

    <AuthProviderSignUpModal
      v-if="signUpModalMounted"
      :provider="signUpProvider"
      @signed-up="continueAuthorization"
      @cancel="closeSignUpModal"
    />
    <BaseToast v-if="toastMounted" />
  </div>
</template>
