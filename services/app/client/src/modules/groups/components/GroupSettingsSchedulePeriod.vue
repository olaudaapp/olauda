<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { UnitOption } from '@/common/components/BaseSelect.vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { DateIcon, DeleteIcon, MoreIcon } from '@/common/icons';
import type { useGroupScheduleAdmin } from '@/modules/groups/composables/useGroupScheduleAdmin';
import {
  formatStartDay,
  startRangeOf,
} from '@/modules/groups/utils/timetableStart';
import { lastDayOf, timetableOn } from '@/modules/schedule/utils/timetables';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/**
 * Picks which of the group's timetables the page shows, in a group that has
 * several, and changes when the one shown starts.
 */
const props = defineProps<{
  scheduleAdmin: ReturnType<typeof useGroupScheduleAdmin>;
  /** Editing one leaves no way to another. */
  disabled?: boolean;
  canEdit?: boolean;
}>();

const emit = defineEmits<{ show: [id: string] }>();

const { t, locale } = useI18n();
const isMobile = useIsMobileViewport();
const confirmModal = useConfirmModal();
const { schedule, timetable, today, moving, moveTimetable, deleteTimetable } =
  props.scheduleAdmin;

const currentId = computed(() => timetableOn(schedule.value, today.value).id);

/** Named by the one date that matters: when it starts or ended. */
const options = computed(() => {
  const formatDay = (date: string) =>
    formatStartDay(date, today.value, locale.value, 'short');
  return schedule.value.timetables
    .map(({ id, startsOn }): UnitOption => {
      const lastDay = lastDayOf(schedule.value, id);
      if (id === currentId.value) {
        return { value: id, label: t('schedule.timetables.options.current') };
      }
      return {
        value: id,
        label:
          startsOn && startsOn > today.value
            ? t('schedule.timetables.options.from', {
                date: formatDay(startsOn),
              })
            : t('schedule.timetables.options.until', {
                date: lastDay ? formatDay(lastDay) : '',
              }),
      };
    })
    .reverse();
});

const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({ placement: 'bottom-start' });
const { handlers } = useMenuTrigger(isOpen, toggle);

const isMoving = ref(false);
const newStart = ref<string | null>(null);
const range = computed(() =>
  startRangeOf(schedule.value, timetable.value, today.value),
);

function openMove() {
  close();
  newStart.value = timetable.value.startsOn;
  isMoving.value = true;
}

async function move() {
  if (!newStart.value) return;
  const { id, startsOn } = timetable.value;
  if (
    newStart.value === startsOn ||
    (await moveTimetable(id, newStart.value))
  ) {
    emit('show', id);
    isMoving.value = false;
  }
}

async function remove() {
  close();
  const { id } = timetable.value;
  const isConfirmed = await confirmModal.ask({
    title: t('schedule.timetables.confirm_delete.title'),
    content: t('schedule.timetables.confirm_delete.description'),
    submitText: t('common.actions.delete'),
    danger: true,
  });
  if (isConfirmed && (await deleteTimetable(id))) emit('show', currentId.value);
}
</script>

<template>
  <div
    v-if="schedule.timetables.length > 1"
    class="mb-4 flex items-center gap-2"
  >
    <BaseSelect
      class="w-72 min-w-0"
      :model-value="timetable.id"
      :options="options"
      :name="t('schedule.title')"
      :title="t('schedule.title')"
      :disabled="disabled"
      @update:model-value="(id) => emit('show', id)"
    />

    <!-- The group's first covers every day before the second, so it stays. -->
    <div
      v-if="canEdit && !disabled && timetable.startsOn"
      ref="triggerRef"
      class="shrink-0"
    >
      <BaseButton
        :icon="MoreIcon"
        :aria-label="t('common.actions.more')"
        :aria-expanded="isOpen"
        aria-haspopup="menu"
        v-on="handlers"
      />
      <Teleport to="body" :disabled="isMobile">
        <BaseMenu
          ref="menuComponentRef"
          :open="isOpen"
          :title="options.find(({ value }) => value === timetable.id)?.label"
          :class="!isMobile ? 'fixed! min-w-45' : ''"
          :style="!isMobile ? menuStyles : undefined"
          @close="close"
        >
          <BaseMenuButton :icon="DateIcon" @click="openMove">
            {{ t('schedule.actions.change_timetable_start') }}
          </BaseMenuButton>
          <BaseMenuDivider />
          <BaseMenuButton :icon="DeleteIcon" danger @click="remove">
            {{ t('common.actions.delete') }}
          </BaseMenuButton>
        </BaseMenu>
      </Teleport>
    </div>

    <BaseModal
      :title="t('schedule.actions.change_timetable_start')"
      :submit-text="t('common.actions.save')"
      :open="isMoving"
      :submit="move"
      :loading="moving"
      :requirement="!!newStart"
      narrow
      @cancel="isMoving = false"
    >
      <template #content>
        <p class="mb-4">{{ t('schedule.timetables.move.description') }}</p>
        <BaseFormGroup
          id="timetable-new-start"
          :label="t('schedule.timetables.fields.first_day')"
        >
          <BaseDatePicker
            id="timetable-new-start"
            v-model="newStart"
            :min="range.min"
            :max="range.max"
          />
        </BaseFormGroup>
      </template>
    </BaseModal>
  </div>
</template>
