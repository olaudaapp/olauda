<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { CalendarDays } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupScheduleSettingsRoute } from '@/modules/groups/utils/routes';

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const { checkPermission } = useGroups();

const canEditSchedule = computed(() => checkPermission('edit_schedule'));

function openScheduleSetup() {
  void router.push(groupScheduleSettingsRoute(groupId, 'lessons'));
}
</script>

<template>
  <BaseEmptyState
    :icon="CalendarDays"
    :primary-action="canEditSchedule ? openScheduleSetup : undefined"
  >
    {{ t('schedule.empty.title') }}
    <template #message>{{
      canEditSchedule
        ? t('schedule.empty.description')
        : t('schedule.empty.description_read_only')
    }}</template>
    <template #primary-action-label>
      {{ t('schedule.actions.set_up') }}
    </template>
  </BaseEmptyState>
</template>
