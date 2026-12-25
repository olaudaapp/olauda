<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AppLogo from '@/shell/components/AppLogo.vue';
import AppLegalLinks from '@/shell/components/AppLegalLinks.vue';
import AuthPreferenceSwitches from '@/modules/auth/components/AuthPreferenceSwitches.vue';

const SIGNED_IN_ROUTES = new Set([
  'account-action',
  'account-action-expired',
  'consent',
]);

const route = useRoute();
const showPreferenceSwitches = computed(
  () => !SIGNED_IN_ROUTES.has(String(route.name ?? '')),
);
</script>

<template>
  <div class="flex min-h-screen w-full flex-col bg-canvas">
    <header class="w-full px-6 py-2">
      <div class="flex items-center justify-center gap-3 text-2xl font-bold">
        <AppLogo aria-hidden="true" />
        Olauda
      </div>
    </header>
    <main
      class="flex flex-1 items-center justify-center py-4 px-6 outline-none"
    >
      <router-view />
    </main>
    <footer class="flex flex-col items-center gap-2 px-6 pt-2 pb-6">
      <AuthPreferenceSwitches v-if="showPreferenceSwitches" />
      <AppLegalLinks />
    </footer>
  </div>
</template>
