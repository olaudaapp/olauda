<script setup lang="ts">
const { analyticsUrl, analyticsWebsiteId } = useRuntimeConfig().public;

if (analyticsUrl && analyticsWebsiteId) {
  useHead({
    // The recorder reads which captures are on (heatmaps, replays) from
    // Umami's website settings and reports under the tracker's session.
    script: ['script.js', 'recorder.js'].map((file) => ({
      src: `${analyticsUrl}/${file}`,
      defer: true,
      'data-website-id': analyticsWebsiteId,
    })),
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
