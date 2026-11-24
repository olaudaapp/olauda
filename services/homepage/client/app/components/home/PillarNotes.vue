<script setup lang="ts">
import { ArrowRight, BookOpen, CalendarDays, FileText, NotebookText, Sparkles } from '@lucide/vue';

const { t } = useI18n();
const rootRef = ref<HTMLElement | null>(null);
const { revealed } = useReveal(rootRef);

type TopicFilter = 'all' | 'genetics' | 'cell_biology' | 'optics' | 'analysis';
const activeTopic = ref<TopicFilter>('all');

const topics = computed<{ id: TopicFilter; label: string }[]>(() => [
  { id: 'all', label: t('home.notes.topics.all') },
  { id: 'genetics', label: t('home.notes.topics.genetics') },
  { id: 'cell_biology', label: t('home.notes.topics.cell_biology') },
  { id: 'optics', label: t('home.notes.topics.optics') },
  { id: 'analysis', label: t('home.notes.topics.analysis') },
]);

const notes = computed(() => [
  {
    id: 'n1',
    topicId: 'genetics' as const,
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
    topicId: 'cell_biology' as const,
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
    topicId: 'optics' as const,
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
    topicId: 'analysis' as const,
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

const filteredNotes = computed(() =>
  activeTopic.value === 'all'
    ? notes.value
    : notes.value.filter((note) => note.topicId === activeTopic.value),
);

const focusExamStudy = () => {
  activeTopic.value = activeTopic.value === 'genetics' ? 'all' : 'genetics';
};
</script>

<template>
  <section ref="rootRef" class="page py-(--spacing-section)">
    <div class="reveal-block" :class="{ 'reveal-hidden': !revealed }">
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
        <!-- Automatic Exam Study Shortcut -->
        <div
          class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent/30 bg-surface p-4"
        >
          <div class="flex items-start gap-3">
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

          <button
            type="button"
            class="inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-xs font-semibold transition-colors"
            :class="
              activeTopic === 'genetics'
                ? 'bg-accent text-on-accent'
                : 'bg-action text-on-action hover:bg-action-hover'
            "
            @click="focusExamStudy"
          >
            <span>
              {{
                activeTopic === 'genetics'
                  ? t('home.notes.study_banner.action_reset')
                  : t('home.notes.study_banner.action')
              }}
            </span>
            <ArrowRight :size="13" aria-hidden="true" />
          </button>
        </div>

        <!-- Topic Filter Chips -->
        <div
          role="group"
          :aria-label="t('home.notes.filter_label')"
          class="mt-4 flex flex-wrap items-center gap-2"
        >
          <button
            v-for="topic in topics"
            :key="topic.id"
            type="button"
            class="h-8 cursor-pointer rounded-full border px-3.5 text-xs font-medium transition-colors"
            :class="
              activeTopic === topic.id
                ? 'border-action bg-action text-on-action'
                : 'border-ghost-border bg-surface text-on-ghost-muted hover:text-on-ghost'
            "
            :aria-pressed="activeTopic === topic.id"
            @click="activeTopic = topic.id"
          >
            {{ topic.label }}
          </button>
        </div>

        <!-- Note Shelf Grid -->
        <div class="mt-4 grid gap-3 md:grid-cols-2">
          <article
            v-for="note in filteredNotes"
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
    </div>
  </section>
</template>
