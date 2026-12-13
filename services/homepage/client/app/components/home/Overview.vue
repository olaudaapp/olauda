<script setup lang="ts">
import { ArrowRight, Minus, Plus } from '@lucide/vue';

const { t } = useI18n();
const localePath = useLocalePath();

const topics = [
  { id: 'schedule', photo: 'classmates' },
  { id: 'tasks', photo: 'library' },
  { id: 'notes', photo: 'notes' },
] as const;
type Topic = (typeof topics)[number]['id'];
const selected = ref<Topic | null>(topics[0].id);
</script>

<template>
  <section
    id="overview"
    tabindex="-1"
    class="page -scroll-mt-6 grid items-center gap-10 py-section outline-none md:grid-cols-2 md:gap-[7%]"
  >
    <div class="reveal">
      <h2 class="text-display">
        {{ t('home.overview.title') }}
      </h2>
      <div class="mt-10 divide-y divide-ghost-border border-y border-ghost-border lg:mt-16">
        <div v-for="{ id } in topics" :key="id">
          <h3>
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between gap-6 py-5 text-left text-xl tracking-tight lg:text-2xl"
              :aria-controls="id"
              :aria-expanded="selected === id"
              @click="selected = selected === id ? null : id"
            >
              {{ t(`home.overview.${id}.title`) }}
              <component
                :is="selected === id ? Minus : Plus"
                class="shrink-0"
                :size="21"
                :stroke-width="1.5"
                aria-hidden="true"
              />
            </button>
          </h3>
          <div :id="id" class="detail" :aria-hidden="selected !== id">
            <div class="overflow-hidden">
              <p class="max-w-[31rem] pb-6 text-on-ghost-muted lg:text-lg">
                {{ t(`home.overview.${id}.body`) }}
              </p>
            </div>
          </div>
        </div>
      </div>
      <NuxtLink :to="localePath('features')" class="text-link mt-9">
        {{ t('home.features') }} <ArrowRight :size="18" aria-hidden="true" />
      </NuxtLink>
    </div>
    <div
      class="reveal relative aspect-[4/3] overflow-hidden bg-surface-raised md:aspect-auto md:h-full md:max-h-[48rem] md:min-h-[min(40vw,44rem)]"
    >
      <img
        v-for="{ id, photo } in topics"
        :key="id"
        :src="`/images/${photo}.webp`"
        alt=""
        loading="lazy"
        class="absolute inset-0 size-full object-cover transition-[opacity,scale] duration-700"
        :class="(selected ?? topics[0].id) === id ? 'opacity-100' : 'scale-105 opacity-0'"
      />
    </div>
  </section>
</template>

<style scoped>
.detail {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.35s var(--ease-settle);
}
.detail[aria-hidden='true'] {
  grid-template-rows: 0fr;
}
</style>
