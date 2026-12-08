<script setup lang="ts">
import { ArrowRight, CalendarDays, ListTodo, NotebookText } from '@lucide/vue';

const { t } = useI18n();

const nodes = computed(() =>
  (
    [
      { id: 'schedule', icon: CalendarDays },
      { id: 'tasks', icon: ListTodo },
      { id: 'notes', icon: NotebookText },
    ] as const
  ).map((node) => ({
    ...node,
    kicker: t(`home.thesis.nodes.${node.id}.kicker`),
    title: t(`home.thesis.nodes.${node.id}.title`),
    meta: t(`home.thesis.nodes.${node.id}.meta`),
    linkLabel: t(`home.thesis.nodes.${node.id}.link`),
    detail: t(`home.thesis.nodes.${node.id}.detail`),
  })),
);
</script>

<template>
  <section class="bg-stage-ink py-(--spacing-section) text-on-ink">
    <div class="page">
      <div class="grid gap-8 lg:grid-cols-12 lg:items-end">
        <div class="lg:col-span-8">
          <p class="text-xs font-semibold tracking-[0.08em] text-ink-accent uppercase">
            {{ t('home.thesis.eyebrow') }}
          </p>
          <h2 class="mt-4 text-display text-on-ink">
            {{ t('home.thesis.title') }}
          </h2>
        </div>
        <p class="max-w-md text-lede text-on-ink-muted lg:col-span-4">
          {{ t('home.thesis.lede') }}
        </p>
      </div>

      <div class="mt-12 grid gap-4 md:grid-cols-3">
        <article
          v-for="(node, index) in nodes"
          :key="node.id"
          class="flex flex-col rounded-2xl border border-stage-ink-border bg-stage-ink-surface p-6"
        >
          <div class="flex items-center justify-between">
            <span
              class="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-accent uppercase"
            >
              <component :is="node.icon" :size="15" aria-hidden="true" />
              {{ node.kicker }}
            </span>
            <span class="text-xs text-on-ink-subtle tabular">0{{ index + 1 }}</span>
          </div>

          <h3 class="mt-5 font-display text-xl font-bold text-on-ink">
            {{ node.title }}
          </h3>
          <p class="mt-2 text-sm text-on-ink-muted">
            {{ node.meta }}
          </p>

          <div
            class="mt-6 flex items-center gap-2 border-t border-stage-ink-border pt-4 text-xs font-medium text-on-ink"
          >
            <ArrowRight :size="13" class="shrink-0 text-ink-accent" aria-hidden="true" />
            <span>{{ node.linkLabel }}</span>
          </div>
          <p class="mt-3 text-sm text-on-ink-muted">
            {{ node.detail }}
          </p>
        </article>
      </div>
    </div>
  </section>
</template>
