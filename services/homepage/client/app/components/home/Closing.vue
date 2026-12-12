<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
const { t } = useI18n();
const app = useAppLinks();
</script>

<template>
  <section class="inverse bg-stage-ink">
    <div class="page reveal grid items-center gap-8 py-20 md:grid-cols-2 md:gap-[7%] md:py-28">
      <h2 class="text-display">
        {{ t('home.closing.title') }}
      </h2>
      <div class="max-w-lg">
        <p class="text-lg text-white/85">{{ t('home.closing.description') }}</p>
        <div class="mt-7 flex flex-wrap items-center gap-6">
          <a :href="app.register" class="cta">
            {{ t('common.start') }}<ArrowUpRight :size="18" aria-hidden="true" />
          </a>
          <a :href="app.login" class="underline-offset-4 hover:underline">{{
            t('common.sign_in')
          }}</a>
        </div>
      </div>
    </div>
  </section>
</template>
