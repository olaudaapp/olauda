<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{ error: NuxtError }>();

const { t } = useI18n();
const localePath = useLocalePath();

// Only a missing page is the visitor's link; anything else failed here.
const kind = computed(() => (props.error.statusCode === 404 ? 'not_found' : 'server_error'));

useSeoMeta({
  title: () => `${t(`pages.${kind.value}.title`)} — Olauda`,
  robots: 'noindex',
});
</script>

<template>
  <NuxtLayout>
    <PageIntro :title="t(`${kind}.title`)" :lede="t(`${kind}.body`)" />
    <div class="page pt-10 pb-section">
      <BaseButton :href="localePath('index')" variant="action" size="lg">
        {{ t(`${kind}.link`) }}
      </BaseButton>
    </div>
  </NuxtLayout>
</template>
