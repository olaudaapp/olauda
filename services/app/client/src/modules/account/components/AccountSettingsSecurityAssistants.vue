<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { ChevronDown, Copy, Plus, Unplug } from '@lucide/vue';
import AccountAssistantIcon from './AccountAssistantIcon.vue';
import api, { API_BASE_URL, unwrap } from '@/api/client';
import type { ConnectedAgentDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { formatDate } from '@/common/utils/formatDate';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import {
  accountKeys,
  connectedAgentsQuery,
} from '@/modules/account/utils/accountQueries';

const { t } = useI18n();
const toast = useToast();
const confirmModal = useConfirmModal();
const queryClient = useQueryClient();

// What the user adds to their assistant as a connector; the assistant finds
// everything else from there.
const connectorUrl = new URL(`${API_BASE_URL}/mcp`, window.location.origin)
  .href;
const showConnector = ref(false);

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
const disconnectingId = computed(() =>
  disconnect.isPending.value
    ? (disconnect.variables.value?.clientId ?? null)
    : null,
);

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

function detailsOf(agent: ConnectedAgentDto): string[] {
  const access = agent.mayWrite
    ? t('account.ai_assistants.access.write')
    : t('account.ai_assistants.access.read');
  const used = t('account.last_used', {
    date: formatDate(agent.lastUsedAt),
  });
  return [agent.redirectHost, access, used];
}

async function copyConnectorUrl() {
  try {
    await navigator.clipboard.writeText(connectorUrl);
    toast(t('common.success.copy_link'));
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="type-prose">
      {{ t('account.ai_assistants.description') }}
    </p>

    <div>
      <BaseButton
        surface
        variant="ghost"
        :icon="Plus"
        :aria-expanded="showConnector"
        @click="showConnector = !showConnector"
      >
        {{ t('account.actions.connect_assistant') }}
        <ChevronDown
          :size="16"
          class="ml-1 transition-transform duration-200"
          :class="{ 'rotate-180': showConnector }"
        />
      </BaseButton>
    </div>

    <div v-if="showConnector" class="flex items-center gap-2">
      <code
        class="flex-1 min-w-0 truncate rounded-md bg-ghost-hover px-3 py-2 text-sm text-on-ghost"
        :aria-label="t('account.ai_assistants.connector_link')"
      >
        {{ connectorUrl }}
      </code>
      <BaseIconButton
        :label="t('common.actions.copy_link')"
        :icon="Copy"
        @click="copyConnectorUrl"
      />
    </div>

    <BaseLoadError v-if="loadFailed" @retry="fetchAgents()">
      {{ t('account.errors.load_assistants') }}
    </BaseLoadError>

    <BaseListSkeleton v-else-if="loading" :rows="1" />

    <p v-else-if="agents.length === 0" class="py-2 text-center type-secondary">
      {{ t('account.ai_assistants.empty') }}
    </p>

    <div v-else class="list-bleed">
      <BaseList
        v-for="(agent, index) in agents"
        :key="agent.clientId"
        readonly
        :label="agent.name"
        :separator="index < agents.length - 1"
      >
        <template #icon>
          <AccountAssistantIcon :agent="agent" :size="24" />
        </template>
        <template #desc>
          <span class="flex flex-wrap gap-x-3">
            <span v-for="detail in detailsOf(agent)" :key="detail">
              {{ detail }}
            </span>
          </span>
        </template>

        <BaseIconButton
          :label="t('account.actions.disconnect_assistant')"
          :icon="Unplug"
          :loading="disconnectingId === agent.clientId"
          @click="confirmDisconnect(agent)"
        />
      </BaseList>
    </div>
  </div>
</template>
