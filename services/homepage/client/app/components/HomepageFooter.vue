<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import { CONTACT_EMAIL, DISCORD_URL, STATUS_URL } from '~/utils/site';

const { t } = useI18n();
const localePath = useLocalePath();
const nav = useSiteNav();
</script>

<template>
  <footer class="border-t border-ghost-border bg-canvas">
    <div class="page py-16 md:py-20">
      <div class="grid gap-12 lg:grid-cols-12">
        <div class="lg:col-span-5">
          <NuxtLink
            :to="localePath('index')"
            class="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-[-0.03em] text-on-ghost"
          >
            <BrandLogo class="size-6.5" />
            <span>Olauda</span>
          </NuxtLink>
          <p class="mt-4 max-w-sm text-sm leading-relaxed text-on-ghost-muted">
            {{ t('footer.tagline') }}
          </p>
          <StoreBadges class="mt-6 text-on-ghost-muted" />
        </div>

        <div class="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
          <div>
            <h2
              class="font-sans text-xs font-semibold tracking-wider text-on-ghost-subtle uppercase"
            >
              {{ t('footer.product') }}
            </h2>
            <ul class="mt-4 flex flex-col gap-2.5 text-sm">
              <li v-for="item in nav" :key="item.key">
                <NuxtLink
                  :to="localePath(item.route)"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t(`nav.${item.key}`) }}
                </NuxtLink>
              </li>
              <li>
                <NuxtLink
                  :to="localePath('docs-ai-assistants')"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t('footer.ai_assistants') }}
                </NuxtLink>
              </li>
              <li>
                <a
                  :href="STATUS_URL"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  <span>{{ t('footer.status') }}</span>
                  <ArrowUpRight :size="13" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h2
              class="font-sans text-xs font-semibold tracking-wider text-on-ghost-subtle uppercase"
            >
              {{ t('footer.community') }}
            </h2>
            <ul class="mt-4 flex flex-col gap-2.5 text-sm">
              <li>
                <a
                  :href="DISCORD_URL"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  <span>Discord</span>
                  <ArrowUpRight :size="13" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  :href="`mailto:${CONTACT_EMAIL}`"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ CONTACT_EMAIL }}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h2
              class="font-sans text-xs font-semibold tracking-wider text-on-ghost-subtle uppercase"
            >
              {{ t('footer.legal') }}
            </h2>
            <ul class="mt-4 flex flex-col gap-2.5 text-sm">
              <li>
                <NuxtLink
                  :to="localePath('legal-imprint')"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t('footer.imprint') }}
                </NuxtLink>
              </li>
              <li>
                <NuxtLink
                  :to="localePath('legal-privacy-policy')"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t('footer.privacy') }}
                </NuxtLink>
              </li>
              <li>
                <NuxtLink
                  :to="localePath('legal-terms')"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t('footer.terms') }}
                </NuxtLink>
              </li>
              <li>
                <NuxtLink
                  :to="localePath('legal-delete-account')"
                  class="text-on-ghost-muted transition-colors hover:text-on-ghost"
                >
                  {{ t('footer.delete_account') }}
                </NuxtLink>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div
        class="mt-14 flex flex-col items-start justify-between gap-5 border-t border-ghost-border pt-8 sm:flex-row sm:items-center"
      >
        <p class="text-label text-on-ghost-subtle">
          {{ t('footer.colophon') }}
        </p>
        <div class="flex flex-wrap items-center gap-3">
          <LanguageSwitch />
          <ThemeSwitch />
        </div>
      </div>
    </div>
  </footer>
</template>
