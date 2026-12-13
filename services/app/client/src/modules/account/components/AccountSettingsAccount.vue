<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Download } from '@lucide/vue';
import { computed } from 'vue';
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

const aiProcessingAllowed = computed({
  get: () => aiProcessing.allowed.value,
  set: (value: boolean) => void aiProcessing.setAllowed(value),
});
</script>

<template>
  <div class="flex flex-col gap-10">
    <section class="flex flex-col gap-2">
      <h3>{{ t('account.settings.account.email') }}</h3>
      <span class="text-base font-semibold text-on-ghost">{{ email }}</span>
    </section>

    <section class="flex flex-col gap-3 max-w-160">
      <h3>{{ t('account.data_export.title') }}</h3>
      <p class="text-sm/relaxed text-on-ghost-muted m-0!">
        {{ t('account.data_export.description') }}
      </p>
      <div>
        <BaseButton
          variant="action"
          :icon="Download"
          :loading="exporting"
          @click="downloadDataExport"
        >
          {{ t('account.actions.export_data') }}
        </BaseButton>
      </div>
    </section>

    <section class="flex flex-col gap-3 max-w-160">
      <h3>{{ t('account.ai_processing.title') }}</h3>
      <p class="text-sm/relaxed text-on-ghost-muted m-0!">
        {{ t('account.ai_processing.description') }}
      </p>
      <BaseSwitchRow
        v-model="aiProcessingAllowed"
        :label="t('account.ai_processing.label')"
      />
    </section>

    <section class="flex flex-col max-w-160">
      <h3 class="text-danger! mb-2!">
        {{ t('common.danger_zone') }}
      </h3>
      <p class="mt-0!">
        {{ t('account.danger_zone') }}
      </p>
      <div>
        <BaseButton form variant="danger" @click="emit('deleteAccount')">
          {{ t('account.actions.delete') }}
        </BaseButton>
      </div>
    </section>
  </div>
</template>
