<script setup lang="ts">
import {
  ArrowRight,
  Bot,
  CalendarDays,
  House,
  KeyRound,
  ListTodo,
  NotebookText,
  Search,
  Sparkles,
  UsersRound,
} from '@lucide/vue';

type Message = Parameters<ReturnType<typeof useI18n>['rt']>[0];

interface RawFeaturePoint {
  title: Message;
  detail: Message;
}

const { t, tm, rt } = useI18n();
const localePath = useLocalePath();

useSeoMetaWithI18n({
  title: () => t('pages.features.title'),
  description: () => t('pages.features.description'),
});

const CHAPTERS = [
  { id: 'home', num: '01', icon: House },
  { id: 'tasks', num: '02', icon: ListTodo },
  { id: 'schedule', num: '03', icon: CalendarDays },
  { id: 'notes', num: '04', icon: NotebookText },
  { id: 'groups', num: '05', icon: UsersRound },
  { id: 'search', num: '06', icon: Search },
  { id: 'ai', num: '07', icon: Sparkles },
  { id: 'assistant', num: '08', icon: Bot },
  { id: 'security', num: '09', icon: KeyRound },
] as const;

const { activeId } = useScrollSpy(CHAPTERS.map((chapter) => chapter.id));

const chapterItems = (id: (typeof CHAPTERS)[number]['id']) =>
  (tm(`features.chapters.${id}.items`) as RawFeaturePoint[]).map((item) => ({
    title: rt(item.title),
    detail: rt(item.detail),
  }));
</script>

<template>
  <PageIntro
    :eyebrow="t('features.eyebrow')"
    :title="t('features.title')"
    :lede="t('features.lede')"
  />

  <!-- Sticky chapter jump rail -->
  <nav
    :aria-label="t('features.index_label')"
    class="sticky top-(--spacing-header) z-20 border-b border-ghost-border bg-glass backdrop-blur-xl"
  >
    <div class="page flex items-center gap-1.5 overflow-x-auto py-3">
      <a
        v-for="chapter in CHAPTERS"
        :key="chapter.id"
        :href="`#${chapter.id}`"
        :aria-current="activeId === chapter.id ? 'location' : undefined"
        class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium whitespace-nowrap transition-colors duration-(--duration-hover)"
        :class="
          activeId === chapter.id
            ? 'bg-action text-on-action'
            : 'bg-surface-subtle text-on-ghost-muted hover:bg-surface-raised hover:text-on-ghost'
        "
      >
        <span class="opacity-60 tabular">{{ chapter.num }}</span>
        <span>{{ t(`features.chapters.${chapter.id}.label`) }}</span>
      </a>
    </div>
  </nav>

  <div class="page divide-y divide-ghost-border">
    <section
      v-for="chapter in CHAPTERS"
      :id="chapter.id"
      :key="chapter.id"
      :aria-labelledby="`${chapter.id}-title`"
      class="grid gap-10 py-16 md:py-24 lg:grid-cols-12"
    >
      <div class="lg:col-span-5">
        <div class="flex items-center gap-3">
          <span
            class="inline-flex size-9 items-center justify-center rounded-xl border border-ghost-border bg-surface-subtle text-accent"
          >
            <component :is="chapter.icon" :size="18" aria-hidden="true" />
          </span>
          <span class="text-xs font-semibold tracking-[0.08em] text-on-ghost-subtle tabular">
            {{ chapter.num }}
          </span>
        </div>

        <h2 :id="`${chapter.id}-title`" class="mt-5 text-title text-on-ghost">
          {{ t(`features.chapters.${chapter.id}.title`) }}
        </h2>
        <p class="mt-4 max-w-md text-lede text-on-ghost-muted">
          {{ t(`features.chapters.${chapter.id}.body`) }}
        </p>
        <NuxtLink
          v-if="chapter.id === 'assistant'"
          :to="localePath('docs-ai-assistants')"
          class="link mt-4 inline-flex items-center gap-1 text-sm font-medium text-on-ghost"
        >
          <span>{{ t('features.chapters.assistant.docs_link') }}</span>
          <ArrowRight :size="14" aria-hidden="true" />
        </NuxtLink>
      </div>

      <div class="grid gap-3 sm:grid-cols-2 lg:col-span-7">
        <div
          v-for="item in chapterItems(chapter.id)"
          :key="item.title"
          class="rounded-2xl border border-ghost-border bg-surface-subtle p-5"
        >
          <h3 class="font-display text-base font-bold text-on-ghost">
            {{ item.title }}
          </h3>
          <p class="mt-1.5 text-sm leading-relaxed text-on-ghost-muted">
            {{ item.detail }}
          </p>
        </div>
      </div>
    </section>
  </div>

  <HomeClosing />
</template>
