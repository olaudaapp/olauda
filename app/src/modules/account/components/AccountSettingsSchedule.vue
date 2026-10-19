<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import type { HelpSection } from '@/common/types';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import type { NowMarkerTime } from '@/modules/schedule/types';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
const { settings, updateSetting } = usePageSettings('schedule');

const NOW_MARKER_TIME_OPTIONS: NowMarkerTime[] = ['remaining', 'duration'];

const nowMarkerTimeOptions = computed<UnitOption[]>(() =>
  NOW_MARKER_TIME_OPTIONS.map((value) => ({
    value,
    label: t(`account.settings.schedule.now_marker_time.options.${value}`),
  })),
);
</script>

<template>
  <div class="flex flex-col gap-8">
    <BaseHelpSummary
      :title="t('schedule.help.title')"
      :description="t('schedule.help.description')"
      :sections="tm('schedule.help.sections') as HelpSection[]"
    >
      <img
        :alt="t('schedule.help.image')"
        src="https://res.cloudinary.com/dwysdpvcm/image/upload/v1765474359/Stundenplan_Ausfall_Grafik_b34pcq.webp"
        class="w-full mt-4 rounded-lg"
      />
    </BaseHelpSummary>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.schedule.today') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :checked="settings.highlightNextLesson"
          @update:checked="updateSetting('highlightNextLesson', $event)"
        >
          <template #label>
            {{ t('account.settings.schedule.highlight_next_lesson.label') }}
          </template>
          <template #desc>
            {{
              t('account.settings.schedule.highlight_next_lesson.description')
            }}
          </template>
        </BaseList>

        <BaseList
          toggle
          :separator="settings.nowMarker"
          :checked="settings.nowMarker"
          @update:checked="updateSetting('nowMarker', $event)"
        >
          <template #label>
            {{ t('account.settings.schedule.now_marker.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.schedule.now_marker.description') }}
          </template>
        </BaseList>

        <BaseList
          v-if="settings.nowMarker"
          select
          :separator="false"
          :model-value="settings.nowMarkerTime"
          :options="nowMarkerTimeOptions"
          :title="t('account.settings.schedule.now_marker_time.label')"
          @update:model-value="
            updateSetting('nowMarkerTime', $event as NowMarkerTime)
          "
        >
          <template #label>
            {{ t('account.settings.schedule.now_marker_time.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.schedule.now_marker_time.description') }}
          </template>
        </BaseList>
      </div>
    </section>

    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.schedule.free_time') }}</h3>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          toggle
          :separator="false"
          :checked="settings.includeBreaksInFreeTime"
          @update:checked="updateSetting('includeBreaksInFreeTime', $event)"
        >
          <template #label>
            {{ t('account.settings.schedule.include_breaks.label') }}
          </template>
          <template #desc>
            {{ t('account.settings.schedule.include_breaks.description') }}
          </template>
        </BaseList>
      </div>
    </section>
  </div>
</template>
