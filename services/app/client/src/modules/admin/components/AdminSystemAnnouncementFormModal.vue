<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { ANNOUNCEMENT_MAX_CHARS } from '@/modules/announcements/types';
import { isoDate } from '@/common/utils/isoDate';
import { useSystemAnnouncementForm } from '@/modules/admin/composables/useSystemAnnouncementForm';
import type { AdminSystemAnnouncement } from '@/modules/admin/types';
import { useFormCancel } from '@/shell/composables/useFormCancel';

const props = defineProps<{
  open: boolean;
  /** Reschedules this one; otherwise posts a new one. */
  announcement: AdminSystemAnnouncement | null;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'saved'): void;
}>();

const { t } = useI18n();
const { draft, fieldErrors, submitError, submitting, submit } =
  useSystemAnnouncementForm(props.announcement);

const today = isoDate(new Date());
const contentInput = useTemplateRef('contentInput');

onMounted(() => contentInput.value?.focus());

async function save() {
  if (await submit()) emit('saved');
}

const openedDraft = JSON.stringify(draft);
const requestCancel = useFormCancel(
  () => JSON.stringify(draft) !== openedDraft,
  () => emit('cancel'),
);
</script>

<template>
  <BaseModal
    :title="
      t(
        announcement
          ? 'admin.announcements.form.edit'
          : 'admin.announcements.form.new',
      )
    "
    :submit-text="
      announcement
        ? t('common.actions.save')
        : t(
            draft.scheduled
              ? 'admin.announcements.actions.schedule'
              : 'admin.announcements.actions.publish',
          )
    "
    :open="open"
    :submit="save"
    :loading="submitting"
    header-actions
    @cancel="requestCancel"
  >
    <template #content>
      <BaseFormContent :error="submitError">
        <p class="type-secondary">
          {{ t('admin.announcements.form.audience') }}
        </p>

        <BaseFormGroup
          id="system-announcement-content-input"
          :label="t('announcements.form.text.label')"
          required
          :error="fieldErrors.content"
        >
          <BaseInput
            id="system-announcement-content-input"
            ref="contentInput"
            v-model="draft.content"
            :maxlength="ANNOUNCEMENT_MAX_CHARS"
          />
        </BaseFormGroup>

        <BaseSwitchRow
          v-model="draft.important"
          :label="t('announcements.important')"
        />

        <BaseSwitchRow
          v-model="draft.scheduled"
          :label="t('admin.announcements.form.scheduled')"
        />
        <BaseFormGroup
          v-if="draft.scheduled"
          id="system-announcement-start-date"
          :label="t('admin.announcements.form.start')"
          :error="fieldErrors.start"
        >
          <div class="flex flex-col gap-2 sm:flex-row">
            <div class="flex-1 min-w-0">
              <BaseDatePicker
                id="system-announcement-start-date"
                v-model="draft.startDate"
                :min="today"
              />
            </div>
            <div class="sm:w-32 sm:shrink-0">
              <BaseInput
                id="system-announcement-start-time"
                v-model="draft.startTime"
                type="time"
                :aria-label="t('admin.announcements.form.start_time')"
              />
            </div>
          </div>
        </BaseFormGroup>

        <BaseSwitchRow
          v-model="draft.expires"
          :label="t('admin.announcements.form.expires')"
        />
        <BaseFormGroup
          v-if="draft.expires"
          id="system-announcement-end-date"
          :label="t('admin.announcements.form.end')"
          :error="fieldErrors.end"
        >
          <div class="flex flex-col gap-2 sm:flex-row">
            <div class="flex-1 min-w-0">
              <BaseDatePicker
                id="system-announcement-end-date"
                v-model="draft.endDate"
                :min="draft.scheduled ? draft.startDate : today"
              />
            </div>
            <div class="sm:w-32 sm:shrink-0">
              <BaseInput
                id="system-announcement-end-time"
                v-model="draft.endTime"
                type="time"
                :aria-label="t('admin.announcements.form.end_time')"
              />
            </div>
          </div>
        </BaseFormGroup>
      </BaseFormContent>
    </template>
  </BaseModal>
</template>
