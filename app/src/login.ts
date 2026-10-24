import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { VueQueryPlugin } from '@tanstack/vue-query';
import LoginApp from './LoginApp.vue';
import { queryClient } from '@/api/queryClient';
import '@/assets/css/style.css';
import router from '@/router/login';
import { useTheme } from '@/common/composables/useTheme';
import i18n, { initialLocaleReady } from '@/i18n';
import VWave from 'v-wave';

// The login UI on the authorization server's origin: a build of its own
// (`vite build --mode login`), so none of the app ships with it.
const { initializeTheme } = useTheme();
initializeTheme();
const app = createApp(LoginApp);

app.use(createPinia());
app.use(VueQueryPlugin, { queryClient });
app.use(router);
app.use(i18n);
app.use(VWave, {
  color: 'currentColor',
  initialOpacity: 0.12,
  finalOpacity: 0.12,
  duration: 0.2,
  disabled: window.matchMedia('(hover: none) and (pointer: coarse)').matches,
});

// Mounted once the messages are in, so nothing renders as raw keys.
void initialLocaleReady.then(() => app.mount('#app'));
