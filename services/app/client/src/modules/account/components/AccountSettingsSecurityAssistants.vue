<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { ChevronDown, Copy, Plus, Unplug } from '@lucide/vue';
import AccountAssistantIcon from './AccountAssistantIcon.vue';
import api, { API_BASE_URL, unwrap } from '@/api/client';
import type { ConnectedAgentDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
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
  onError: (err) =>
    toast.error(apiErrorMessage(err, t('account.errors.disconnect_assistant'))),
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
    <p class="text-sm/relaxed text-on-ghost-muted m-0">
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
      <BaseTooltip :content="t('common.actions.copy_link')" placement="bottom">
        <BaseButton
          variant="ghost"
          :icon="Copy"
          :aria-label="t('common.actions.copy_link')"
          @click="copyConnectorUrl"
        />
      </BaseTooltip>
    </div>

    <div v-if="loadFailed" class="flex justify-center">
      <BaseButton variant="ghost" @click="fetchAgents()">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>

    <div v-else-if="loading" class="flex flex-col">
      <div class="flex gap-3 items-center py-3">
        <BaseSkeleton width="10" height="10" class="shrink-0" />
        <div class="flex flex-col gap-2 flex-1">
          <BaseSkeleton height="4" class="max-w-32" />
          <BaseSkeleton height="3" class="max-w-48" />
        </div>
      </div>
    </div>

    <p
      v-else-if="agents.length === 0"
      class="text-sm text-on-ghost-muted text-center m-0 py-2"
    >
      {{ t('account.ai_assistants.empty') }}
    </p>

    <div v-else class="flex flex-col">
      <template v-for="(agent, index) in agents" :key="agent.clientId">
        <div v-if="index > 0" class="separator ml-13"></div>
        <div class="flex gap-3 items-center py-3">
          <div
            class="flex items-center justify-center size-10 shrink-0 self-start"
            aria-hidden="true"
          >
            <AccountAssistantIcon :agent="agent" :size="24" />
          </div>

          <div class="flex flex-col flex-1 min-w-0">
            <span class="text-base font-semibold text-on-ghost truncate">
              {{ agent.name }}
            </span>
            <span class="flex flex-wrap gap-x-3 text-sm text-on-ghost-muted">
              <span v-for="detail in detailsOf(agent)" :key="detail">
                {{ detail }}
              </span>
            </span>
          </div>

          <BaseTooltip
            :content="t('account.actions.disconnect_assistant')"
            placement="bottom"
          >
            <BaseButton
              variant="ghost"
              :icon="Unplug"
              :loading="disconnectingId === agent.clientId"
              :aria-label="t('account.actions.disconnect_assistant')"
              @click="confirmDisconnect(agent)"
            />
          </BaseTooltip>
        </div>
      </template>
    </div>
  </div>
</template>
