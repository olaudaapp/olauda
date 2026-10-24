<script setup lang="ts">
const { analyticsUrl, analyticsWebsiteId } = useRuntimeConfig().public;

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
