import { createApp } from 'vue';
import { isNavigationFailure, NavigationFailureType } from 'vue-router';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './App.vue';
import { queryClient } from '@/api/queryClient';
import '@/assets/css/style.css';
import router from '@/router';
import { useTheme } from '@/common/composables/useTheme';
import i18n, { initialLocaleReady } from '@/i18n';
import {
  removeStartupScreen,
  showStartupProgress,
} from '@/shell/utils/startupScreen';

// The sign-in, sign-up and their steps on the authorization server's origin.
showStartupProgress(0.5);
const { initializeTheme } = useTheme();
initializeTheme();
const app = createApp(App);

app.use(VueQueryPlugin, { queryClient });
app.use(router);
app.use(i18n);

// The guard stops the first page only to leave for the authorization server.
// Asked before mounting, because isReady() never settles once the first
// navigation has failed.
const isLeaving = router.isReady().then(
  () => false,
  (error: unknown) => isNavigationFailure(error, NavigationFailureType.aborted),
);

// Wait for translations so the first render never shows raw keys.
void initialLocaleReady.then(async () => {
  app.mount('#app');
  showStartupProgress(0.8);
  // The screen covers the wait for the authorization server. After any other
  // error, the app must not stay behind it.
  if (await isLeaving) return;
  // By the next frame the page is in the DOM, so nothing blank shows between.
  requestAnimationFrame(removeStartupScreen);
});
