<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useSchoolDaysSetting } from '@/modules/groups/composables/useSchoolDaysSetting';
import GroupSchoolDaysPicker from './GroupSchoolDaysPicker.vue';

const { t } = useI18n();
const { checkPermission } = useGroups();
const canEdit = computed(() => checkPermission('edit_schedule'));
const { schoolDays } = useSchoolDaysSetting();
</script>

<template>
  <section class="flex flex-col">
    <h3 class="mb-2">{{ t('schedule.school_days.title') }}</h3>
    <p class="mt-0 text-sm/relaxed text-on-ghost-muted">
      {{ t('schedule.school_days.description') }}
    </p>
    <GroupSchoolDaysPicker
      v-model="schoolDays"
      :label="t('schedule.school_days.title')"
      :disabled="!canEdit"
    />
  </section>
</template>
