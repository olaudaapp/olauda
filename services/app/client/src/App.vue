<script setup lang="ts">
import { defineAsyncComponent, onMounted, onUnmounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { START_LOCATION, useRouter } from 'vue-router';
import { setLucideProps } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useSession } from '@/modules/auth/composables/useSession';
import { useResumeAfterShutdown } from '@/modules/auth/composables/useResumeAfterShutdown';
import { markShutDown } from '@/modules/auth/utils/sessionQueries';
import { useOAuth } from '@/modules/auth/composables/useOAuth';
import {
  markGroupBanned,
  markGroupMuted,
} from '@/modules/groups/composables/useGroups';
import { saveLoginReturn } from '@/modules/auth/utils/loginReturn';
import AppConnectionStatus from '@/shell/components/AppConnectionStatus.vue';
import AppLoadingBar from '@/shell/components/AppLoadingBar.vue';
import AppModalHost from '@/shell/components/AppModalHost.vue';
import AppRouteAnnouncer from '@/shell/components/AppRouteAnnouncer.vue';
import { provideGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { useLiveUpdates } from '@/shell/composables/useLiveUpdates';
import { useNativeShell } from '@/shell/composables/useNativeShell';
import { appLinkLocation } from '@/shell/utils/appLinks';
import { useToast } from '@/common/composables/useToast';
import api, { unwrap } from '@/api/client';
import { isNativeApp } from '@/api/platform';

// Rarely shown or interaction-triggered overlays stay out of the entry chunk.
const AppStatusScreen = defineAsyncComponent(
  () => import('@/shell/components/AppStatusScreen.vue'),
);
const BaseToast = defineAsyncComponent(
  () => import('@/common/components/BaseToast.vue'),
);

const router = useRouter();
const userStore = useUserStore();
const { user } = storeToRefs(userStore);
const { isAuthReady, isApiUnreachable, checkAuthStatus } = useSession();
const { handleOAuthReturn, reportSignInFailure } = useOAuth();
const toast = useToast();
/** The API no longer serves this version of the native app. */
const isOutdated = ref(false);
const toastMounted = ref(toast.toasts.length > 0);
// One weight for every icon that asks for none of its own.
setLucideProps({ strokeWidth: 1.8 });
// Search and the sidebar share the active page’s create-form defaults.
provideGroupCreateContext();
useLiveUpdates();
useNativeShell();
useResumeAfterShutdown();

if (!toastMounted.value) {
  const stopToastWatch = watch(
    () => toast.toasts.length,
    (count) => {
      if (count === 0) return;
      toastMounted.value = true;
      stopToastWatch();
    },
  );
}

let pageloadLogged = false;

function logPageload() {
  if (pageloadLogged || !user.value) return;
  pageloadLogged = true;
  unwrap(
    api.POST('/user/activity/pageload', {
      body: { touchScreen: navigator.maxTouchPoints > 1 },
    }),
  ).catch(() => {
    pageloadLogged = false;
  });
}

async function returnToLogin() {
  const route = router.currentRoute.value;
  if (!route.meta.access) {
    saveLoginReturn(route.fullPath);
    await router.push({ name: 'login' });
  }
}

function handleShutdown() {
  markShutDown();
  const route = router.currentRoute.value;
  // On startup the route guard sends private pages to the login already, and
  // public ones, such as sign-up, must stay reachable.
  if (route === START_LOCATION) return;
  // Only signed-out visitors are on guest pages, so this was a sign-in that
  // shutdown turned away. Signed-in users go back to the login instead, where
  // superadmins can still sign in.
  if (route.meta.access === 'guest') {
    void router.replace({ name: 'maintenance' });
    return;
  }
  void returnToLogin();
}

// The native apps come back from the browser for signing in with a link, without
// a page load; the web app's sign-in lands on its page directly. Links people
// share open their page in the app.
async function listenForNativeLinks(): Promise<void> {
  const { listenForAppLinks } = await import('@/api/nativeSession');
  listenForAppLinks({
    onSignIn: (result) => {
      if (result.ok) void enterAfterNativeSignIn(result.returnTo);
      else reportSignInFailure(result.reason);
    },
    onLink: (link) => {
      const location = appLinkLocation(link, import.meta.env.VITE_APP_URL);
      if (location) void openAppLink(location);
    },
  });
}

async function openAppLink(location: string): Promise<void> {
  // A link that launched the app waits for the page the app starts on.
  await router.isReady();
  await router.push(location).catch(() => undefined);
}

async function enterAfterNativeSignIn(returnTo: string): Promise<void> {
  await checkAuthStatus();
  await userStore.fetchUser();
  await router.replace(returnTo);
}

watch(user, (newUser, oldUser) => {
  if (newUser && !oldUser) logPageload();
});

// index.html paints this screen before the bundle loads; App shows its own
// spinner from here on.
function removeInitialLoadingScreen() {
  document.getElementById('initial-loading-screen')?.remove();
}

watch(
  isAuthReady,
  (ready) => {
    if (ready) requestAnimationFrame(removeInitialLoadingScreen);
  },
  { immediate: true },
);

const onAuthExpired = () => void returnToLogin();
const onClientOutdated = () => {
  isOutdated.value = true;
};
const onGroupBanned = (event: Event) => {
  if (event instanceof CustomEvent && typeof event.detail === 'string') {
    markGroupBanned(event.detail);
  }
};
const onGroupMuted = (event: Event) => {
  if (event instanceof CustomEvent && typeof event.detail === 'string') {
    markGroupMuted(event.detail);
  }
};
onMounted(() => {
  logPageload();

  handleOAuthReturn();
  if (isNativeApp) void listenForNativeLinks();

  window.addEventListener('auth-expired', onAuthExpired);
  window.addEventListener('shutdown', handleShutdown);
  window.addEventListener('client-outdated', onClientOutdated);
  window.addEventListener('group-banned', onGroupBanned);
  window.addEventListener('group-muted', onGroupMuted);
});

onUnmounted(() => {
  window.removeEventListener('auth-expired', onAuthExpired);
  window.removeEventListener('shutdown', handleShutdown);
  window.removeEventListener('client-outdated', onClientOutdated);
  window.removeEventListener('group-banned', onGroupBanned);
  window.removeEventListener('group-muted', onGroupMuted);
});
</script>

<template>
  <div class="flex flex-col min-h-dvh">
    <AppLoadingBar />
    <AppRouteAnnouncer />

    <template v-if="!isAuthReady">
      <div
        key="loading"
        class="fixed inset-0 flex items-center justify-center bg-canvas z-(--z-loading)"
      >
        <BaseSpinner on="ghost" size="40px" />
      </div>
    </template>

    <AppStatusScreen v-else-if="isOutdated" kind="outdated" />

    <AppStatusScreen v-else-if="isApiUnreachable" kind="unreachable" />

    <template v-else>
      <router-view v-slot="{ Component }">
        <component :is="Component" />
      </router-view>

      <AppModalHost />
      <BaseToast v-if="toastMounted" />
    </template>

    <!-- Loaded with the entry chunk: once the connection is gone, a chunk
         fetched on demand could no longer arrive. -->
    <AppConnectionStatus />
  </div>
</template>
