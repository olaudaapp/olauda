<script setup lang="ts">
import { useI18n } from 'vue-i18n';

const { t } = useI18n();

const MAX_LENGTH = 5000;

defineProps<{
  open: boolean;
  reason?: string;
  loading?: boolean;
  /** For reporting something other than a task, such as a note. */
  title?: string;
  actionText?: string;
}>();

const emit = defineEmits(['confirm', 'cancel', 'update:reason']);
</script>

<template>
  <BaseModal
    :open="open"
    :submit="() => emit('confirm')"
    :loading="loading"
    danger
    @cancel="emit('cancel')"
  >
    <template #title>
      {{ title ?? t('tasks.report.title') }}
    </template>

    <template #title-infopop>
      <BaseInfoButton
        :title="t('tasks.report.help.title')"
        :description="t('tasks.report.help.description')"
      />
    </template>

    <template #content>
      <BaseFormGroup id="reportDescription">
        <BaseLabel for="reportDescription">
          {{ t('tasks.report.reason.label') }}
        </BaseLabel>
        <BaseInput
          id="reportDescription"
          as="textarea"
          class="w-full min-h-30 resize-vertical"
          :model-value="reason"
          :placeholder="t('tasks.report.reason.placeholder')"
          :maxlength="MAX_LENGTH"
          @update:model-value="$emit('update:reason', $event)"
        ></BaseInput>
      </BaseFormGroup>
    </template>

    <template #action-text>{{
      actionText ?? t('tasks.actions.report_task')
    }}</template>
  </BaseModal>
</template>
