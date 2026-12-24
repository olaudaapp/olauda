<script setup lang="ts">
import { ChevronLeft } from '@lucide/vue';

/*
 * Around every help article: the way back and the search above it, the
 * topic's other articles below. nuxt.config.ts sets it for their routes.
 */
const { t } = useI18n();
const localePath = useLocalePath();
const article = useHelpArticle();

const siblings = computed(() =>
  HELP_ARTICLES.filter(
    ({ id, topic }) => topic === article.value?.topic && id !== article.value.id,
  ),
);
</script>

<template>
  <NuxtLayout name="default">
    <div class="page flex items-center justify-between gap-6 pt-4 md:pt-6">
      <NuxtLink
        :to="localePath('help')"
        class="-ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 font-medium tracking-tight text-on-ghost-muted transition-colors duration-(--duration-hover) hover:text-on-ghost"
      >
        <ChevronLeft :size="18" aria-hidden="true" />{{ t('help.title') }}
      </NuxtLink>
      <HelpSearch class="w-full max-w-72" />
    </div>

    <slot />

    <nav
      v-if="article && siblings.length"
      aria-labelledby="help-topic"
      class="page border-t border-ghost-border py-14 md:py-20"
    >
      <h2 id="help-topic" class="text-2xl md:text-3xl">{{ t(`help.topics.${article.topic}`) }}</h2>
      <ul class="mt-8 grid gap-x-gutter gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        <li v-for="{ id } in siblings" :key="id">
          <NuxtLink :to="localePath(helpRouteName(id))" class="group block">
            <span
              class="font-medium tracking-tight underline-offset-4 group-hover:underline lg:text-lg"
            >
              {{ t(`help.articles.${id}.title`) }}
            </span>
            <span class="mt-1 block text-sm text-on-ghost-muted">
              {{ t(`help.articles.${id}.description`) }}
            </span>
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </NuxtLayout>
</template>
