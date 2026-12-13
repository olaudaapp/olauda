import { createApp } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import App from './App.vue';
import { queryClient } from '@/api/queryClient';
import '@/assets/css/style.css';
import router from '@/router';
import { useTheme } from '@/common/composables/useTheme';
import i18n, { initialLocaleReady } from '@/i18n';

// The sign-in, sign-up and their steps on the authorization server's origin.
const { initializeTheme } = useTheme();
initializeTheme();
const app = createApp(App);

app.use(VueQueryPlugin, { queryClient });
app.use(router);
app.use(i18n);

// Wait for translations so the first render never shows raw keys.
void initialLocaleReady.then(() => app.mount('#app'));
