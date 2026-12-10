<script setup lang="ts">
import { CONTACT_EMAIL } from '~/utils/site';

type Message = Parameters<ReturnType<typeof useI18n>['rt']>[0];

const { t, tm, rt } = useI18n();

useSeoMeta({
  title: () => `${t('legal.delete_account.title')} — Olauda`,
  description: () => t('legal.delete_account.description'),
  robots: 'noindex, follow',
});

function messages(key: string): string[] {
  return (tm(key) as Message[]).map((message) => rt(message));
}

const steps = computed(() => messages('legal.delete_account.in_app.steps'));
const deletedItems = computed(() => messages('legal.delete_account.deleted.items'));
const keptItems = computed(() => messages('legal.delete_account.kept.items'));
const deleteDataItems = computed(() => messages('legal.delete_account.delete_data.items'));
</script>

<template>
  <LegalPage
    :title="t('legal.delete_account.title')"
    :description="t('legal.delete_account.description')"
  >
    <LegalSection :title="t('legal.delete_account.in_app.title')">
      <div class="flex flex-col gap-3 leading-[1.7] text-on-ghost-muted">
        <p class="m-0">{{ t('legal.delete_account.in_app.intro') }}</p>
        <ol class="flex list-decimal flex-col gap-2 pl-5 leading-[1.6]">
          <li v-for="step in steps" :key="step">{{ step }}</li>
        </ol>
        <p class="m-0">{{ t('legal.delete_account.in_app.owner') }}</p>
      </div>
    </LegalSection>

    <LegalSection :title="t('legal.delete_account.by_email.title')">
      <i18n-t
        keypath="legal.delete_account.by_email.text"
        tag="p"
        class="m-0 leading-[1.7] text-on-ghost-muted"
      >
        <template #email>
          <a :href="`mailto:${CONTACT_EMAIL}`" class="link font-medium text-on-ghost">
            {{ CONTACT_EMAIL }}
          </a>
        </template>
      </i18n-t>
    </LegalSection>

    <LegalSection :title="t('legal.delete_account.deleted.title')">
      <div class="flex flex-col gap-3 leading-[1.7] text-on-ghost-muted">
        <p class="m-0">{{ t('legal.delete_account.deleted.intro') }}</p>
        <ul class="flex list-disc flex-col gap-2 pl-5 leading-[1.6]">
          <li v-for="item in deletedItems" :key="item">{{ item }}</li>
        </ul>
      </div>
    </LegalSection>

    <LegalSection :title="t('legal.delete_account.kept.title')">
      <ul class="flex list-disc flex-col gap-2 pl-5 leading-[1.6] text-on-ghost-muted">
        <li v-for="item in keptItems" :key="item">{{ item }}</li>
      </ul>
    </LegalSection>

    <!-- Google Play links here as the way to delete data without deleting the account. -->
    <LegalSection id="delete-data" :title="t('legal.delete_account.delete_data.title')">
      <div class="flex flex-col gap-3 leading-[1.7] text-on-ghost-muted">
        <p class="m-0">{{ t('legal.delete_account.delete_data.intro') }}</p>
        <ul class="flex list-disc flex-col gap-2 pl-5 leading-[1.6]">
          <li v-for="item in deleteDataItems" :key="item">{{ item }}</li>
        </ul>
        <p class="m-0">{{ t('legal.delete_account.delete_data.export') }}</p>
        <p class="m-0">{{ t('legal.delete_account.delete_data.backups') }}</p>
        <i18n-t keypath="legal.delete_account.delete_data.other" tag="p" class="m-0">
          <template #email>
            <a :href="`mailto:${CONTACT_EMAIL}`" class="link font-medium text-on-ghost">
              {{ CONTACT_EMAIL }}
            </a>
          </template>
        </i18n-t>
      </div>
    </LegalSection>
  </LegalPage>
</template>
