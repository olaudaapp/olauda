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

// Asked before mounting, because isReady() never settles once the first
// navigation has failed. The router handles that error; the app must not stay
// behind the loading screen.
const firstPageSettled = router.isReady().catch(() => undefined);
const app = createApp(App, { firstPageSettled });

app.use(createPinia());
app.use(VueQueryPlugin, { queryClient });
app.use(router);
app.use(i18n);

app.config.errorHandler = (err, instance, info) => {
  console.error('Vue Error:', err);
  console.error('Component:', instance);
  console.error('Info:', info);
};

// Wait for translations so the first render never shows raw keys.
void initialLocaleReady.then(() => app.mount('#app'));
