<script setup lang="ts">
import { APP_STORE_ID } from '~/utils/appStores';

const { analyticsUrl, analyticsWebsiteId } = useRuntimeConfig().public;

// Safari on iOS offers the app in a banner of its own above the page.
if (APP_STORE_ID) {
  useHead({ meta: [{ name: 'apple-itunes-app', content: `app-id=${APP_STORE_ID}` }] });
}

if (analyticsUrl && analyticsWebsiteId) {
  useHead({
    script: [
      { src: `${analyticsUrl}/script.js`, defer: true, 'data-website-id': analyticsWebsiteId },
    ],
  });
}
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <CookieBanner />
</template>
