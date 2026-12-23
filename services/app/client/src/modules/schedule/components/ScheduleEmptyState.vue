<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { CalendarDays } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupScheduleSetupRoute } from '@/modules/groups/utils/routes';

const { t } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const { checkPermission, usesAiProcessing } = useGroups();

const canEditSchedule = computed(() => checkPermission('edit_schedule'));

function openScheduleSetup() {
  void router.push(groupScheduleSetupRoute(groupId));
}

const description = computed(() => {
  if (!canEditSchedule.value) return t('schedule.empty.description_read_only');
  return usesAiProcessing(groupId)
    ? t('schedule.empty.description_photo')
    : t('schedule.empty.description');
});
</script>

<template>
  <BaseEmptyState
    :icon="CalendarDays"
    :primary-action="canEditSchedule ? openScheduleSetup : undefined"
  >
    {{ t('schedule.empty.title') }}
    <template #message>{{ description }}</template>
    <template #primary-action-label>
      {{ t('schedule.actions.set_up') }}
    </template>
  </BaseEmptyState>
</template>
