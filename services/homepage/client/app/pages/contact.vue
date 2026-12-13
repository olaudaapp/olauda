<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue';
import { CONTACT_EMAIL, STATUS_URL } from '~/utils/site';

const { t } = useI18n();

useSeoMetaWithI18n({
  title: () => t('pages.contact.title'),
  description: () => t('pages.contact.description'),
});

const channels: { key: 'status' | 'bugs'; href?: string }[] = [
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
    <div class="pb-12">
      <p class="text-xs font-semibold tracking-[0.08em] text-on-ghost-subtle uppercase">
        {{ t('contact.email_label') }}
      </p>
      <a
        :href="`mailto:${CONTACT_EMAIL}`"
        class="link mt-3 inline-block text-[clamp(1.375rem,7.4vw,4.5rem)] tracking-[-0.045em]"
      >
        {{ CONTACT_EMAIL }}
      </a>
    </div>

    <ul class="grid gap-8 md:grid-cols-2">
      <li
        v-for="channel in channels"
        :key="channel.key"
        class="flex flex-col items-start justify-between gap-6 border-t border-ghost-border py-8"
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
