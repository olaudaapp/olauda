import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './App.vue';
import { queryClient } from '@/api/queryClient';
import '@/assets/css/style.css';
import router from '@/router';
import { useTheme } from '@/common/composables/useTheme';
import i18n, { initialLocaleReady } from '@/i18n';

const { initializeTheme } = useTheme();
initializeTheme();
const app = createApp(App);

app.use(createPinia());
app.use(VueQueryPlugin, { queryClient });
app.use(router);
app.use(i18n);

// Touch surfaces already give press feedback; skipping v-wave there avoids
// downloading and parsing it on phones and tablets.
const isTouchOnly = window.matchMedia(
  '(hover: none) and (pointer: coarse)',
).matches;
const registerNoopWave = () => {
  app.directive('wave', {});
  app.directive('wave-trigger', {});
};
const waveReady = isTouchOnly
  ? (registerNoopWave(), Promise.resolve())
  : import('v-wave')
      .then(({ default: VWave }) => {
        app.use(VWave, {
          color: 'currentColor',
          initialOpacity: 0.12,
          finalOpacity: 0.12,
          duration: 0.2,
        });
      })
      .catch(registerNoopWave);

app.config.errorHandler = (err, instance, info) => {
  console.error('Vue Error:', err);
  console.error('Component:', instance);
  console.error('Info:', info);
};

// Mounted once the messages (and desktop ripple directive) are in, so nothing
// renders as raw keys; the router's first navigation has already started meanwhile.
void Promise.all([initialLocaleReady, waveReady]).then(() => app.mount('#app'));
