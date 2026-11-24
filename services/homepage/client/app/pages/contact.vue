<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import { CONTACT_EMAIL, DISCORD_URL, STATUS_URL } from '~/utils/site';

const { t } = useI18n();

useSeoMetaWithI18n({
  title: () => t('pages.contact.title'),
  description: () => t('pages.contact.description'),
});

const channels: { key: 'discord' | 'status' | 'bugs'; href?: string }[] = [
  { key: 'discord', href: DISCORD_URL },
  { key: 'status', href: STATUS_URL },
  { key: 'bugs' },
];
</script>

<template>
  <PageIntro
    :eyebrow="t('contact.eyebrow')"
    :title="t('contact.title')"
    :lede="t('contact.lede')"
  />

  <div class="page py-16 md:py-24">
    <div class="rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-10">
      <p class="text-xs font-semibold tracking-[0.08em] text-on-ghost-subtle uppercase">
        {{ t('contact.email_label') }}
      </p>
      <a
        :href="`mailto:${CONTACT_EMAIL}`"
        class="link mt-3 inline-block font-display text-display break-all text-on-ghost"
      >
        {{ CONTACT_EMAIL }}
      </a>
    </div>

    <ul class="mt-6 grid gap-4 md:grid-cols-3">
      <li
        v-for="channel in channels"
        :key="channel.key"
        class="flex flex-col items-start justify-between gap-6 rounded-3xl border border-ghost-border bg-surface p-6 sm:p-7"
      >
        <div>
          <h2 class="font-display text-subtitle text-on-ghost">
            {{ t(`contact.channels.${channel.key}.title`) }}
          </h2>
          <p class="mt-2.5 text-sm leading-relaxed text-on-ghost-muted">
            {{ t(`contact.channels.${channel.key}.body`) }}
          </p>
        </div>

        <BaseButton
          v-if="channel.href"
          :href="channel.href"
          target="_blank"
          variant="secondary"
          size="sm"
          :icon="ArrowUpRight"
          class="flex-row-reverse"
        >
          {{ t(`contact.channels.${channel.key}.link`) }}
        </BaseButton>
      </li>
    </ul>
  </div>
</template>
