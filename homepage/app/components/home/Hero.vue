<script setup lang="ts">
const { t } = useI18n();
const appLinks = useAppLinks();
</script>

<template>
  <section
    class="page flex flex-col justify-center py-12 lg:min-h-[calc(100svh-var(--spacing-header))] lg:py-16"
  >
    <div class="page-grid items-center gap-y-16">
      <div class="col-span-12 flex flex-col gap-10 lg:col-span-6">
        <h1 class="max-w-[12ch] text-display">
          {{ t('home.hero.title') }}
        </h1>
        <p class="max-w-prose text-lede text-on-ghost-muted">{{ t('home.hero.lede') }}</p>
        <div class="flex flex-col gap-5">
          <div class="flex flex-wrap items-center gap-3">
            <BaseButton :href="appLinks.register" target="_self" variant="action" size="lg">
              {{ t('common.register') }}
            </BaseButton>
            <BaseButton :href="appLinks.login" target="_self" variant="surface" size="lg">
              {{ t('common.login') }}
            </BaseButton>
          </div>
          <p class="text-label text-on-ghost-muted">{{ t('home.hero.invite_hint') }}</p>
        </div>
      </div>

      <div class="col-span-12 lg:col-span-5 lg:col-start-8">
        <HomeClassRoster />
      </div>
    </div>
  </section>
</template>
