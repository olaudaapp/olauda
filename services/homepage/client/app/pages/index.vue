<script setup lang="ts">
const { t } = useI18n();

useSeoMetaWithI18n({
  title: () => t('pages.home.title'),
  description: () => t('pages.home.description'),
});
</script>

<template>
  <HomeHero />
  <LazyHomeThesis :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomePillarSchedule :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomePillarTasks :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomePillarNotes :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomeClassReality :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomeAi :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomeTrust :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomeFaq :hydrate-on-visible="{ rootMargin: '200px' }" />
  <LazyHomeClosing :hydrate-on-visible="{ rootMargin: '200px' }" />
</template>
