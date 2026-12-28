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
      <BaseFormGroup id="reportCategory">
        <BaseLabel for="reportCategory">
          {{ t('tasks.report.category.label') }}
        </BaseLabel>
        <div
          id="reportCategory"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('tasks.report.category.label')"
        >
          <BaseButton
            v-for="option in CATEGORIES"
            :key="option"
            type="button"
            size="sm"
            :variant="category === option ? 'action' : 'ghost'"
            :surface="category !== option"
            :aria-pressed="category === option"
            @click="toggleCategory(option)"
          >
            {{ t(`tasks.report.category.options.${option}`) }}
          </BaseButton>
        </div>
      </BaseFormGroup>

      <BaseFormGroup id="reportDescription">
        <BaseLabel for="reportDescription">
          {{ t('tasks.report.details.label') }}
        </BaseLabel>
        <BaseInput
          id="reportDescription"
          v-model="reason"
          as="textarea"
          class="w-full min-h-30 resize-vertical"
          :placeholder="t('tasks.report.details.placeholder')"
          :maxlength="MAX_LENGTH"
        ></BaseInput>
      </BaseFormGroup>

      <BaseFormGroup v-if="asksForEmail" id="reportEmail" :error="emailError">
        <BaseLabel for="reportEmail">
          {{ t('tasks.report.email.label') }}
        </BaseLabel>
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

    <template #action-text>{{
      actionText ?? t('tasks.actions.report_task')
    }}</template>
  </BaseModal>
</template>
