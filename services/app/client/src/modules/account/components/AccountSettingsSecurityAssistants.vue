<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { AssistantIcon, ChevronRightIcon, PlusIcon } from '@/common/icons';
import AccountAssistantConnectModal from './AccountAssistantConnectModal.vue';
import AccountAssistantIcon from './AccountAssistantIcon.vue';
import AccountAssistantModal from './AccountAssistantModal.vue';
import api, { unwrap } from '@/api/client';
import type { ConnectedAgentDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { formatDate } from '@/common/utils/formatDate';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import {
  accountKeys,
  connectedAgentsQuery,
} from '@/modules/account/utils/accountQueries';

const { t } = useI18n();
const confirmModal = useConfirmModal();
const queryClient = useQueryClient();

const query = useQuery(connectedAgentsQuery());
const {
  data,
  isPending: loading,
  isError: loadFailed,
  refetch: fetchAgents,
} = query;

useLoadErrorToast(query, (err) =>
  apiErrorMessage(err, t('account.errors.load_assistants')),
);

const agents = computed(() => data.value?.agents ?? []);
const isEmpty = computed(
  () => !loadFailed.value && data.value?.agents.length === 0,
);

const isConnecting = ref(false);
const openedId = ref<string | null>(null);
/** Gone from the list, however it got disconnected, it closes by itself. */
const openedAgent = computed(
  () =>
    agents.value.find(({ clientId }) => clientId === openedId.value) ?? null,
);

const disconnect = useMutation({
  mutationFn: (agent: ConnectedAgentDto) =>
    unwrap(
      api.DELETE('/auth/agents/{client_id}', {
        params: { path: { client_id: agent.clientId } },
      }),
    ),
  onError: (err) => toastError(err, t('account.errors.disconnect_assistant')),
  onSettled: () =>
    queryClient.invalidateQueries({ queryKey: accountKeys.agents() }),
});
const disconnecting = disconnect.isPending;

async function confirmDisconnect(agent: ConnectedAgentDto) {
  const isConfirmed = await confirmModal.ask({
    title: t('account.ai_assistants.confirm_disconnect.title', {
      name: agent.name,
    }),
    content: t('account.ai_assistants.confirm_disconnect.description', {
      name: agent.name,
    }),
    submitText: t('account.actions.disconnect_assistant'),
    danger: true,
  });
  if (isConfirmed) disconnect.mutate(agent);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-4">
      <p class="type-prose">
        {{ t('account.ai_assistants.description') }}
      </p>
      <BaseIconButton
        v-if="!isEmpty"
        :label="t('account.actions.connect_assistant')"
        variant="action"
        :icon="PlusIcon"
        :icon-classes="PLUS_ICON_CLASSES.md"
        @click="isConnecting = true"
      />
    </div>

    <BaseLoadError v-if="loadFailed" @retry="fetchAgents()">
      {{ t('account.errors.load_assistants') }}
    </BaseLoadError>

    <BaseListSkeleton v-else-if="loading" :rows="1" />

    <BaseEmptyState
      v-else-if="isEmpty"
      :icon="AssistantIcon"
      :primary-label="t('account.actions.connect_assistant')"
      :primary-action="() => (isConnecting = true)"
    >
      {{ t('account.ai_assistants.empty') }}
    </BaseEmptyState>

    <div v-else class="list-bleed">
      <BaseList
        v-for="(agent, index) in agents"
        :key="agent.clientId"
        :label="agent.name"
        :desc="t('account.last_used', { date: formatDate(agent.lastUsedAt) })"
        :separator="index < agents.length - 1"
        @click="openedId = agent.clientId"
      >
        <template #icon>
          <AccountAssistantIcon :agent="agent" :size="24" />
        </template>
        <ChevronRightIcon :size="20" class="shrink-0 text-on-ghost-muted" />
      </BaseList>
    </div>

    <AccountAssistantConnectModal
      :open="isConnecting"
      @cancel="isConnecting = false"
    />
    <AccountAssistantModal
      :agent="openedAgent"
      :disconnecting="disconnecting"
      @disconnect="openedAgent && confirmDisconnect(openedAgent)"
      @cancel="openedId = null"
    />
  </div>
</template>
