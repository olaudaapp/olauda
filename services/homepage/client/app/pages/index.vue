<script setup lang="ts">
const { t } = useI18n();
useSeoMetaWithI18n({
  title: () => t('pages.home.title'),
  description: () => t('pages.home.description'),
});
</script>

<template>
  <HomeHero />
  <HomeSheet />
  <HomeOverview />
  <HomeAnswers />
  <HomeClosing />
</template>
