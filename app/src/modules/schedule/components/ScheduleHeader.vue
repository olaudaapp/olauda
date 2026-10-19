<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { HelpSection } from '@/common/types';

defineProps<{
  loading: boolean;
  isPersonalized: boolean;
}>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
</script>

<template>
  <BasePageHeader>
    <template #info>
      <BaseInfoButton
        :title="t('schedule.help.title')"
        :description="t('schedule.help.description')"
        :sections="tm('schedule.help.sections') as HelpSection[]"
      >
        <div class="w-full flex items-center justify-center mt-4">
          <img
            :alt="t('schedule.help.image')"
            src="https://res.cloudinary.com/dwysdpvcm/image/upload/v1765474359/Stundenplan_Ausfall_Grafik_b34pcq.webp"
            class="w-full h-full rounded-lg"
          />
        </div>
      </BaseInfoButton>
    </template>
    <template #action>
      <slot name="action"></slot>
    </template>
  </BasePageHeader>
</template>
