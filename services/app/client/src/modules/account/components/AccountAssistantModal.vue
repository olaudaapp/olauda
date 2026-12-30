<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ConnectedAgentDto } from '@/api/schema';
import { formatDate } from '@/common/utils/formatDate';

defineProps<{
  /** The assistant to show; the dialog is open while there is one. */
  agent: ConnectedAgentDto | null;
  disconnecting: boolean;
}>();

defineEmits<{
  disconnect: [];
  cancel: [];
}>();

const { t } = useI18n();
</script>

<template>
  <BaseModal
    :open="!!agent"
    :title="agent?.name"
    sheet
    narrow
    @cancel="$emit('cancel')"
  >
    <template #content>
      <template v-if="agent">
        <dl class="grid grid-cols-2 gap-x-6 gap-y-4">
          <BaseFact :label="t('auth.connect_assistant.fields.destination')">
            <span class="wrap-anywhere">{{ agent.redirectHost }}</span>
          </BaseFact>
          <BaseFact :label="t('account.ai_assistants.fields.last_used')">
            {{ formatDate(agent.lastUsedAt) }}
          </BaseFact>
          <BaseFact
            class="col-span-2"
            :label="t('auth.connect_assistant.read_access.title')"
          >
            {{ t('account.ai_assistants.access.read') }}
          </BaseFact>
          <BaseFact
            class="col-span-2"
            :label="t('account.ai_assistants.fields.changes')"
          >
            {{
              agent.mayWrite
                ? t('account.ai_assistants.access.write')
                : t('account.ai_assistants.access.write_none')
            }}
          </BaseFact>
        </dl>

        <BaseButton
          class="mt-6"
          full
          variant="danger"
          :loading="disconnecting"
          @click="$emit('disconnect')"
        >
          {{ t('account.actions.disconnect_assistant') }}
        </BaseButton>
      </template>
    </template>
  </BaseModal>
</template>
