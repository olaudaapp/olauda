<script setup lang="ts">
import { toRef } from 'vue';
import { I18nT, useI18n } from 'vue-i18n';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { useScheduleChangeForm } from '@/modules/schedule/composables/useScheduleChangeForm';

const props = defineProps<{
  /** The lesson as the weekly schedule holds it, before any change. */
  lesson: Lesson | null;
  /** The change the lesson already carries that week, which saving replaces. */
  change: Substitution | null;
  /** The Monday of the one week the change applies to, as YYYY-MM-DD. */
  weekStart: string;
  /** The lesson's date in that week. */
  dayLabel: string;
  /** The course whose lesson was opened, which a new change starts out for. */
  courseId?: string | null;
  /** Offers to delete the change. */
  deletable?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'saved'): void;
  (e: 'delete'): void;
}>();

const { t } = useI18n();

const {
  form,
  saving,
  canRescheduleLessons,
  lessonSubjectName,
  courseOptions,
  dayOptions,
  day,
  canSave,
  saveChange,
} = useScheduleChangeForm(
  toRef(props, 'lesson'),
  toRef(props, 'change'),
  toRef(props, 'weekStart'),
  toRef(props, 'courseId'),
);

async function submit() {
  if (await saveChange()) emit('saved');
}
</script>

<template>
  <BaseModal
    :open="!!lesson"
    :submit="submit"
    :loading="saving"
    :requirement="canSave"
    header-actions
    @cancel="emit('close')"
  >
    <template #title>
      {{ t('schedule.changes.form.title') }}
    </template>

    <template #content>
      <i18n-t
        :keypath="
          lesson?.room
            ? 'schedule.changes.form.summary'
            : 'schedule.changes.form.summary_no_room'
        "
        tag="div"
        class="text-base text-on-ghost-muted"
      >
        <template #subject>
          <strong>{{ lessonSubjectName }}</strong>
        </template>
        <template #room>
          <strong>{{ lesson?.room }}</strong>
        </template>
        <template #day>
          {{ dayLabel }}
        </template>
      </i18n-t>

      <BaseSwitchRow
        v-model="form.cancelled"
        :label="t('schedule.changes.fields.cancelled')"
      />

      <BaseFormGroup v-if="courseOptions.length > 1" id="change-course">
        <BaseLabel for="change-course-select">{{
          t('schedule.changes.fields.course')
        }}</BaseLabel>
        <BaseSelect
          id="change-course-select"
          v-model="form.courseId"
          :options="courseOptions"
          classes="w-full"
        />
      </BaseFormGroup>

      <!-- A cancelled lesson shows nothing else, so its other changes fold
           away; they keep what was typed in case it is turned off again.
           The negative margin takes back the form's gap while collapsed.
           The clip is padded out and pulled back by the same amount so the
           inputs' focus ring is not cut off. -->
      <div
        class="grid -mt-4 -mb-1 transition-[grid-template-rows,opacity] duration-300 ease-out"
        :class="
          form.cancelled
            ? 'grid-rows-[0fr] opacity-0'
            : 'grid-rows-[1fr] opacity-100'
        "
        :inert="form.cancelled"
      >
        <div class="overflow-hidden min-h-0 -mx-1">
          <div class="flex flex-col gap-4 px-1 pt-4 pb-1">
            <BaseFormGroup v-if="canRescheduleLessons" id="change-subject">
              <BaseLabel for="change-subject-input">{{
                t('schedule.changes.fields.subject')
              }}</BaseLabel>
              <BaseInput id="change-subject-input" v-model="form.subject" />
            </BaseFormGroup>

            <BaseFormGroup id="change-room">
              <BaseLabel for="change-room-input">{{
                t('schedule.changes.fields.room')
              }}</BaseLabel>
              <BaseInput id="change-room-input" v-model="form.room" />
            </BaseFormGroup>

            <template v-if="canRescheduleLessons">
              <BaseFormGroup id="change-slot">
                <BaseLabel for="change-slot-input">{{
                  t('schedule.changes.fields.slot')
                }}</BaseLabel>
                <BaseInput
                  id="change-slot-input"
                  v-model.number="form.slot"
                  type="number"
                  min="1"
                  :placeholder="String(lesson?.slot ?? '')"
                />
              </BaseFormGroup>

              <BaseFormGroup id="change-duration">
                <BaseLabel for="change-duration-input">{{
                  t('schedule.changes.fields.duration')
                }}</BaseLabel>
                <BaseInput
                  id="change-duration-input"
                  v-model.number="form.duration"
                  type="number"
                  min="1"
                  :placeholder="String(lesson?.duration ?? 1)"
                />
              </BaseFormGroup>

              <BaseFormGroup id="change-day">
                <BaseLabel for="change-day-select">{{
                  t('schedule.changes.fields.day')
                }}</BaseLabel>
                <BaseSelect
                  id="change-day-select"
                  v-model="day"
                  :options="dayOptions"
                  classes="w-full"
                />
              </BaseFormGroup>
            </template>
          </div>
        </div>
      </div>
    </template>

    <template v-if="deletable && change" #secondary-action>
      <BaseButton
        form
        variant="danger"
        class="md:mr-auto"
        :disabled="saving"
        @click="emit('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseButton>
    </template>

    <template #action-text>
      {{ t('common.actions.save') }}
    </template>
  </BaseModal>
</template>
