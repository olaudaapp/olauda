<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import GroupSettingsScheduleChangeMenu from './GroupSettingsScheduleChangeMenu.vue';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';
import { lessonLastSlot } from '@/modules/schedule/utils/lesson';

const props = defineProps<{
  date: string;
  original?: Lesson;
  change: Substitution;
  subject: string;
  newSubject: string;
  course: string;
  canManage: boolean;
}>();
defineEmits<{ edit: []; delete: [] }>();

const { t } = useI18n();
const groupId = useGroupPageId();
const { formatDayName } = useScheduleDisplay();

const route = computed(() => ({
  ...scheduleLessonRoute(groupId, props.date, props.change.lessonId),
  query: { from: 'changes' },
}));

function period(slot: number, duration: number) {
  return duration === 1
    ? t('schedule.period', { slot })
    : t('schedule.periods', {
        first: slot,
        last: lessonLastSlot({ slot, duration }),
      });
}
</script>

<template>
  <div class="flex items-center gap-2">
    <component
      :is="original ? 'RouterLink' : 'div'"
      :to="original ? route : undefined"
      class="flex flex-1 min-w-0 flex-col gap-1 py-3 text-sm text-on-ghost-muted wrap-anywhere rounded-xl outline-none focus-visible:shadow-focus-ring"
      :class="{
        'hover:bg-ghost-hover active:bg-ghost-hover transition-hover -mx-2 px-2':
          original,
      }"
    >
      <div class="flex flex-wrap gap-x-2 items-baseline">
        <span
          class="text-base font-semibold text-on-ghost"
          :class="{
            'line-through text-on-ghost-muted! font-normal!':
              newSubject && !change.cancelled,
          }"
          >{{ subject }}</span
        >
        <span v-if="change.cancelled" class="font-semibold text-danger">{{
          t('schedule.cancelled')
        }}</span>
        <span
          v-else-if="newSubject"
          class="text-base font-semibold text-on-ghost"
          >{{ newSubject }}</span
        >
        <span>{{ course }}</span>
      </div>

      <div v-if="original" class="flex flex-wrap gap-x-3 gap-y-1">
        <span
          v-if="change.day && change.day !== original.day"
          class="flex flex-wrap gap-x-1.5"
        >
          <s>{{ formatDayName(original.day) }}</s>
          <strong class="text-on-ghost">{{ formatDayName(change.day) }}</strong>
        </span>
        <span class="flex flex-wrap gap-x-1.5">
          <s v-if="change.slot || change.duration">{{
            period(original.slot, original.duration)
          }}</s>
          <span
            :class="{
              'text-on-ghost font-semibold': change.slot || change.duration,
            }"
          >
            {{
              period(
                change.slot ?? original.slot,
                change.duration ?? original.duration,
              )
            }}
          </span>
        </span>
        <span
          v-if="original.room || change.room"
          class="flex flex-wrap gap-x-1.5"
        >
          {{ t('schedule.editor.fields.room.label') }}
          <s v-if="change.room && original.room">{{ original.room }}</s>
          <span :class="{ 'text-on-ghost font-semibold': change.room }">{{
            change.room || original.room
          }}</span>
        </span>
      </div>
    </component>
    <GroupSettingsScheduleChangeMenu
      v-if="canManage"
      :title="subject"
      :editable="!!original"
      @edit="$emit('edit')"
      @delete="$emit('delete')"
    />
  </div>
</template>
