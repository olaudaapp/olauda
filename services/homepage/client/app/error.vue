<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{ error: NuxtError }>();

const { t } = useI18n();
const localePath = useLocalePath();

const kind = computed(() => (props.error.statusCode === 404 ? 'not_found' : 'server_error'));
const code = computed(() =>
  props.error.statusCode === 404 ? '404' : String(props.error.statusCode || 500),
);

useSeoMeta({
  title: () => `${t(`pages.${kind.value}.title`)} — Olauda`,
  robots: 'noindex',
});
</script>

<template>
  <NuxtLayout>
    <section class="page py-20 md:py-28">
      <p class="font-display text-display text-on-ghost-subtle tabular">{{ code }}</p>
      <h1 class="mt-4 max-w-3xl text-hero text-on-ghost">
        {{ t(`${kind}.title`) }}
      </h1>
      <p class="mt-5 max-w-xl text-lede text-on-ghost-muted">
        {{ t(`${kind}.body`) }}
      </p>
      <div class="mt-8">
        <BaseButton :to="localePath('index')" variant="primary" size="lg">
          {{ t(`${kind}.link`) }}
        </BaseButton>
      </div>
    </section>
  </NuxtLayout>
</template>
