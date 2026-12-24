<script setup lang="ts">
import {
  CalendarDays,
  CircleUserRound,
  Compass,
  ListTodo,
  ScanText,
  UsersRound,
} from '@lucide/vue';
import type { DocsTopicId } from '~/utils/docs';
import { CONTACT_EMAIL } from '~/utils/site';

const { t } = useI18n();
const localePath = useLocalePath();

useSeoMetaWithI18n({
  title: () => t('pages.docs.title'),
  description: () => t('pages.docs.description'),
});

const ICONS: Record<DocsTopicId, Component> = {
  start: Compass,
  groups: UsersRound,
  schedule: CalendarDays,
  tasks: ListTodo,
  ai: ScanText,
  account: CircleUserRound,
};
</script>

<template>
  <section class="page pt-16 md:pt-28">
    <h1 class="max-w-4xl text-display">{{ t('docs.heading') }}</h1>
    <DocsSearch large class="mt-8 max-w-2xl md:mt-10" />
  </section>

  <div
    class="page grid gap-x-gutter gap-y-14 pt-16 pb-20 sm:grid-cols-2 md:gap-y-20 md:pt-24 md:pb-28 lg:grid-cols-3"
  >
    <section v-for="topic in DOCS_TOPICS" :key="topic.id" :aria-labelledby="`topic-${topic.id}`">
      <component :is="ICONS[topic.id]" :size="28" :stroke-width="1.5" aria-hidden="true" />
      <h2 :id="`topic-${topic.id}`" class="mt-4 text-2xl">{{ t(`docs.topics.${topic.id}`) }}</h2>
      <ul class="mt-3 flex flex-col">
        <li v-for="{ id } in topic.articles" :key="id">
          <NuxtLink
            :to="localePath(docsRouteName(id))"
            class="inline-block py-1.5 text-on-ghost-muted underline-offset-4 transition-colors duration-(--duration-hover) hover:text-on-ghost hover:underline"
          >
            {{ t(`docs.articles.${id}.title`) }}
          </NuxtLink>
        </li>
      </ul>
    </section>
  </div>

  <div class="page pb-20 md:pb-28">
    <i18n-t keypath="docs.contact" tag="p" scope="global" class="text-on-ghost-muted">
      <template #email>
        <a :href="`mailto:${CONTACT_EMAIL}`" class="link text-on-ghost">{{ CONTACT_EMAIL }}</a>
      </template>
    </i18n-t>
  </div>
</template>
