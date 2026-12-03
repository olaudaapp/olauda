<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isSupportedLocale } from '@/i18n';
import { usePersonalization } from '@/modules/account/composables/usePersonalization';
import type { UnitOption } from '@/common/components/BaseSelect.vue';

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const { setPersonalization } = usePersonalization();
const { currentLanguage, setLanguage } = usePreferences();

function changeLanguage(language: string) {
  if (isSupportedLocale(language)) setLanguage(language);
}

const personalizationOptions = computed<UnitOption[]>(() => [
  { value: 'yes', label: t('account.settings.personalization.options.mine') },
  { value: 'no', label: t('account.settings.personalization.options.all') },
]);

const personalizationValue = computed(() =>
  (user.value?.personalized ?? true) ? 'yes' : 'no',
);

const localeOptions: UnitOption[] = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'tr', label: 'Türkçe' },
];

function updatePersonalization(value: string) {
  const personalized = value === 'yes';
  if (personalized === user.value?.personalized) return;
  void setPersonalization(personalized);
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.general.content') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :separator="false"
          :model-value="personalizationValue"
          :options="personalizationOptions"
          :title="t('account.settings.personalization.label')"
          @update:model-value="updatePersonalization"
        >
          <template #label>
            {{ t('account.settings.personalization.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.personalization.description') }}
          </template>
        </BaseList>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.language') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          select
          :separator="false"
          :model-value="currentLanguage"
          :options="localeOptions"
          :title="t('account.settings.language')"
          @update:model-value="changeLanguage"
        >
          <template #label>
            {{ t('account.settings.language') }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
