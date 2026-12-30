<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { API_BASE_URL } from '@/api/client';
import { useCopyLink } from '@/common/composables/useCopyLink';

defineProps<{ open: boolean }>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const copy = useCopyLink();

// The assistant finds everything else from there.
const connectorUrl = new URL(`${API_BASE_URL}/mcp`, window.location.origin)
  .href;

async function copyLink() {
  if (await copy(connectorUrl)) emit('cancel');
}
</script>

<template>
  <BaseModal
    :open="open"
    :title="t('account.actions.connect_assistant')"
    narrow
    @cancel="emit('cancel')"
  >
    <template #content>
      <p class="text-pretty">{{ t('account.ai_assistants.setup') }}</p>
      <!-- Readable too, for typing it in on another device. -->
      <p
        class="my-6 text-center font-medium wrap-anywhere text-on-ghost select-all"
      >
        {{ connectorUrl }}
      </p>
      <BaseButton full variant="action" @click="copyLink">
        {{ t('common.actions.copy_link') }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
