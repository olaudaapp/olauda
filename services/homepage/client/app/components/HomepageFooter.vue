<script setup lang="ts">
import { ArrowUpRight, Lock, Server } from '@lucide/vue';
import { CONTACT_EMAIL, STATUS_URL } from '~/utils/site';

const { t } = useI18n();
const localePath = useLocalePath();
const nav = useSiteNav();
const legal = [
  { route: 'legal-imprint', label: 'imprint' },
  { route: 'legal-privacy-policy', label: 'privacy' },
  { route: 'legal-terms', label: 'terms' },
  { route: 'legal-delete-account', label: 'delete_account' },
] as const;
</script>

<template>
  <footer class="border-t border-ghost-border bg-canvas">
    <div class="page py-12 md:py-16">
      <div class="grid items-start gap-9 md:grid-cols-[1fr_auto]">
        <div>
          <NuxtLink :to="localePath('index')" class="wordmark">Olauda</NuxtLink>
          <p class="mt-3 text-sm text-on-ghost-muted">{{ t('footer.tagline') }}</p>
          <StoreBadges class="mt-6" />
        </div>
        <div class="flex flex-wrap gap-x-16 gap-y-8 lg:gap-x-28">
          <nav :aria-label="t('footer.product')">
            <NuxtLink v-for="item in nav" :key="item.key" :to="localePath(item.route)">
              {{ t(`nav.${item.key}`) }}
            </NuxtLink>
            <NuxtLink :to="localePath('docs-ai-assistants')">{{
              t('footer.ai_assistants')
            }}</NuxtLink>
          </nav>
          <nav :aria-label="t('footer.legal')">
            <NuxtLink v-for="item in legal" :key="item.route" :to="localePath(item.route)">
              {{ t(`footer.${item.label}`) }}
            </NuxtLink>
          </nav>
          <nav :aria-label="t('nav.contact')">
            <a :href="`mailto:${CONTACT_EMAIL}`"
              >{{ CONTACT_EMAIL }}<ArrowUpRight :size="14" aria-hidden="true"
            /></a>
            <a :href="STATUS_URL" target="_blank" rel="noopener noreferrer">
              {{ t('footer.status') }}<ArrowUpRight :size="14" aria-hidden="true" />
            </a>
          </nav>
        </div>
      </div>
      <div
        class="mt-12 flex flex-col items-start justify-between gap-5 border-t border-ghost-border pt-6 sm:flex-row sm:items-center"
      >
        <p class="text-label text-on-ghost-muted">{{ t('footer.colophon') }}</p>
        <ul
          class="flex flex-col gap-x-6 gap-y-2 text-label text-on-ghost-muted sm:flex-row sm:flex-wrap"
        >
          <li class="inline-flex items-center gap-1.5">
            <Server :size="14" aria-hidden="true" />{{ t('footer.server_location') }}
          </li>
          <li class="inline-flex items-center gap-1.5">
            <Lock :size="14" aria-hidden="true" />{{ t('footer.encryption') }}
          </li>
        </ul>
        <LanguageSwitch />
      </div>
      <CookieBanner class="mt-6" />
    </div>
  </footer>
</template>
<style scoped>
nav {
  display: grid;
  align-content: start;
  justify-items: start;
  gap: 0.75rem;
  font-size: 0.925rem;
  letter-spacing: -0.015em;
}
nav a {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
nav a:hover {
  text-decoration: underline;
  text-underline-offset: 0.3em;
}
</style>
