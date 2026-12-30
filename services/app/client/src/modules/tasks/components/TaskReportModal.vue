<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ReportCategory } from '@/api/schema';

const { t } = useI18n();

const MAX_LENGTH = 5000;

const CATEGORIES: readonly ReportCategory[] = [
  'spam',
  'offensive',
  'bullying',
  'personal_info',
  'explicit',
];

defineProps<{
  open: boolean;
  loading?: boolean;
  /** For reporting something other than a task, such as a note. */
  title?: string;
  actionText?: string;
  /** Opens it above the file viewer. */
  elevated?: boolean;
  /** Asks for an email address, where there is no account to go by. */
  asksForEmail?: boolean;
  emailError?: string;
}>();

const emit = defineEmits<{ (e: 'confirm' | 'cancel'): void }>();

const category = defineModel<ReportCategory | null>('category', {
  default: null,
});
const reason = defineModel<string>('reason', { default: '' });
const email = defineModel<string>('email', { default: '' });

// Both the category and the details are optional, so choosing the chosen
// category again takes it back.
function toggleCategory(option: ReportCategory) {
  category.value = category.value === option ? null : option;
}
</script>

<template>
  <BaseModal
    :title="title ?? t('tasks.report.title')"
    :submit-text="actionText ?? t('tasks.actions.report_task')"
    :open="open"
    :submit="() => emit('confirm')"
    :loading="loading"
    :elevated="elevated"
    danger
    @cancel="emit('cancel')"
  >
    <template #title-infopop>
      <BaseInfoButton
        :title="t('tasks.report.help.title')"
        :description="t('tasks.report.help.description')"
        :elevated="elevated"
      />
    </template>

    <template #content>
      <BaseFormGroup
        id="reportCategory"
        :label="t('tasks.report.category.label')"
      >
        <div
          id="reportCategory"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('tasks.report.category.label')"
        >
          <BaseButton
            v-for="option in CATEGORIES"
            :key="option"
            size="sm"
            :pressed="category === option"
            @click="toggleCategory(option)"
          >
            {{ t(`tasks.report.category.options.${option}`) }}
          </BaseButton>
        </div>
      </BaseFormGroup>

      <BaseFormGroup
        id="reportDescription"
        :label="t('tasks.report.details.label')"
      >
        <BaseInput
          id="reportDescription"
          v-model="reason"
          as="textarea"
          class="w-full min-h-30 resize-y"
          :placeholder="t('tasks.report.details.placeholder')"
          :maxlength="MAX_LENGTH"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="asksForEmail"
        id="reportEmail"
        :label="t('tasks.report.email.label')"
        :error="emailError"
      >
        <BaseInput
          id="reportEmail"
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="email"
          maxlength="254"
          :placeholder="t('tasks.report.email.placeholder')"
        />
      </BaseFormGroup>
    </template>
  </BaseModal>
</template>
