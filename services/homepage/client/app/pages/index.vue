<script setup lang="ts">
const { t } = useI18n();

useSeoMetaWithI18n({
  title: () => t('pages.home.title'),
  description: () => t('pages.home.description'),
});
</script>

<template>
  <HomeHero />
  <HomeThesis />
  <HomePillarSchedule />
  <HomePillarTasks />
  <HomePillarNotes />
  <HomeClassReality />
  <HomeTrust />
  <HomeFaq />
  <HomeClosing />
</template>
