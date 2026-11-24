<script setup lang="ts">
import { CONTACT_EMAIL } from '~/utils/site';

const { t } = useI18n();

useSeoMeta({
  title: () => `${t('legal.imprint.title')} — Olauda`,
  description: () => t('legal.imprint.description'),
  robots: 'noindex, follow',
});
</script>

<template>
  <LegalPage :title="t('legal.imprint.title')" :description="t('legal.imprint.description')">
    <LegalSection :title="t('legal.imprint.responsible')">
      <address class="text-base leading-[1.8] text-on-ghost-muted not-italic">
        Olauda<br />
        Deniz Keskin<br />
        Berlin<br />
        {{ t('common.country_germany') }}
      </address>
    </LegalSection>

    <LegalSection :title="t('legal.imprint.contact')">
      <p class="m-0 leading-[1.7] text-on-ghost-muted">
        {{ t('legal.imprint.contact_label') }}
        <a :href="`mailto:${CONTACT_EMAIL}`" class="link font-medium text-on-ghost">
          {{ CONTACT_EMAIL }}
        </a>
      </p>
    </LegalSection>

    <LegalSection :title="t('legal.imprint.disclaimer.title')">
      <p class="m-0 leading-[1.7] text-on-ghost-muted">
        {{ t('legal.imprint.disclaimer.text') }}
      </p>
    </LegalSection>
  </LegalPage>
</template>
