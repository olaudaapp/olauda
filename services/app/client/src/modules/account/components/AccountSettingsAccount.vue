<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { useAccountAction } from '@/modules/account/composables/useAccountAction';
import { useAiProcessing } from '@/modules/account/composables/useAiProcessing';
import { useDataExport } from '@/modules/account/composables/useDataExport';

defineProps<{
  email: string;
}>();

const emit = defineEmits<{
  (e: 'deleteAccount'): void;
}>();

const { t } = useI18n();
const { exporting, downloadDataExport } = useDataExport();
const aiProcessing = useAiProcessing();
const { running, run } = useAccountAction();
</script>

<template>
  <div class="flex flex-col gap-10">
    <BaseSection :title="t('account.settings.account.email')">
      <span class="type-item wrap-anywhere">{{ email }}</span>
      <BaseButton
        form
        surface
        class="self-start"
        :loading="running === 'email'"
        :disabled="!!running"
        @click="run('email')"
      >
        {{ t('account.actions.change_email') }}
      </BaseButton>
    </BaseSection>

    <BaseSection
      :title="t('account.data_export.title')"
      :description="t('account.data_export.description')"
    >
      <BaseButton
        form
        variant="action"
        :loading="exporting"
        @click="downloadDataExport"
      >
        {{ t('account.actions.export_data') }}
      </BaseButton>
    </BaseSection>

    <BaseSection
      :title="t('account.ai_processing.title')"
      :description="t('account.ai_processing.description')"
    >
      <div class="list-bleed">
        <BaseList
          :label="t('account.ai_processing.label')"
          toggle
          :separator="false"
          :checked="aiProcessing.allowed.value"
          :disabled="aiProcessing.saving.value"
          @update:checked="void aiProcessing.setAllowed($event)"
        />
      </div>
    </BaseSection>

    <BaseSection
      :title="t('common.danger_zone')"
      :description="t('account.danger_zone')"
    >
      <BaseButton form variant="danger" @click="emit('deleteAccount')">
        {{ t('account.actions.delete') }}
      </BaseButton>
    </BaseSection>
  </div>
</template>
