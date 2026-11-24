<script setup lang="ts">
import { ArrowRight, CalendarDays, ListTodo, NotebookText } from '@lucide/vue';

const { t } = useI18n();
const rootRef = ref<HTMLElement | null>(null);
const { revealed } = useReveal(rootRef);

const activeNode = ref<'schedule' | 'tasks' | 'notes'>('tasks');

const nodes = computed(() => [
  {
    id: 'schedule' as const,
    icon: CalendarDays,
    kicker: t('home.thesis.nodes.schedule.kicker'),
    title: t('home.thesis.nodes.schedule.title'),
    meta: t('home.thesis.nodes.schedule.meta'),
    linkLabel: t('home.thesis.nodes.schedule.link'),
  },
  {
    id: 'tasks' as const,
    icon: ListTodo,
    kicker: t('home.thesis.nodes.tasks.kicker'),
    title: t('home.thesis.nodes.tasks.title'),
    meta: t('home.thesis.nodes.tasks.meta'),
    linkLabel: t('home.thesis.nodes.tasks.link'),
  },
  {
    id: 'notes' as const,
    icon: NotebookText,
    kicker: t('home.thesis.nodes.notes.kicker'),
    title: t('home.thesis.nodes.notes.title'),
    meta: t('home.thesis.nodes.notes.meta'),
    linkLabel: t('home.thesis.nodes.notes.link'),
  },
]);
</script>

<template>
  <section ref="rootRef" class="bg-stage-ink py-(--spacing-section) text-on-ink">
    <div class="page reveal-block" :class="{ 'reveal-hidden': !revealed }">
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
        <button
          v-for="(node, index) in nodes"
          :key="node.id"
          type="button"
          class="group relative flex cursor-pointer flex-col justify-between rounded-2xl border p-6 text-left transition-[background-color,border-color,transform] duration-200"
          :class="
            activeNode === node.id
              ? 'border-ink-accent bg-stage-ink-raised'
              : 'border-stage-ink-border bg-stage-ink-surface hover:border-white/25'
          "
          @click="activeNode = node.id"
          @mouseenter="activeNode = node.id"
        >
          <div>
            <div class="flex items-center justify-between">
              <span
                class="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase"
                :class="activeNode === node.id ? 'text-ink-accent' : 'text-on-ink-subtle'"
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
          </div>

          <div
            class="mt-6 flex items-center gap-2 border-t border-stage-ink-border pt-4 text-xs font-medium"
            :class="activeNode === node.id ? 'text-on-ink' : 'text-on-ink-subtle'"
          >
            <ArrowRight :size="13" class="shrink-0 text-ink-accent" aria-hidden="true" />
            <span>{{ node.linkLabel }}</span>
          </div>
        </button>
      </div>

      <p class="mt-6 text-sm text-on-ink-muted">
        {{ t(`home.thesis.nodes.${activeNode}.detail`) }}
      </p>
    </div>
  </section>
</template>
