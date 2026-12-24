<script setup lang="ts">
import type { HelpArticleId } from '~/utils/help';
import { CONTACT_EMAIL } from '~/utils/site';

/** The page of a help article written as content (content/help). */
const props = defineProps<{ id: HelpArticleId }>();

const { t, locale } = useI18n();
const content = await loadHelpContent(locale.value, props.id);
if (!content) throw createError({ statusCode: 404, fatal: true });

const [first, ...rest] = content;
const currentSection = useCurrentSection([first.id, ...rest.map((section) => section.id)]);

useSeoMetaWithI18n({
  title: () => `${t(`help.articles.${props.id}.title`)} — Olauda`,
  description: () => t(`help.articles.${props.id}.description`),
  ogType: 'article',
});
</script>

<template>
  <article>
    <header class="page pt-12 md:pt-20">
      <h1 class="max-w-4xl text-display">{{ t(`help.articles.${id}.title`) }}</h1>
      <p class="mt-5 max-w-2xl text-lede text-on-ghost-muted">
        {{ t(`help.articles.${id}.description`) }}
      </p>
    </header>

    <div class="page page-grid pb-20 md:pb-28">
      <nav
        :aria-label="t('help.on_this_page')"
        class="col-span-4 hidden self-start pt-24 lg:sticky lg:top-0 lg:block"
      >
        <ul class="flex flex-col gap-3">
          <li v-for="section in content" :key="section.id">
            <a
              :href="`#${section.id}`"
              :aria-current="currentSection === section.id ? 'location' : undefined"
              class="text-on-ghost-muted transition-colors duration-(--duration-hover) hover:text-on-ghost aria-[current=location]:font-medium aria-[current=location]:text-on-ghost"
            >
              {{ section.title }}
            </a>
          </li>
        </ul>
      </nav>

      <div class="col-span-12 lg:col-span-8">
        <section
          v-for="section in content"
          :id="section.id"
          :key="section.id"
          :aria-labelledby="`${section.id}-title`"
          class="pt-14 md:pt-24"
        >
          <h2 :id="`${section.id}-title`" class="text-2xl md:text-3xl">{{ section.title }}</h2>
          <HelpBlocks :blocks="section.blocks" class="mt-5 leading-[1.7] text-on-ghost-muted" />
        </section>

        <i18n-t
          keypath="help.contact"
          tag="p"
          scope="global"
          class="mt-14 max-w-prose text-sm text-on-ghost-muted md:mt-24"
        >
          <template #email>
            <a :href="`mailto:${CONTACT_EMAIL}`" class="link text-on-ghost">{{ CONTACT_EMAIL }}</a>
          </template>
        </i18n-t>
      </div>
    </div>
  </article>
</template>
