<script setup lang="ts">
import { BookOpen, CalendarDays, FileText, NotebookText, Sparkles } from '@lucide/vue';

const { t } = useI18n();

const notes = computed(() => [
  {
    id: 'n1',
    topicLabel: t('home.notes.topics.genetics'),
    subject: t('home.notes.cards.n1.subject'),
    shelfTag: t('home.notes.cards.n1.shelf'),
    lesson: t('home.notes.cards.n1.lesson'),
    title: t('home.notes.cards.n1.title'),
    excerpt: t('home.notes.cards.n1.excerpt'),
    files: t('home.notes.cards.n1.files'),
    author: 'amber-otter',
  },
  {
    id: 'n2',
    topicLabel: t('home.notes.topics.cell_biology'),
    subject: t('home.notes.cards.n2.subject'),
    shelfTag: t('home.notes.cards.n2.shelf'),
    lesson: t('home.notes.cards.n2.lesson'),
    title: t('home.notes.cards.n2.title'),
    excerpt: t('home.notes.cards.n2.excerpt'),
    files: t('home.notes.cards.n2.files'),
    author: 'cedar-lynx',
  },
  {
    id: 'n3',
    topicLabel: t('home.notes.topics.optics'),
    subject: t('home.notes.cards.n3.subject'),
    shelfTag: t('home.notes.cards.n3.shelf'),
    lesson: t('home.notes.cards.n3.lesson'),
    title: t('home.notes.cards.n3.title'),
    excerpt: t('home.notes.cards.n3.excerpt'),
    files: t('home.notes.cards.n3.files'),
    author: 'quiet-falcon',
  },
  {
    id: 'n4',
    topicLabel: t('home.notes.topics.analysis'),
    subject: t('home.notes.cards.n4.subject'),
    shelfTag: t('home.notes.cards.n4.shelf'),
    lesson: t('home.notes.cards.n4.lesson'),
    title: t('home.notes.cards.n4.title'),
    excerpt: t('home.notes.cards.n4.excerpt'),
    files: t('home.notes.cards.n4.files'),
    author: 'moss-heron',
  },
]);
</script>

<template>
  <section class="page py-(--spacing-section)">
    <div class="grid gap-8 lg:grid-cols-12 lg:items-end">
      <div class="lg:col-span-7">
        <div class="flex items-baseline gap-3">
          <span
            class="font-display text-5xl leading-none font-bold tracking-[-0.04em] text-on-ghost/15 tabular sm:text-6xl"
            aria-hidden="true"
          >
            03
          </span>
          <span class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
            {{ t('home.notes.eyebrow') }}
          </span>
        </div>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.notes.title') }}
        </h2>
      </div>
      <p class="text-lede text-on-ghost-muted lg:col-span-5">
        {{ t('home.notes.lede') }}
      </p>
    </div>

    <div class="mt-10 rounded-3xl bg-surface-subtle p-3 shadow-stage sm:p-5">
      <!-- Exam study shortcut -->
      <div class="flex items-start gap-3 rounded-2xl border border-accent/30 bg-surface p-4">
        <span
          class="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"
        >
          <BookOpen :size="17" aria-hidden="true" />
        </span>
        <div>
          <p class="text-xs font-semibold text-accent">
            {{ t('home.notes.study_banner.kicker') }}
          </p>
          <p class="mt-0.5 text-sm font-bold text-on-ghost">
            {{ t('home.notes.study_banner.title') }}
          </p>
        </div>
      </div>

      <!-- Note Shelf Grid -->
      <div class="mt-4 grid gap-3 md:grid-cols-2">
        <article
          v-for="note in notes"
          :key="note.id"
          class="flex flex-col justify-between rounded-2xl border border-ghost-border bg-surface p-5"
        >
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-bold text-on-ghost">{{ note.subject }}</span>
                <span
                  class="rounded-full bg-surface-subtle px-2.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
                >
                  {{ note.shelfTag }}
                </span>
              </div>
              <span
                class="rounded-full bg-accent-soft px-2.5 py-0.5 text-[0.6875rem] font-semibold text-accent"
              >
                {{ note.topicLabel }}
              </span>
            </div>

            <h3 class="mt-3 font-display text-lg font-bold text-on-ghost">
              {{ note.title }}
            </h3>
            <p class="mt-1.5 text-sm leading-relaxed text-on-ghost-muted">
              {{ note.excerpt }}
            </p>

            <!-- Visual attachment strip for Genetics board photos + PDF -->
            <div v-if="note.id === 'n1'" class="mt-4 flex items-center gap-2">
              <div
                class="flex h-12 w-20 items-center justify-center rounded-lg border border-ghost-border bg-surface-subtle p-1.5"
              >
                <svg
                  viewBox="0 0 64 32"
                  class="h-full w-full text-on-ghost-muted"
                  aria-hidden="true"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r="8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.3"
                  />
                  <path
                    d="M12 12 L20 20 M20 12 L12 20"
                    stroke="var(--color-accent)"
                    stroke-width="1.4"
                    stroke-linecap="round"
                  />
                  <path
                    d="M28 16 H36"
                    stroke="currentColor"
                    stroke-width="1.2"
                    stroke-linecap="round"
                  />
                  <circle
                    cx="48"
                    cy="16"
                    r="8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.3"
                  />
                  <path
                    d="M44 12 L52 20 M52 12 L44 20"
                    stroke="var(--color-danger)"
                    stroke-width="1.4"
                    stroke-linecap="round"
                  />
                </svg>
              </div>
              <span
                class="inline-flex h-12 items-center gap-1.5 rounded-lg border border-ghost-border bg-surface-subtle px-3 text-xs font-medium text-on-ghost-muted"
              >
                <FileText :size="13" class="text-accent" aria-hidden="true" />
                meiosis.pdf
              </span>
            </div>
          </div>

          <div
            class="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-ghost-border pt-3.5 text-xs text-on-ghost-muted"
          >
            <span class="inline-flex items-center gap-1.5">
              <CalendarDays :size="13" class="text-on-ghost-subtle" aria-hidden="true" />
              {{ note.lesson }}
            </span>

            <div class="flex items-center gap-3">
              <span class="inline-flex items-center gap-1.5 font-medium text-on-ghost">
                <FileText :size="13" class="text-on-ghost-subtle" aria-hidden="true" />
                {{ note.files }}
              </span>
              <span class="text-on-ghost-subtle">{{ note.author }}</span>
            </div>
          </div>
        </article>
      </div>

      <div class="mt-4 flex flex-wrap items-center gap-6 px-2 pt-1 text-xs text-on-ghost-muted">
        <span class="inline-flex items-center gap-1.5">
          <NotebookText :size="13" class="text-accent" aria-hidden="true" />
          {{ t('home.notes.footnote_1') }}
        </span>
        <span class="inline-flex items-center gap-1.5">
          <Sparkles :size="13" class="text-accent" aria-hidden="true" />
          {{ t('home.notes.footnote_2') }}
        </span>
      </div>
    </div>
  </section>
</template>
